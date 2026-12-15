import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node's TypeScript runner requires the explicit extension.
import { asksAvailabilityQuestion, asksDoctorAvailability, asksGeneralDoctorAvailability, doctorAvailabilityContext, doctorAvailabilityMessage, doctorFromQuestion, doctorReferenceFromQuestion, generalDoctorAvailabilityMessage, isDoctorScheduleFollowUp, requestedRelativeDay, requestedWeekdays, unavailableDoctorScheduleFollowUp, unknownDoctorAvailabilityMessage, unknownDoctorMessage } from "../lib/assistant-availability.ts";
import type { DoctorProfile } from "../types/doctor.ts";

const doctor = (id: string, name: string, shortName: string): DoctorProfile => ({
  id, slug: id, name, shortName, title: "Aesthetic Physician", tagline: "", image: "", homeSummary: "", homeImage: "",
  biography: [], expertise: [], credentials: [], affiliations: [], leaveStartDate: null, leaveEndDate: null, leavePeriods: [],
  weeklySchedule: [{ day: "Friday", enabled: true, startTime: "09:00", endTime: "17:00" }],
  scheduleVerified: false, sortOrder: 1, createdAt: "", updatedAt: "",
});

const doctors = [
  doctor("dr-ian", "Dr. Ian Roces", "Dr. Ian"),
  doctor("dr-raine", "Dr. Raine", "Dr. Raine"),
  doctor("dr-dan", "Dr. John Daniel Co", "Dr. Dan"),
];
const clinicHours = "Monday–Tuesday and Thursday–Sunday: 10:00 AM–8:00 PM\nWednesday: Closed";

test("doctor availability takes priority over clinic-hour day keywords", () => {
  const question = "Is Doc Ian available on Monday or Wednesday?";
  const matched = doctorFromQuestion(question, doctors);
  assert.equal(matched?.id, "dr-ian");
  assert.equal(asksDoctorAvailability(question, matched), true);
  const answer = doctorAvailabilityMessage("en", matched!, requestedWeekdays(question), clinicHours);
  assert.match(answer.text, /Monday[\s\S]*can't confirm/i);
  assert.match(answer.text, /Wednesday: The clinic is closed/i);
});

test("Taglish and aliases work for all doctors", () => {
  for (const [question, id] of [["Available ba si Doc Raine ng Friday?", "dr-raine"], ["Sched ni Doc Dan sa Monday?", "dr-dan"]]) {
    const matched = doctorFromQuestion(question, doctors);
    assert.equal(matched?.id, id);
    assert.equal(asksDoctorAvailability(question, matched), true);
  }
});

test("follow-up context retains the selected doctor", () => {
  assert.equal(doctorAvailabilityContext("doctor-availability-dr-ian", doctors)?.id, "dr-ian");
  assert.deepEqual(requestedWeekdays("How about Friday?"), ["Friday"]);
  assert.equal(isDoctorScheduleFollowUp("How about Friday?"), true);
  assert.equal(isDoctorScheduleFollowUp("What about tomorrow?"), true);
  assert.equal(isDoctorScheduleFollowUp("Paano bukas?"), true);
  assert.equal(isDoctorScheduleFollowUp("Is the clinic open on Friday?"), false);
});

test("an explicit unknown doctor never inherits the previous doctor's context", () => {
  const question = "Is Doc Sam available on Monday or Wednesday?";
  assert.equal(doctorFromQuestion(question, doctors), undefined);
  assert.equal(doctorReferenceFromQuestion(question), "Doc Sam");
  assert.equal(asksAvailabilityQuestion(question), true);
  const answer = unknownDoctorAvailabilityMessage("en", "Doc Sam", requestedWeekdays(question), clinicHours);
  assert.match(answer, /Doc Sam/);
  assert.match(answer, /not in the current verified/i);
  assert.doesNotMatch(answer, /Ian|Raine|Daniel/);
  assert.match(answer, /Wednesday:[*]* The clinic is closed/i);
});

test("a day-only follow-up has no false explicit doctor reference", () => {
  assert.equal(doctorReferenceFromQuestion("How about Friday?"), undefined);
  assert.equal(doctorAvailabilityContext("doctor-availability-dr-ian", doctors)?.id, "dr-ian");
});

test("unknown names without a Doc prefix also override stale context", () => {
  assert.equal(doctorReferenceFromQuestion("Is Sam available on Monday?"), "Sam");
  assert.equal(doctorReferenceFromQuestion("Available ba si Alex ng Friday?"), "Alex");
  assert.equal(doctorFromQuestion("Is Sam available on Monday?", doctors), undefined);
  assert.equal(doctorFromQuestion("Available ba si Alex ng Friday?", doctors), undefined);
});

test("generic availability wording does not invent a doctor name", () => {
  assert.equal(doctorReferenceFromQuestion("Is the doctor available on Monday?"), undefined);
  assert.equal(doctorReferenceFromQuestion("Is the clinic open on Monday?"), undefined);
});

test("general doctor availability questions never turn time or query words into names", () => {
  for (const question of [
    "who is available doctor today?", "sinong doctor available ngayon?", "may doctor ba today?",
    "who's on duty tomorrow?", "available doctor today??", "is there a doctor today?",
    "doc today?", "doctor for today?", "doctor on duty?", "sino ang naka duty bukas?", "doctors available ba ngayon?",
  ]) {
    assert.equal(doctorReferenceFromQuestion(question), undefined, question);
    assert.equal(doctorFromQuestion(question, doctors), undefined, question);
    assert.equal(asksGeneralDoctorAvailability(question), true, question);
  }
  assert.equal(doctorReferenceFromQuestion("what doctors do you have?"), undefined);
  assert.equal(asksGeneralDoctorAvailability("what doctors do you have?"), false);
});

test("a verified doctor name remains distinct from generic availability", () => {
  assert.equal(doctorFromQuestion("available ba si Dr. Ian?", doctors)?.id, "dr-ian");
  assert.equal(doctorReferenceFromQuestion("available ba si Dr. Ian?"), "Doc Ian");
  assert.equal(asksGeneralDoctorAvailability("available ba si Dr. Ian?"), true);
  assert.equal(doctorFromQuestion("What doctors do you have?", doctors), undefined);
});

test("today and tomorrow resolve in the clinic timezone", () => {
  const now = new Date("2026-12-14T18:00:00Z");
  assert.deepEqual(requestedRelativeDay("who is available doctor today?", now), { day: "Tuesday", date: "2026-12-15" });
  assert.deepEqual(requestedRelativeDay("who's on duty tomorrow?", now), { day: "Wednesday", date: "2026-12-16" });
});

test("today's availability response is concise and avoids a weekday prefix", () => {
  const listed = { ...doctors[0], scheduleVerified: true, weeklySchedule: [{ day: "Tuesday", enabled: true, startTime: "11:00", endTime: "20:00" }] };
  const answer = generalDoctorAvailabilityMessage("en", [listed], ["Tuesday"], clinicHours, "2026-12-15");
  assert.match(answer, /Dr\. Ian.*scheduled/);
  assert.doesNotMatch(answer, /^Tuesday:|published schedule|live appointment slots/);
  assert.equal((answer.match(/confirm/gi) ?? []).length, 0);
});

test("general answer uses only verified schedules and never claims an open slot", () => {
  const unverified = generalDoctorAvailabilityMessage("en", doctors, ["Friday"], clinicHours);
  assert.match(unverified, /can't confirm which doctor is on duty/i);
  assert.doesNotMatch(unverified, /Ian|Raine|Daniel/);
  const verified = generalDoctorAvailabilityMessage("en", [{ ...doctors[0], scheduleVerified: true }], ["Friday"], clinicHours);
  assert.match(verified, /Dr\. Ian/);
  assert.match(verified, /check with the clinic/i);
  assert.doesNotMatch(verified, /published schedule|live appointment slots/i);
  const closed = generalDoctorAvailabilityMessage("fil", doctors, ["Wednesday"], clinicHours);
  assert.match(closed, /Sarado ang clinic/);
  const onLeave = generalDoctorAvailabilityMessage("en", [{ ...doctors[0], scheduleVerified: true, leaveStartDate: "2026-12-18", leaveEndDate: "2026-12-20" }], ["Friday"], clinicHours, "2026-12-18");
  assert.doesNotMatch(onLeave, /Dr\. Ian/);
});

test("unverified placeholder schedules are never presented as availability", () => {
  const answer = doctorAvailabilityMessage("en", doctors[0], ["Friday"], clinicHours);
  assert.match(answer.text, /can't confirm.*duty schedule/i);
  assert.doesNotMatch(answer.text, /listed for/);
});

test("future verified schedules are used with confirmation wording", () => {
  const answer = doctorAvailabilityMessage("en", { ...doctors[0], scheduleVerified: true }, ["Friday"], clinicHours);
  assert.match(answer.text, /9:00 AM–5:00 PM/);
  assert.match(answer.text, /clinic will confirm the slot/i);
});

test("known doctor leave overrides a verified weekly schedule for a specific date", () => {
  const onLeave = { ...doctors[0], scheduleVerified: true, leaveStartDate: "2026-12-18", leaveEndDate: "2026-12-20" };
  const answer = doctorAvailabilityMessage("en", onLeave, ["Friday"], clinicHours, "2026-12-18");
  assert.match(answer.text, /on leave/i);
  assert.doesNotMatch(answer.text, /listed for/);
  const separatePeriods = { ...doctors[0], scheduleVerified: true, leavePeriods: [
    { startDate: "2026-12-18", endDate: "2026-12-18" },
    { startDate: "2027-01-01", endDate: "2027-01-02" },
  ] };
  assert.match(doctorAvailabilityMessage("en", separatePeriods, ["Friday"], clinicHours, "2027-01-01").text, /on leave/i);
});

test("unknown doctor profile questions identify the name without substituting the whole team", () => {
  const question = "sino si doc cianna";
  const reference = doctorReferenceFromQuestion(question);
  assert.equal(reference, "Doc Cianna");
  assert.equal(doctorFromQuestion(question, doctors), undefined);
  const answer = unknownDoctorMessage("fil", reference!, doctors);
  assert.match(answer, /Wala si \*\*Doc Cianna\*\*/);
  assert.match(answer, /Dr\. Ian|Dr\. Raine|Dr\. Dan/);
  assert.doesNotMatch(answer, /medical team includes/i);
});

test("unknown doctor booking requests retain the booking handoff without validating the name", () => {
  const question = "I want to book Doc Cianna";
  const reference = doctorReferenceFromQuestion(question);
  assert.equal(reference, "Doc Cianna");
  assert.equal(doctorFromQuestion(question, doctors), undefined);
  const answer = unknownDoctorMessage("en", reference!, doctors, true);
  assert.match(answer, /not in the current verified/i);
  assert.match(answer, /Book Now/);
  assert.match(answer, /does not confirm the doctor or appointment/i);
});

test("doctor data outage follow-ups use clinic hours without inventing a doctor schedule", () => {
  const friday = unavailableDoctorScheduleFollowUp("en", requestedWeekdays("What about Friday?"), clinicHours);
  assert.match(friday, /Friday:[*]* The clinic is open/);
  assert.match(friday, /can't check the doctor's schedule right now/);
  assert.match(friday, /Book Now/);
  const wednesday = unavailableDoctorScheduleFollowUp("en", requestedWeekdays("How about Wednesday?"), clinicHours);
  assert.match(wednesday, /Wednesday:[*]* The clinic is closed/);
  assert.doesNotMatch(wednesday, /Dr\. Ian|Dr\. Raine/);
});
