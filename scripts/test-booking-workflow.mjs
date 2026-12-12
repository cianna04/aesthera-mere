import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (process.env.BOOKING_WORKFLOW_TEST !== "1") throw new Error("Set BOOKING_WORKFLOW_TEST=1 to run disposable booking checks.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Supabase configuration is missing.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const notificationCheck = await db.from("booking_notifications").select("id").limit(1);
if (!notificationCheck.error || notificationCheck.error.code !== "PGRST205") {
  throw new Error("Do not run this test while notifications can be sent.");
}

const suffix = randomUUID().slice(0, 8);
const requestIds = [];
const report = { publicRequests: false, confirmed: false, rescheduled: false, conflictRejected: false,
  leaveRejected: false, completed: false, cancelled: false, calendarSynced: false, cleaned: false };
async function request(time, date = "2027-01-04") {
  const response = await fetch("http://localhost:3000/api/booking-requests", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ firstName: "Temporary", lastName: "Workflow", phone: "+63 900 000 0000",
      email: `booking-check-${suffix}@example.invalid`, date, time, appointmentType: "consultation",
      consultationType: "in-clinic", treatment: "", doctor: "", notes: "Disposable workflow test.", privacyAccepted: true }),
  });
  const body = await response.json();
  assert.equal(response.status, 201, JSON.stringify(body));
  requestIds.push(body.id);
  return body.id;
}
async function schedule(requestId, start, end, expectedStatus, expectedUpdatedAt = null) {
  return db.rpc("admin_schedule_appointment", { p_request_id: requestId, p_doctor_id: "dr-dan",
    p_starts_at: start, p_ends_at: end, p_expected_request_status: expectedStatus,
    p_expected_updated_at: expectedUpdatedAt });
}
async function row(requestId) {
  const result = await db.from("appointments").select("id,booking_request_id,starts_at,ends_at,status,updated_at")
    .eq("booking_request_id", requestId).single();
  if (result.error) throw result.error;
  return result.data;
}
try {
  const first = await request("10:00 AM");
  const second = await request("10:30 AM");
  const leave = await request("10:00 AM", "2026-12-23");
  report.publicRequests = true;

  const confirmed = await schedule(first, "2027-01-04T02:00:00Z", "2027-01-04T03:00:00Z", "pending");
  if (confirmed.error) throw confirmed.error;
  let firstRow = await row(first);
  assert.equal(firstRow.status, "confirmed");
  report.confirmed = true;

  const rescheduled = await schedule(first, "2027-01-04T03:00:00Z", "2027-01-04T04:00:00Z", "confirmed", firstRow.updated_at);
  if (rescheduled.error) throw rescheduled.error;
  firstRow = await row(first);
  assert.equal(firstRow.starts_at, "2027-01-04T03:00:00+00:00");
  report.rescheduled = true;

  const conflict = await schedule(second, "2027-01-04T03:30:00Z", "2027-01-04T04:30:00Z", "pending");
  assert.equal(conflict.error?.code, "23P01");
  report.conflictRejected = true;
  const onLeave = await schedule(leave, "2026-12-23T02:00:00Z", "2026-12-23T03:00:00Z", "pending");
  assert.equal(onLeave.error?.message, "Doctor is on recorded leave");
  report.leaveRejected = true;

  const secondConfirmed = await schedule(second, "2027-01-04T04:00:00Z", "2027-01-04T05:00:00Z", "pending");
  if (secondConfirmed.error) throw secondConfirmed.error;
  const secondRow = await row(second);
  const [completed, cancelled] = await Promise.all([
    db.rpc("admin_transition_appointment", { p_appointment_id: firstRow.id, p_expected_updated_at: firstRow.updated_at, p_status: "completed" }),
    db.rpc("admin_transition_appointment", { p_appointment_id: secondRow.id, p_expected_updated_at: secondRow.updated_at, p_status: "cancelled" }),
  ]);
  if (completed.error) throw completed.error;
  if (cancelled.error) throw cancelled.error;
  assert.equal((await row(first)).status, "completed");
  assert.equal((await row(second)).status, "cancelled");
  report.completed = true;
  report.cancelled = true;

  const calendar = await db.from("appointments").select("id,booking_request_id,status,booking_requests(id,status)")
    .in("booking_request_id", [first, second]);
  if (calendar.error) throw calendar.error;
  assert.equal(calendar.data.length, 2);
  assert.deepEqual(new Set(calendar.data.map((item) => item.status)), new Set(["completed", "cancelled"]));
  assert.ok(calendar.data.every((item) => item.booking_requests.status === item.status));
  report.calendarSynced = true;
} finally {
  if (requestIds.length) {
    const appointments = await db.from("appointments").delete().in("booking_request_id", requestIds);
    if (appointments.error) throw appointments.error;
    const requests = await db.from("booking_requests").delete().in("id", requestIds);
    if (requests.error) throw requests.error;
  }
  report.cleaned = true;
}
console.log(JSON.stringify(report));
