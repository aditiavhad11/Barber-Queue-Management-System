import { pool } from "../config/db.js";
import { emailConfigured } from "../config/mail.js";
import { kickMailWorker, queueMail } from "../services/mailService.js";
import { bookingNotificationTemplate, customerContactTemplate } from "../services/mailTemplates.js";

export async function contactCustomer(req, res) {
  const {
    customerId,
    recipientEmail,
    recipientName,
    shopName,
    token,
    barber,
    services,
    status,
    message,
  } = req.body || {};
  if (!customerId || !String(message || "").trim())
    return res
      .status(400)
      .json({ message: "Customer and message are required." });
  const [rows] = await pool.query(
    "SELECT name,email FROM users WHERE id=? AND role='customer' LIMIT 1",
    [customerId],
  );
  if (!rows.length)
    return res.status(404).json({ message: "Customer account not found." });
  const customer = rows[0];
  await pool.query(
    "INSERT INTO notifications(id,user_id,tone,text) VALUES (UUID(),?,?,?)",
    [customerId, "info", String(message).trim()],
  );
  // Queued, not sent inline: the owner's click returns at once.
  await queueMail(pool, {
    to: recipientEmail || customer.email,
    ...customerContactTemplate({
      customerName: recipientName || customer.name,
      shopName,
      token,
      barber,
      services,
      status,
      message,
    }),
  });
  kickMailWorker();
  res.json({ ok: true, emailQueued: true });
}

export async function bookingNotification(req, res) {
  const {
    recipientEmail,
    recipientName,
    bookedBy,
    shopName,
    token,
    barber,
    services,
    amount,
    forSomeoneElse,
  } = req.body || {};

  if (!recipientEmail || !String(recipientEmail).includes("@"))
    return res
      .status(400)
      .json({ message: "A valid recipient email is required." });

  const subjectText = forSomeoneElse
    ? `${bookedBy || "A customer"} booked a slot for you at ${shopName || "Barber Queue"}.`
    : `Your booking #${token || ""} is confirmed.`;

  await queueMail(pool, {
    to: String(recipientEmail).trim(),
    ...bookingNotificationTemplate({ recipientName, bookedBy, shopName, token, barber, services, amount, forSomeoneElse }),
  });
  kickMailWorker();

  res.json({ ok: true, emailQueued: true, message: subjectText });
}

// Payment and booking notifications saved in MySQL (ref_id is the booking id). Scoped by role.
export async function listMyNotifications(req, res) {
  const { role, sub } = req.user;
  let sql;
  let params;

  if (role === "customer") {
    sql =
      "SELECT id,shop_id,tone,text,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50";
    params = [sub];
  } else if (role === "shop") {
    sql =
      "SELECT id,shop_id,tone,text,created_at FROM notifications WHERE shop_id=? AND ref_id IS NOT NULL ORDER BY created_at DESC LIMIT 50";
    params = [sub];
  } else if (role === "owner") {
    sql =
      "SELECT n.id,n.shop_id,n.tone,n.text,n.created_at FROM notifications n LEFT JOIN shops s ON s.id=n.shop_id WHERE n.user_id=? OR s.owner_id=? ORDER BY n.created_at DESC LIMIT 50";
    params = [sub, sub];
  } else return res.json([]);
  const [rows] = await pool.query(sql, params);
  res.json(
    rows.map((r) => ({
      id: r.id,
      shopId: r.shop_id,
      tone: r.tone,
      text: r.text,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  );
}

// Customers, owners and shop logins can remove a notification that belongs to them.
export async function deleteMyNotification(req, res) {
  const { role, sub } = req.user;
  const sql =
    role === "customer"
      ? "DELETE FROM notifications WHERE id=? AND user_id=?"
      : role === "shop"
        ? "DELETE FROM notifications WHERE id=? AND shop_id=?"
        : "DELETE n FROM notifications n LEFT JOIN shops s ON s.id=n.shop_id WHERE n.id=? AND (n.user_id=? OR s.owner_id=?)";
  const params = role === "owner" ? [req.params.id, sub, sub] : [req.params.id, sub];
  await pool.query(sql, params);
  res.json({ ok: true });
}
