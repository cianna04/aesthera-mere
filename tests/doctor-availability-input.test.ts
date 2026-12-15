import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { editableWeeklySchedule, parseDoctorAvailabilityInput } from "../lib/doctor-availability-input.ts";

const schedule = editableWeeklySchedule([{ day: "Monday", enabled: true, startTime: "10:00", endTime: "16:00" }]);
const valid = {
  id: "doctor-dan",
  expectedUpdatedAt: "2026-12-15T01:00:00.000Z",
  weeklySchedule: schedule,
  scheduleVerified: true,
  leavePeriods: [{ startDate: "2026-12-23", endDate: "2026-12-24" }, { startDate: "2027-01-04", endDate: "2027-01-04" }],
};

test("front desk availability accepts verified hours and leave", () => {
  assert.deepEqual(parseDoctorAvailabilityInput(valid), valid);
  assert.equal(schedule.length, 7);
});

test("availability input rejects invalid hours, leave, and website fields", () => {
  assert.equal(parseDoctorAvailabilityInput({ ...valid, weeklySchedule: schedule.map((day) => day.day === "Monday" ? { ...day, endTime: "09:00" } : day) }), null);
  assert.equal(parseDoctorAvailabilityInput({ ...valid, leavePeriods: [{ startDate: "2026-02-30", endDate: "2026-03-01" }] }), null);
  assert.equal(parseDoctorAvailabilityInput({ ...valid, leavePeriods: [...valid.leavePeriods, { startDate: "2026-12-24", endDate: "2026-12-26" }] }), null);
  assert.equal(parseDoctorAvailabilityInput({ ...valid, weeklySchedule: [], scheduleVerified: true }), null);
  assert.equal(parseDoctorAvailabilityInput({ ...valid, name: "Changed website name" }), null);
});
