import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { calendarRequests, parseCalendarRange, preferredTime24, requestedTime } from "../lib/admin-calendar-requests.ts";
import type { WebsiteBookingRequest } from "../lib/admin-booking-requests";

const request = (id: string, date: string, time: string, status: WebsiteBookingRequest["status"]): WebsiteBookingRequest => ({
  id, created_at: "2026-12-01T00:00:00Z", first_name: "Test", last_name: "Visitor",
  phone: "", email: "", preferred_date: date, preferred_time: time,
  appointment_type: "consultation", consultation_type: "in-clinic", treatment: null,
  preferred_doctor: null, notes: "", status,
});

test("calendar ranges accept real dates and reject invalid or oversized ranges", () => {
  assert.deepEqual(parseCalendarRange("2026-12-01", "2026-12-31"), { from: "2026-12-01", to: "2026-12-31" });
  for (const [from, to] of [["2026-02-30", "2026-03-01"], ["2026-12-31", "2026-12-01"],
    ["2026-01-01", "2028-01-01"], ["2026-12-01", null], ["bad", "2026-12-31"]]) {
    assert.equal(parseCalendarRange(from, to), null);
  }
});

test("real request calendar keeps statuses separate and sorts by requested date and time", () => {
  const records = [
    request("later", "2026-12-11", "15:00", "confirmed"),
    request("pending", "2026-12-10", "09:00", "pending"),
    request("earlier", "2026-12-10", "10:00", "confirmed"),
    request("invalid", "2026-02-30", "11:00", "confirmed"),
    request("first", "2026-12-10", "08:00", "confirmed"),
    request("afternoon", "2026-12-10", "1:00 PM", "confirmed"),
    request("cancelled", "2026-12-10", "07:00", "cancelled"),
  ];
  assert.deepEqual(calendarRequests(records, "confirmed").map((item) => item.id), ["first", "earlier", "afternoon", "later"]);
  assert.deepEqual(calendarRequests(records, "pending").map((item) => item.id), ["pending"]);
  assert.equal(calendarRequests(records, "all").length, 6);
  assert.equal(records[0].id, "later");
});

test("missing or invalid requested times are not turned into assigned times", () => {
  assert.equal(requestedTime("09:30"), "9:30 AM");
  assert.equal(requestedTime("15:00"), "3:00 PM");
  assert.equal(requestedTime("10:00 AM"), "10:00 AM");
  assert.equal(requestedTime("1:30 PM"), "1:30 PM");
  assert.equal(preferredTime24("12:00 AM"), "00:00");
  assert.equal(preferredTime24("12:30 PM"), "12:30");
  assert.equal(preferredTime24("1:30 PM"), "13:30");
  assert.equal(requestedTime(""), null);
  assert.equal(requestedTime("25:00"), null);
});
