import test from "node:test";
import assert from "node:assert/strict";
import { newlyClosedDates, closureWindowForDates } from "../src/services/closureService.js";
import { redactForCustomer } from "../src/controllers/bookingController.js";
import { SUSPENSION_MODES } from "../src/services/suspensionService.js";

test("only newly closed annual dates trigger customer handling", () => {
  const prev = { "2026-12-25": { type: "closed" }, "2026-12-26": { type: "half_day" } };
  const next = { ...prev, "2026-12-26": { type: "closed" }, "2026-12-30": { type: "closed" }, "2027-01-02": { type: "special_hours" } };
  assert.deepEqual(newlyClosedDates(prev, next), ["2026-12-26", "2026-12-30"]);
  assert.deepEqual(newlyClosedDates(undefined, undefined), []);
});

test("closure window runs IST midnight to IST midnight after the last date", () => {
  const w = closureWindowForDates(["2026-12-26", "2026-12-27"]);
  assert.equal(w.startAt, "2026-12-25 18:30:00");
  assert.equal(w.endAt, "2026-12-27 18:30:00");
});

test("customers do not see other customers' details in the shared queue", () => {
  const other = { id: "b2", customerId: "c2", customerName: "Priya", token: "A002", queueStatus: "Waiting", beneficiary: { mobile: "9999999999" }, amount: 300, services: [{ name: "Cut" }], durationMinutes: 20 };
  const redacted = redactForCustomer(other, "c1");
  assert.equal(redacted.customerName, "Another customer");
  assert.equal(JSON.stringify(redacted).includes("9999999999"), false);
  assert.equal(redacted.durationMinutes, 20);
  const own = { ...other, customerId: "c1" };
  assert.equal(redactForCustomer(own, "c1"), own);
});

test("suspension modes: 5 days, 10 days, permanent", () => {
  assert.equal(SUSPENSION_MODES.temp5.days, 5);
  assert.equal(SUSPENSION_MODES.temp10.days, 10);
  assert.equal(SUSPENSION_MODES.permanent.days, null);
});
