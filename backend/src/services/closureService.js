import crypto from "node:crypto";
import { assertQueueStatusTransition } from "./bookingStateMachine.js";
import { queueMailBatch } from "./mailService.js";
import { closureTemplate } from "./mailTemplates.js";

/**
 * One place that knows what "a shop is closed" does to existing bookings.
 * It is shared by owner emergency closures, annual-schedule closures and
 * admin suspensions, so all three behave (and email customers) the same way.
 *
 * Everything runs on the caller's open transaction `connection`, so either the
 * whole closure is recorded or none of it is.
 */

export const CLOSURE_ACTIVE_QUEUE_STATUSES = [
  "Waiting",
  "Your Turn",
  "In Service",
  "Scheduled",
  "Prebooked",
];

const NOTE_TEXT = {
  emergency: (token) =>
    `Your turn (token #${token}) was put on hold because the shop closed due to an emergency. Open My Queue to wait for reopening or request a refund.`,
  annual: (token) =>
    `Your booking (token #${token}) is on a date the shop has scheduled as closed. Open My Queue to wait for the shop or request a refund.`,
  suspension: (token) =>
    `Your booking (token #${token}) is on hold because the shop was closed by the administrators. Open My Queue to wait for reopening or request a refund.`,
};

const clientUrl = () =>
  (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");

/** Builds the "which bookings are affected" SQL for a date range or a list of dates. */
function dateFilter({ startDate, endDate, dates }) {
  if (Array.isArray(dates) && dates.length) {
    return {
      sql: `b.booking_date IN (${dates.map(() => "?").join(",")})`,
      params: dates,
    };
  }
  return {
    sql: "(b.booking_date IS NULL OR b.booking_date BETWEEN ? AND ?)",
    params: [startDate, endDate],
  };
}

/**
 * Puts every live booking that falls inside the closure on hold
 * ("Emergency Closed"), tells the customer in-app, and queues one email each.
 * Returns the affected booking ids.
 */
export async function holdBookingsForClosure(
  connection,
  {
    shopId,
    shopName,
    closureId,
    kind = "emergency",
    reason = "",
    startAt = null,
    endAt = null,
    startDate,
    endDate,
    dates,
    actor = {},
  },
) {
  const filter = dateFilter({ startDate, endDate, dates });
  const [bookings] = await connection.query(
    `SELECT b.id, b.customer_id, b.token, b.status, b.queue_status, u.email, u.name AS customer_name
     FROM payment_bookings b
     JOIN users u ON u.id = b.customer_id
     WHERE b.shop_id=? AND b.status='accepted' AND b.deleted_at IS NULL
       AND COALESCE(b.queue_status,'Waiting') IN (${CLOSURE_ACTIVE_QUEUE_STATUSES.map(() => "?").join(",")})
       AND ${filter.sql}
     FOR UPDATE`,
    [shopId, ...CLOSURE_ACTIVE_QUEUE_STATUSES, ...filter.params],
  );
  if (!bookings.length) return { bookingIds: [], count: 0 };

  for (const booking of bookings)
    assertQueueStatusTransition(booking.queue_status || "Waiting", "Emergency Closed");

  const ids = bookings.map((b) => b.id);
  const note = NOTE_TEXT[kind] || NOTE_TEXT.emergency;

  // 1 UPDATE, 1 audit insert, 1 notification insert, 1 outbox insert, 1 mail insert:
  // the number of queries no longer grows with the number of customers.
  await connection.query(
    `UPDATE payment_bookings SET queue_status='Emergency Closed', closure_choice=NULL, closure_reason=?
     WHERE id IN (${ids.map(() => "?").join(",")})`,
    [String(reason || "").slice(0, 255) || null, ...ids],
  );

  await connection.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata_json)
     VALUES ${bookings.map(() => "(?,?,?,?,?)").join(",")}`,
    bookings.flatMap((b) => [
      actor.role && ["customer", "owner", "admin"].includes(actor.role) ? actor.id || null : null,
      "closure_queue_transition",
      "payment_booking",
      b.id,
      JSON.stringify({
        shopId,
        closureId,
        kind,
        before: { queueStatus: b.queue_status || "Waiting" },
        after: { queueStatus: "Emergency Closed" },
        actor: { id: actor.id || null, role: actor.role || "system" },
      }),
    ]),
  );

  await connection.query(
    `INSERT INTO notifications (id, user_id, shop_id, tone, text, ref_id)
     VALUES ${bookings.map(() => "(?,?,?,?,?,?)").join(",")}`,
    bookings.flatMap((b) => [crypto.randomUUID(), b.customer_id, shopId, "alert", note(b.token), b.id]),
  );

  if (closureId) {
    await connection.query(
      // email_sent_at here means "email handed to the outbox" (the worker delivers it).
      `INSERT IGNORE INTO emergency_closure_notifications (closure_id, booking_id, email_sent_at)
       VALUES ${ids.map(() => "(?,?,UTC_TIMESTAMP())").join(",")}`,
      ids.flatMap((id) => [closureId, id]),
    );
  }

  await queueMailBatch(
    connection,
    bookings.map((b) => ({
      to: b.email,
      ...closureTemplate({
        kind,
        customerName: b.customer_name,
        shopName,
        token: b.token,
        reason,
        startAt,
        endAt,
        queueUrl: `${clientUrl()}/app/queue?closure=${encodeURIComponent(b.id)}`,
      }),
    })),
  );

  return { bookingIds: ids, count: ids.length };
}

/** Dates that are 'closed' in `next` but were not 'closed' in `previous` (YYYY-MM-DD, sorted). */
export function newlyClosedDates(previousSchedules = {}, nextSchedules = {}) {
  const wasClosed = (schedules, date) => schedules?.[date]?.type === "closed";
  return Object.keys(nextSchedules || {})
    .filter((date) => wasClosed(nextSchedules, date) && !wasClosed(previousSchedules, date))
    .sort();
}

/** Start/end timestamps (IST midnight to midnight) that cover a list of date keys. */
export function closureWindowForDates(dates) {
  const first = dates[0];
  const last = dates[dates.length - 1];
  const after = new Date(`${last}T00:00:00Z`);
  after.setUTCDate(after.getUTCDate() + 1);
  const toUtc = (iso) => new Date(iso).toISOString().slice(0, 19).replace("T", " ");
  return {
    startAt: toUtc(`${first}T00:00:00+05:30`),
    endAt: toUtc(`${after.toISOString().slice(0, 10)}T00:00:00+05:30`),
  };
}

/**
 * One-time bridge from the old Redis-based closure emails: any closure email
 * that was recorded but never delivered is moved into the mail outbox.
 */
export async function flushLegacyClosureOutbox(db) {
  const [rows] = await db.query(
    `SELECT n.closure_id, n.booking_id, b.token, u.email, u.name AS customer_name,
            s.name AS shop_name, c.reason, c.start_at, c.end_at
     FROM emergency_closure_notifications n
     JOIN emergency_closures c ON c.id = n.closure_id
     JOIN payment_bookings b ON b.id = n.booking_id
     JOIN users u ON u.id = b.customer_id
     JOIN shops s ON s.id = b.shop_id
     WHERE n.email_sent_at IS NULL
     LIMIT 500`,
  );
  if (!rows.length) return 0;
  await queueMailBatch(
    db,
    rows.map((row) => ({
      to: row.email,
      ...closureTemplate({
        kind: "emergency",
        customerName: row.customer_name,
        shopName: row.shop_name,
        token: row.token,
        reason: row.reason,
        startAt: row.start_at,
        endAt: row.end_at,
        queueUrl: `${clientUrl()}/app/queue?closure=${encodeURIComponent(row.booking_id)}`,
      }),
    })),
  );
  await db.query(
    `UPDATE emergency_closure_notifications SET email_sent_at=UTC_TIMESTAMP()
     WHERE email_sent_at IS NULL AND (closure_id, booking_id) IN (${rows.map(() => "(?,?)").join(",")})`,
    rows.flatMap((row) => [row.closure_id, row.booking_id]),
  );
  return rows.length;
}
