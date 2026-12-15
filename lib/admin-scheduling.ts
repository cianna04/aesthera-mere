// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { clinicBookingMinutes, isClinicBookingDay } from "./clinic-booking-hours.ts";

export const APPOINTMENT_STATUSES = ["confirmed", "completed", "cancelled", "no-show"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export type ScheduledAppointment = {
  id: string;
  booking_request_id: string;
  doctor_id: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  created_at: string;
  updated_at: string;
  booking_requests?: {
    id: string;
    first_name: string;
    last_name: string;
    appointment_type: "consultation" | "treatment";
    treatment: string | null;
    preferred_doctor: string | null;
    preferred_date: string;
    preferred_time: string;
    phone: string;
    email: string;
  } | null;
  doctor_profiles?: { name: string } | null;
};

export const APPOINTMENT_COLUMNS = "id,booking_request_id,doctor_id,starts_at,ends_at,status,created_at,updated_at,booking_requests(id,first_name,last_name,appointment_type,treatment,preferred_doctor,preferred_date,preferred_time,phone,email),doctor_profiles(name)";

const dateTime = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const APPOINTMENT_DURATION_MINUTES = 30;

export function appointmentActionWindow(startsAt: string, endsAt: string, now = Date.now()) {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "invalid" as const;
  if (now < start) return "upcoming" as const;
  if (now < end) return "ongoing" as const;
  return "past" as const;
}

export function canTransitionAppointment(status: "completed" | "cancelled" | "no-show", window: ReturnType<typeof appointmentActionWindow>) {
  return status === "cancelled" ? window === "upcoming" : window === "ongoing" || window === "past";
}

export function appointmentInterval(date: string, startTime: string) {
  const local = `${date}T${startTime}`;
  if (!dateTime.test(local)) return null;
  const dateCheck = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(dateCheck.getTime()) || dateCheck.toISOString().slice(0, 10) !== date || !isClinicBookingDay(date)) return null;
  const [hour, minute] = startTime.split(":").map(Number);
  if (!clinicBookingMinutes(hour * 60 + minute, APPOINTMENT_DURATION_MINUTES)) return null;
  const start = new Date(`${local}:00+08:00`);
  const end = new Date(start.getTime() + APPOINTMENT_DURATION_MINUTES * 60_000);
  if (scheduledDateManila(end.toISOString()) !== date) return null;
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
}

/** Prepare a future draft without changing the confirmed appointment. */
export function rescheduleDraft(startsAt: string, now = Date.now()) {
  const date = scheduledDateManila(startsAt);
  const time = scheduledTimeManila(startsAt);
  if (Date.parse(startsAt) > now) return { date, time };
  const firstDay = new Date(`${scheduledDateManila(new Date(now).toISOString())}T12:00:00Z`);
  const nextTime = appointmentInterval(date, time) ? time : "11:00";
  for (let offset = 1; offset <= 7; offset++) {
    const day = new Date(firstDay);
    day.setUTCDate(day.getUTCDate() + offset);
    const candidate = day.toISOString().slice(0, 10);
    if (appointmentInterval(candidate, nextTime)) return { date: candidate, time: nextTime };
  }
  return { date: "", time: nextTime };
}

export function doctorHasAppointmentConflict(
  doctorId: string, interval: { startsAt: string; endsAt: string },
  appointments: readonly Pick<ScheduledAppointment, "id" | "doctor_id" | "starts_at" | "ends_at" | "status">[],
  excludeAppointmentId?: string,
) {
  const start = Date.parse(interval.startsAt);
  const end = Date.parse(interval.endsAt);
  return appointments.some((item) => item.id !== excludeAppointmentId && item.status === "confirmed" &&
    item.doctor_id === doctorId && start < Date.parse(item.ends_at) && end > Date.parse(item.starts_at));
}

export function requiresAppointmentDoctor(
  request: { appointment_type: string; preferred_doctor: string | null; treatment: string | null },
  doctorLedTreatments: readonly string[],
) {
  return request.appointment_type === "consultation" || Boolean(request.preferred_doctor) ||
    Boolean(request.treatment && doctorLedTreatments.includes(request.treatment));
}

export function preferredAppointmentDoctor(
  preference: string | null, doctors: readonly { id: string; name: string; short_name?: string }[],
) {
  const name = preference?.trim().toLowerCase();
  if (!name) return "";
  const matches = doctors.filter((doctor) =>
    [doctor.name, doctor.short_name].some((label) => label?.trim().toLowerCase() === name));
  return matches.length === 1 ? matches[0].id : "";
}

export function parseManilaSchedule(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entry = value as Record<string, unknown>;
  if (Object.keys(entry).sort().join(",") !== "date,doctorId,expectedStatus,expectedUpdatedAt,requestId,startTime") return null;
  if (typeof entry.requestId !== "string" || !uuid.test(entry.requestId) ||
    typeof entry.date !== "string" || typeof entry.startTime !== "string" ||
    typeof entry.doctorId !== "string" && entry.doctorId !== null ||
    (entry.doctorId !== null && !/^[a-z0-9-]{1,100}$/.test(entry.doctorId as string)) ||
    typeof entry.expectedStatus !== "string" || !["pending", "confirmed"].includes(entry.expectedStatus) ||
    (entry.expectedUpdatedAt !== null && (typeof entry.expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(entry.expectedUpdatedAt))))) return null;
  const interval = appointmentInterval(entry.date, entry.startTime);
  if (!interval || (entry.expectedStatus === "confirmed") !== Boolean(entry.expectedUpdatedAt)) return null;
  return { requestId: entry.requestId, doctorId: entry.doctorId as string | null,
    ...interval, expectedStatus: entry.expectedStatus as "pending" | "confirmed",
    expectedUpdatedAt: entry.expectedUpdatedAt as string | null };
}

export function parseAppointmentTransition(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entry = value as Record<string, unknown>;
  if (Object.keys(entry).sort().join(",") !== "expectedStatus,expectedUpdatedAt,id,status" ||
    typeof entry.id !== "string" || !uuid.test(entry.id) || entry.expectedStatus !== "confirmed" ||
    typeof entry.expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(entry.expectedUpdatedAt)) ||
    (entry.status !== "completed" && entry.status !== "cancelled" && entry.status !== "no-show")) return null;
  return { id: entry.id, expectedUpdatedAt: entry.expectedUpdatedAt, expectedStatus: "confirmed" as const, status: entry.status as "completed" | "cancelled" | "no-show" };
}

export function scheduledDateManila(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const part = (name: string) => parts.find((entry) => entry.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function scheduledTimeManila(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  return `${parts.find((part) => part.type === "hour")?.value}:${parts.find((part) => part.type === "minute")?.value}`;
}
