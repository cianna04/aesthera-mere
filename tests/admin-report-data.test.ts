import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript runner requires the explicit extension.
import { buildReportRows, overviewStats } from "../lib/admin-report-data.ts";

const request = { id: "booking-1", first_name: "Ana", last_name: "Reyes", email: "ana@example.com",
  preferred_date: "2026-12-12", preferred_time: "10:00", appointment_type: "treatment",
  treatment: "Facial", preferred_doctor: "Dr. A", status: "confirmed" };

test("one confirmed booking produces one report row with actual scheduled Manila time", () => {
  const rows = buildReportRows([request], [{ id: "appointment-1", booking_request_id: request.id,
    starts_at: "2026-12-12T06:30:00Z", status: "completed", doctor_profiles: { name: "Dr. B" } }]);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].date, rows[0].time, rows[0].doctor, rows[0].status],
    ["2026-12-12", "14:30", "Dr. B", "Completed"]);
});

test("cancelled and no-show bookings are counted without duplicate patient identities", () => {
  const requests = [request, { ...request, id: "booking-2", status: "cancelled" },
    { ...request, id: "booking-3", email: "ben@example.com", status: "no-show" }];
  const rows = buildReportRows(requests, []);
  assert.deepEqual(rows.map((row: { status: string }) => row.status), ["Confirmed", "Cancelled", "No-show"]);
  const summary = overviewStats(rows, 2, "2026-12-12", requests);
  assert.equal(summary.monthlyBookedPatients, 2);
  assert.equal(summary.weeklyCounts.reduce((sum: number, value: number) => sum + value, 0), 3);
});
