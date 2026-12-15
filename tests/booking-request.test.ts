import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { parseBookingRequest } from "../lib/booking-request.ts";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { availableDoctorSlots, doctorSlotsByDate, preferredSlotsForDoctor } from "../lib/booking-availability.ts";

const valid = {
  firstName: "Maria", lastName: "Reyes", phone: "+63 917 123 4567",
  email: "MARIA@example.com", date: "2026-12-08", time: "11:00 AM",
  appointmentType: "consultation", consultationType: "in-clinic",
  treatment: "", doctor: "", notes: "First visit", privacyAccepted: true,
};
const now = new Date("2026-12-07T03:00:00Z");

test("accepts and normalizes a valid booking request", () => {
  assert.deepEqual(parseBookingRequest(valid, now), {
    ...valid, email: "maria@example.com", consultationType: "in-clinic",
    treatment: null, doctor: null,
  });
});

test("rejects malformed, past, and non-calendar dates", () => {
  for (const date of ["2026-12-06", "2026-02-30", "2026-12-8", "2026-12-09"]) {
    assert.equal(parseBookingRequest({ ...valid, date }, now), null);
  }
});

test("requires consent and a selected treatment for treatment bookings", () => {
  assert.equal(parseBookingRequest({ ...valid, privacyAccepted: false }, now), null);
  assert.equal(parseBookingRequest({ ...valid, appointmentType: "treatment" }, now), null);
  assert.equal(parseBookingRequest({ ...valid, appointmentType: "treatment", treatment: "Facial" }, now)?.treatment, "Facial");
});

test("rejects unsupported time slots and oversized notes", () => {
  assert.equal(parseBookingRequest({ ...valid, time: "9:00 PM" }, now), null);
  assert.equal(parseBookingRequest({ ...valid, doctor: "Dr. Dan", time: "10:30 AM" }, now), null);
  assert.equal(parseBookingRequest({ ...valid, doctor: "Dr. Dan", time: "7:30 PM" }, now)?.time, "7:30 PM");
  assert.equal(parseBookingRequest({ ...valid, time: "8:00 PM" }, now), null);
  assert.equal(parseBookingRequest({ ...valid, doctor: "Dr. Dan", time: "9:15 AM" }, now), null);
  assert.equal(parseBookingRequest({ ...valid, notes: "x".repeat(2001) }, now), null);
  assert.equal(parseBookingRequest({ ...valid, notes: "First line\r\nSecond line" }, now)?.notes, "First line\nSecond line");
});

test("doctor time choices follow saved weekdays, hours, and leave", () => {
  const doctor = {
    id: "doctor-1", name: "Dr. Daniel", shortName: "Dr. Dan",
    scheduleVerified: true,
    weeklySchedule: [{ day: "Monday", enabled: true, startTime: "10:00", endTime: "12:00" }],
    leaveStartDate: null, leaveEndDate: null, leavePeriods: [],
  };
  assert.deepEqual(preferredSlotsForDoctor("2026-12-14", doctor), ["11:00 AM", "11:30 AM"]);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-14", { ...doctor, weeklySchedule: [{ day: "Monday", enabled: true, startTime: "09:00", endTime: "10:00" }] }), []);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-16", { ...doctor, weeklySchedule: [{ day: "Wednesday", enabled: true, startTime: "11:00", endTime: "20:00" }] }), []);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-15", doctor), []);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-14", { ...doctor, leaveStartDate: "2026-12-14", leaveEndDate: "2026-12-15" }), []);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-14", { ...doctor, leavePeriods: [{ startDate: "2026-12-14", endDate: "2026-12-14" }, { startDate: "2026-12-21", endDate: "2026-12-22" }] }), []);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-21", { ...doctor, leavePeriods: [{ startDate: "2026-12-14", endDate: "2026-12-14" }, { startDate: "2026-12-21", endDate: "2026-12-22" }] }), []);
  assert.deepEqual(preferredSlotsForDoctor("2026-12-14", { ...doctor, weeklySchedule: [] }), []);
  const clinicSlots = preferredSlotsForDoctor("2026-12-14", { ...doctor, scheduleVerified: false });
  assert.equal(clinicSlots[0], "11:00 AM");
  assert.equal(clinicSlots.at(-1), "7:30 PM");
  assert.deepEqual(preferredSlotsForDoctor("2026-12-16", { ...doctor, scheduleVerified: false }), []);
});

test("confirmed appointment hides every overlapping doctor slot, not the adjacent slot", () => {
  const doctor = { id: "doctor-1", name: "Dr. Test", shortName: "Dr. Test",
    scheduleVerified: false, weeklySchedule: [], leaveStartDate: null, leaveEndDate: null, leavePeriods: [] };
  const slots = availableDoctorSlots("2026-12-14", doctor, [
    { starts_at: "2026-12-14T03:15:00Z", ends_at: "2026-12-14T03:45:00Z" },
  ]);
  assert.equal(slots.includes("11:00 AM"), false);
  assert.equal(slots.includes("11:30 AM"), false);
  assert.equal(slots.includes("12:00 PM"), true);
});

test("no-preference availability excludes leave, closed days, and fully booked times while listing open doctors", () => {
  const base = { scheduleVerified: true, leaveStartDate: null, leaveEndDate: null,
    weeklySchedule: [{ day: "Monday", enabled: true, startTime: "11:00", endTime: "12:00" }] };
  const doctors = [
    { ...base, id: "doctor-1", name: "Dr. One", shortName: "Dr. One", leavePeriods: [{ startDate: "2026-12-21", endDate: "2026-12-21" }] },
    { ...base, id: "doctor-2", name: "Dr. Two", shortName: "Dr. Two", leavePeriods: [] },
  ];
  const slots = doctorSlotsByDate("2026-12", doctors, [
    { doctor_id: "doctor-2", starts_at: "2026-12-14T03:00:00Z", ends_at: "2026-12-14T03:30:00Z" },
    { doctor_id: "doctor-2", starts_at: "2026-12-21T03:00:00Z", ends_at: "2026-12-21T04:00:00Z" },
  ]);
  assert.deepEqual(slots["2026-12-14"], { "11:00 AM": ["doctor-1"], "11:30 AM": ["doctor-1", "doctor-2"] });
  assert.equal(slots["2026-12-21"], undefined);
  assert.equal(slots["2026-12-16"], undefined);
});
