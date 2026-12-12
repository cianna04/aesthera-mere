export const BOOKING_STATUSES = ["pending", "confirmed", "completed", "cancelled", "no-show"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export type WebsiteBookingRequest = {
  id: string;
  created_at: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  preferred_date: string;
  preferred_time: string;
  appointment_type: "consultation" | "treatment";
  consultation_type: "in-clinic" | "online" | null;
  treatment: string | null;
  preferred_doctor: string | null;
  notes: string;
  status: BookingStatus;
};

export const BOOKING_REQUEST_COLUMNS = "id,created_at,first_name,last_name,phone,email,preferred_date,preferred_time,appointment_type,consultation_type,treatment,preferred_doctor,notes,status";

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === "string" && BOOKING_STATUSES.some((status) => status === value);
}

export function allowedNextStatuses(status: BookingStatus): BookingStatus[] {
  if (status === "pending") return ["confirmed", "cancelled"];
  if (status === "confirmed") return ["completed", "cancelled"];
  return [];
}

export function parseStatusChange(value: unknown): { status: BookingStatus; expectedStatus: BookingStatus } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value).sort();
  if (keys.join(",") !== "expectedStatus,status") return null;
  const update = value as { status?: unknown; expectedStatus?: unknown };
  if (!isBookingStatus(update.status) || !isBookingStatus(update.expectedStatus)) return null;
  return allowedNextStatuses(update.expectedStatus).includes(update.status)
    ? { status: update.status, expectedStatus: update.expectedStatus }
    : null;
}

/** Once scheduling exists, a confirmed request must change atomically with its appointment. */
export const isDirectRequestTransitionAllowed = (change: { status: BookingStatus; expectedStatus: BookingStatus }) =>
  change.expectedStatus === "pending" && change.status === "cancelled";
