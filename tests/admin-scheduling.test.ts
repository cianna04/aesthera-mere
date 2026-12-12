import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { parseManilaSchedule, parseAppointmentTransition, scheduledDateManila, scheduledTimeManila } from "../lib/admin-scheduling.ts";

const requestId = "11111111-1111-4111-8111-111111111111";
const appointmentId = "22222222-2222-4222-8222-222222222222";
const schedule = { requestId, doctorId: "dr-raine", date: "2026-12-10", startTime: "09:00", endTime: "10:30", expectedStatus: "pending", expectedUpdatedAt: null };

test("confirmation keeps the request link, doctor and real Manila start/end instants", () => {
  assert.deepEqual(parseManilaSchedule(schedule), {
    requestId, doctorId: "dr-raine", startsAt: "2026-12-10T01:00:00.000Z", endsAt: "2026-12-10T02:30:00.000Z",
    expectedStatus: "pending", expectedUpdatedAt: null,
  });
  assert.equal(scheduledDateManila("2026-12-10T01:00:00Z"), "2026-12-10");
  assert.equal(scheduledTimeManila("2026-12-10T01:00:00Z"), "09:00");
});

test("rescheduling needs the current appointment version", () => {
  const parsed = parseManilaSchedule({ ...schedule, expectedStatus: "confirmed", expectedUpdatedAt: "2026-12-10T00:00:00Z" });
  assert.equal(parsed?.expectedStatus, "confirmed");
  assert.equal(parsed?.expectedUpdatedAt, "2026-12-10T00:00:00Z");
});

test("invalid dates, ranges, identifiers and statuses cannot reach the scheduling RPC", () => {
  for (const item of [
    { date: "2026-02-30" }, { startTime: "25:00" }, { endTime: "08:59" }, { endTime: "18:00" },
    { requestId: "invalid" }, { doctorId: "Dr Raine" }, { expectedStatus: "completed" },
    { expectedUpdatedAt: "invalid" }, { date: "2026-12-10", endTime: "09:00" },
    { unexpectedField: "x" },
  ]) assert.equal(parseManilaSchedule({ ...schedule, ...item }), null);
});

test("only confirmed appointments can be completed, cancelled or marked no-show", () => {
  const base = { id: appointmentId, expectedStatus: "confirmed", expectedUpdatedAt: "2026-12-10T00:00:00Z" };
  assert.equal(parseAppointmentTransition({ ...base, status: "completed" })?.status, "completed");
  assert.equal(parseAppointmentTransition({ ...base, status: "cancelled" })?.status, "cancelled");
  assert.equal(parseAppointmentTransition({ ...base, status: "no-show" })?.status, "no-show");
  for (const item of [{ status: "pending" }, { status: "confirmed" }, { expectedStatus: "cancelled", status: "completed" },
    { id: "bad", status: "cancelled" }, { expectedUpdatedAt: "bad", status: "cancelled" },
    { status: "cancelled", extra: true }]) {
    assert.equal(parseAppointmentTransition({ ...base, ...item }), null);
  }
});
