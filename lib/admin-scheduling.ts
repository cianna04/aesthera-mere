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

export function parseManilaSchedule(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entry = value as Record<string, unknown>;
  if (Object.keys(entry).sort().join(",") !== "date,doctorId,endTime,expectedStatus,expectedUpdatedAt,requestId,startTime") return null;
  if (typeof entry.requestId !== "string" || !uuid.test(entry.requestId) ||
    typeof entry.date !== "string" || typeof entry.startTime !== "string" || typeof entry.endTime !== "string" ||
    typeof entry.doctorId !== "string" && entry.doctorId !== null ||
    (entry.doctorId !== null && !/^[a-z0-9-]{1,100}$/.test(entry.doctorId as string)) ||
    typeof entry.expectedStatus !== "string" || !["pending", "confirmed"].includes(entry.expectedStatus) ||
    (entry.expectedUpdatedAt !== null && (typeof entry.expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(entry.expectedUpdatedAt))))) return null;
  const startLocal = `${entry.date}T${entry.startTime}`;
  const endLocal = `${entry.date}T${entry.endTime}`;
  if (!dateTime.test(startLocal) || !dateTime.test(endLocal)) return null;
  const day = new Date(`${entry.date}T00:00:00+08:00`);
  const start = new Date(`${startLocal}:00+08:00`);
  const end = new Date(`${endLocal}:00+08:00`);
  if (Number.isNaN(day.getTime()) || new Date(day.getTime() + 8 * 3600000).toISOString().slice(0, 10) !== entry.date ||
    !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
    end.getTime() <= start.getTime() || end.getTime() - start.getTime() > 8 * 3600000) return null;
  return { requestId: entry.requestId, doctorId: entry.doctorId as string | null,
    startsAt: start.toISOString(), endsAt: end.toISOString(), expectedStatus: entry.expectedStatus as "pending" | "confirmed",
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
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function scheduledTimeManila(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  return `${parts.find((part) => part.type === "hour")?.value}:${parts.find((part) => part.type === "minute")?.value}`;
}
