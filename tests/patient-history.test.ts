import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { buildPatientHistory, suggestedBookings } from "../lib/patient-history.ts";

const booking = {
  id: "11111111-1111-4111-8111-111111111111", first_name: "Synthetic", last_name: "Patient",
  phone: "+63 917 555 0100", email: "synthetic@example.test", preferred_date: "2026-12-15",
  preferred_time: "09:00", treatment: "Facial", appointment_type: "treatment",
  preferred_doctor: null, status: "pending", created_at: "2026-12-10T00:00:00Z",
};
const patient = { email: "synthetic@example.test", phone: "+63 917 555 0100" };

test("unlinked website bookings never become patient history automatically", () => {
  assert.deepEqual(buildPatientHistory([booking], [], []), []);
  assert.deepEqual(suggestedBookings(patient, [booking], []), [booking]);
});

test("an explicit link joins the real scheduled appointment and survives a fresh read", () => {
  const links = [{ booking_request_id: booking.id, patient_id: "PAT-TEST" }];
  const appointments = [{ id: "22222222-2222-4222-8222-222222222222", booking_request_id: booking.id,
    starts_at: "2026-12-16T02:30:00Z", ends_at: "2026-12-16T03:30:00Z", status: "completed",
    doctor_profiles: { name: "Dr. Synthetic" } }];
  const history = buildPatientHistory([booking], appointments, links);
  assert.equal(history.length, 1);
  assert.equal(history[0].date, "2026-12-16");
  assert.equal(history[0].time, "10:30");
  assert.equal(history[0].status, "completed");
  assert.equal(history[0].doctor, "Dr. Synthetic");
  assert.deepEqual(suggestedBookings(patient, [booking], links), []);
});

test("contact suggestions require exact email or normalized phone and exclude already linked bookings", () => {
  assert.deepEqual(suggestedBookings({ email: "other@example.test", phone: "" }, [booking], []), []);
  assert.equal(suggestedBookings({ email: "", phone: "09175550100" }, [booking], []).length, 1);
});
