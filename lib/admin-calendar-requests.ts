import type { BookingStatus, WebsiteBookingRequest } from "./admin-booking-requests";

export const OPEN_BOOKING_REQUEST_EVENT = "aesthera-admin-open-booking-request";
export const BOOKING_REQUEST_VIEWED_EVENT = "aesthera-admin-booking-request-viewed";

export function parseCalendarRange(from: string | null, to: string | null) {
  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return null;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) ||
    new Date(start).toISOString().slice(0, 10) !== from ||
    new Date(end).toISOString().slice(0, 10) !== to ||
    end < start || end - start > 366 * 86_400_000) return null;
  return { from, to };
}

export function calendarRequests(requests: WebsiteBookingRequest[], status: BookingStatus | "all") {
  const valid = requests.filter((request) => parseCalendarRange(request.preferred_date, request.preferred_date));
  const visible = valid.filter((request) => status === "all" || request.status === status);
  return visible.sort((a, b) => a.preferred_date.localeCompare(b.preferred_date) ||
    (preferredTime24(a.preferred_time) ?? a.preferred_time).localeCompare(preferredTime24(b.preferred_time) ?? b.preferred_time) || a.id.localeCompare(b.id));
}

export function requestedTime(value: string) {
  const normalized = preferredTime24(value);
  if (!normalized) return null;
  const [hour, minute] = normalized.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

/** Website requests use AM/PM; older requests may already contain 24-hour time. */
export function preferredTime24(value: string) {
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return value;
  const match = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]) % 12 + (match[3] === "PM" ? 12 : 0);
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}
