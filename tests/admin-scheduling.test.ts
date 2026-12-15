import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { appointmentActionWindow, appointmentInterval, canTransitionAppointment, doctorHasAppointmentConflict, parseManilaSchedule, parseAppointmentTransition, preferredAppointmentDoctor, requiresAppointmentDoctor, rescheduleDraft, scheduledDateManila, scheduledTimeManila } from "../lib/admin-scheduling.ts";

const requestId = "11111111-1111-4111-8111-111111111111";
const appointmentId = "22222222-2222-4222-8222-222222222222";
const schedule = { requestId, doctorId: "dr-raine", date: "2026-12-10", startTime: "11:00", expectedStatus: "pending", expectedUpdatedAt: null };

test("confirmation keeps the request link, doctor and real Manila start/end instants", () => {
  assert.deepEqual(parseManilaSchedule(schedule), {
    requestId, doctorId: "dr-raine", startsAt: "2026-12-10T03:00:00.000Z", endsAt: "2026-12-10T03:30:00.000Z",
    expectedStatus: "pending", expectedUpdatedAt: null,
  });
  assert.equal(scheduledDateManila("2026-12-10T03:00:00Z"), "2026-12-10");
  assert.equal(scheduledTimeManila("2026-12-10T03:00:00Z"), "11:00");
});

test("rescheduling needs the current appointment version", () => {
  const parsed = parseManilaSchedule({ ...schedule, expectedStatus: "confirmed", expectedUpdatedAt: "2026-12-10T00:00:00Z" });
  assert.equal(parsed?.expectedStatus, "confirmed");
  assert.equal(parsed?.expectedUpdatedAt, "2026-12-10T00:00:00Z");
  assert.equal(parseManilaSchedule({ ...schedule, expectedStatus: "confirmed" }), null);
});

test("reschedule drafts keep an upcoming slot and suggest a future open day for a past slot", () => {
  const start = "2026-12-15T07:00:00Z"; // Tuesday, 3:00 PM Manila
  assert.deepEqual(rescheduleDraft(start, Date.parse("2026-12-15T06:00:00Z")), { date: "2026-12-15", time: "15:00" });
  assert.deepEqual(rescheduleDraft(start, Date.parse("2026-12-15T08:00:00Z")), { date: "2026-12-17", time: "15:00" });
});

test("invalid dates, ranges, identifiers and statuses cannot reach the scheduling RPC", () => {
  for (const item of [
    { date: "2026-02-30" }, { date: "2026-12-09" }, { startTime: "10:30" }, { startTime: "19:31" }, { startTime: "20:00" }, { startTime: "25:00" }, { startTime: "23:45" }, { endTime: "18:00" },
    { requestId: "invalid" }, { doctorId: "Dr Raine" }, { expectedStatus: "completed" },
    { expectedUpdatedAt: "invalid" }, { date: "2026-12-10", endTime: "09:00" },
    { unexpectedField: "x" },
  ]) assert.equal(parseManilaSchedule({ ...schedule, ...item }), null);
});

test("start changes recalculate the end and a named doctor is preselected by full name or alias", () => {
  assert.equal(appointmentInterval(schedule.date, "11:45")?.endsAt, "2026-12-10T04:15:00.000Z");
  assert.equal(appointmentInterval(schedule.date, "19:30")?.endsAt, "2026-12-10T12:00:00.000Z");
  const doctors = [{ id: "raine", name: "Dr. Raine Santos", short_name: "Dr. Raine" }];
  assert.equal(preferredAppointmentDoctor(" dr. raine ", doctors), "raine");
  assert.equal(preferredAppointmentDoctor("dr. raine santos", doctors), "raine");
  assert.equal(preferredAppointmentDoctor("Dr. Other", doctors), "");
  assert.equal(requiresAppointmentDoctor({ appointment_type: "consultation", preferred_doctor: null, treatment: null }, []), true);
  assert.equal(requiresAppointmentDoctor({ appointment_type: "treatment", preferred_doctor: null, treatment: "Facial" }, ["Injectable"]), false);
  assert.equal(requiresAppointmentDoctor({ appointment_type: "treatment", preferred_doctor: null, treatment: "Injectable" }, ["Injectable"]), true);
});

test("doctor conflict check ignores the current appointment but blocks overlapping confirmed ones", () => {
  const interval = appointmentInterval("2026-12-10", "11:00")!;
  const existing = [{ id: appointmentId, doctor_id: "dr-raine", starts_at: "2026-12-10T03:15:00Z", ends_at: "2026-12-10T03:45:00Z", status: "confirmed" as const }];
  assert.equal(doctorHasAppointmentConflict("dr-raine", interval, existing), true);
  assert.equal(doctorHasAppointmentConflict("dr-raine", interval, existing, appointmentId), false);
  assert.equal(doctorHasAppointmentConflict("dr-other", interval, existing), false);
  assert.equal(doctorHasAppointmentConflict("dr-raine", appointmentInterval("2026-12-10", "11:45")!, existing), false);
});

test("upcoming appointments can be rescheduled or cancelled; no-show waits until the slot starts", () => {
  const start = "2026-12-29T03:00:00Z";
  const end = "2026-12-29T03:30:00Z";
  assert.equal(appointmentActionWindow(start, end, Date.parse("2026-12-29T02:59:59Z")), "upcoming");
  assert.equal(appointmentActionWindow(start, end, Date.parse(start)), "ongoing");
  assert.equal(appointmentActionWindow(start, end, Date.parse(end)), "past");
  assert.equal(appointmentActionWindow("invalid", end), "invalid");
  assert.equal(canTransitionAppointment("no-show", "upcoming"), false);
  assert.equal(canTransitionAppointment("no-show", "ongoing"), true);
  assert.equal(canTransitionAppointment("completed", "ongoing"), true);
  assert.equal(canTransitionAppointment("cancelled", "ongoing"), false);
  assert.equal(canTransitionAppointment("cancelled", "upcoming"), true);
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
