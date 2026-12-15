import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { doctorScheduleError } from "../lib/admin-doctor-availability.ts";

const doctor = {
  leave_start_date: null, leave_end_date: null, schedule_verified: true,
  weekly_schedule: [{ day: "Monday", enabled: true, startTime: "10:00", endTime: "15:00" }],
};
const start = "2027-01-04T02:00:00Z";
const end = "2027-01-04T03:00:00Z";

test("verified doctor hours require an enabled weekday and full interval", () => {
  assert.equal(doctorScheduleError(doctor, start, end), null);
  assert.equal(doctorScheduleError(doctor, "2027-01-05T02:00:00Z", "2027-01-05T03:00:00Z"), "Doctor is not scheduled that day");
  assert.equal(doctorScheduleError(doctor, "2027-01-04T01:30:00Z", end), "Outside verified doctor hours");
  assert.equal(doctorScheduleError(doctor, start, "2027-01-04T08:00:00Z"), "Outside verified doctor hours");
});

test("recorded leave blocks even unverified doctor hours", () => {
  assert.equal(doctorScheduleError({ ...doctor, schedule_verified: false }, start, end), null);
  assert.equal(doctorScheduleError({ ...doctor, schedule_verified: false, leave_start_date: "2027-01-04", leave_end_date: "2027-01-04" }, start, end), "Doctor is on recorded leave");
  assert.equal(doctorScheduleError({ ...doctor, schedule_verified: false, leave_periods: [{ startDate: "2027-01-04", endDate: "2027-01-04" }, { startDate: "2027-01-11", endDate: "2027-01-12" }] }, start, end), "Doctor is on recorded leave");
});
