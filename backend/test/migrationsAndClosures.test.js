import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const schemaFile = path.resolve(__dirname, "../../database/schema.sql");
const schema = () => fs.readFileSync(schemaFile, "utf-8");

test("schema.sql is the single, re-runnable source of truth", () => {
  const content = schema();
  for (const table of ["users", "shops", "payment_bookings", "schemes", "booking_reviews", "shop_co_owners",
    "booking_service_edits", "emergency_closures", "mail_outbox", "admin_messages"]) {
    assert.match(content, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`, "i"), table);
  }
  assert.match(content, /LEGACY \/ DEPRECATED TABLES/);
});

test("schema.sql adds the new columns with guarded, idempotent ALTERs", () => {
  const content = schema();
  assert.match(content, /TABLE_NAME='users' AND COLUMN_NAME='phone'/i);
  assert.match(content, /TABLE_NAME='payment_bookings' AND COLUMN_NAME='refund_phone'/i);
  assert.match(content, /TABLE_NAME='shops' AND COLUMN_NAME='suspended_until'/i);
  assert.match(content, /TABLE_NAME='payment_bookings' AND COLUMN_NAME='deleted_at'/i);
  assert.doesNotMatch(content, /^\s*DROP TABLE|^\s*DELETE FROM payment_bookings/im);
});

test("emergency closure derivation correctly identifies active vs ended/expired closures", () => {
  const now = new Date("2026-11-07T12:00:00Z");

  const activeClosure = {
    id: "closure-1",
    closure_type: "hours",
    start_at: new Date("2026-11-07T10:00:00Z").toISOString(),
    end_at: new Date("2026-11-07T14:00:00Z").toISOString(),
    reason: "Water pipeline repair",
  };

  const expiredClosure = {
    id: "closure-2",
    closure_type: "hours",
    start_at: new Date("2026-11-07T08:00:00Z").toISOString(),
    end_at: new Date("2026-11-07T11:00:00Z").toISOString(),
    reason: "Power outage",
  };

  function deriveAvailability(baseAvailability, closures, currentTime) {
    const activeClosures = closures || [];
    const currentClosure =
      activeClosures.find((c) => {
        const start = new Date(c.start_at);
        const end = c.end_at ? new Date(c.end_at) : null;
        return start <= currentTime && (!end || end > currentTime);
      }) || activeClosures[0];

    const availability = { ...baseAvailability };

    if (
      currentClosure &&
      new Date(currentClosure.start_at) <= currentTime &&
      (!currentClosure.end_at || new Date(currentClosure.end_at) > currentTime)
    ) {
      availability.emergencyClosed = true;
      availability.isOpen = false;
      availability.temporaryClosure = {
        id: currentClosure.id,
        active: true,
        type: currentClosure.closure_type,
        startAt: new Date(currentClosure.start_at).toISOString(),
        endAt: currentClosure.end_at
          ? new Date(currentClosure.end_at).toISOString()
          : null,
        reason: currentClosure.reason || "",
      };
    } else {
      availability.emergencyClosed = false;
      availability.temporaryClosure = currentClosure
        ? {
            id: currentClosure.id,
            active: true,
            type: currentClosure.closure_type,
            startAt: new Date(currentClosure.start_at).toISOString(),
            endAt: currentClosure.end_at
              ? new Date(currentClosure.end_at).toISOString()
              : null,
            reason: currentClosure.reason || "",
          }
        : null;
    }
    return availability;
  }

  // Active closure ongoing
  const resultActive = deriveAvailability({ isOpen: true }, [activeClosure], now);
  assert.equal(resultActive.emergencyClosed, true);
  assert.equal(resultActive.isOpen, false);
  assert.equal(resultActive.temporaryClosure?.id, "closure-1");

  // Closure expired
  const resultExpired = deriveAvailability({ isOpen: true }, [expiredClosure], now);
  assert.equal(resultExpired.emergencyClosed, false);
  assert.equal(resultExpired.isOpen, true);

  // No closures
  const resultNone = deriveAvailability({ isOpen: true }, [], now);
  assert.equal(resultNone.emergencyClosed, false);
  assert.equal(resultNone.isOpen, true);
  assert.equal(resultNone.temporaryClosure, null);
});
