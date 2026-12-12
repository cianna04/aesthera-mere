import { preferredTime24 } from "./admin-calendar-requests";
import { scheduledDateManila, scheduledTimeManila, type ScheduledAppointment } from "./admin-scheduling";
import type { WebsiteBookingRequest } from "./admin-booking-requests";

/** Active admin readers use Supabase appointment and request APIs. */
export const APPOINTMENTS_STORAGE_KEY = "aesthera-admin-overview-appointments-v1";
export const APPOINTMENTS_CHANGE_EVENT = "aesthera-admin-appointments-change";

type AppointmentSource = {
  list(): Promise<unknown[] | null>;
  save(records: readonly unknown[]): Promise<void>;
};

const liveSource: AppointmentSource = {
  async list() {
    const [scheduledResponse, requestResponse] = await Promise.all([
      fetch("/api/admin/appointments", { cache: "no-store" }),
      fetch("/api/admin/booking-requests", { cache: "no-store" }),
    ]);
    if (!scheduledResponse.ok || !requestResponse.ok) throw new Error("Live appointments could not be loaded.");
    const scheduled = await scheduledResponse.json() as { appointments?: ScheduledAppointment[]; truncated?: boolean };
    const bookings = await requestResponse.json() as { requests?: WebsiteBookingRequest[]; truncated?: boolean };
    if (!Array.isArray(scheduled.appointments) || !Array.isArray(bookings.requests) || scheduled.truncated || bookings.truncated) {
      throw new Error("The live schedule is incomplete. Use a shorter view in Appointments.");
    }
    return [
      ...scheduled.appointments.map((item) => ({
        id: item.id, patientId: item.booking_request_id,
        client: `${item.booking_requests?.first_name ?? ""} ${item.booking_requests?.last_name ?? ""}`.trim(),
        treatment: item.booking_requests?.treatment ?? item.booking_requests?.appointment_type ?? "Appointment",
        doctor: item.doctor_profiles?.name ?? "Not assigned", date: scheduledDateManila(item.starts_at),
        time: scheduledTimeManila(item.starts_at), status: item.status[0].toUpperCase() + item.status.slice(1),
        phone: item.booking_requests?.phone ?? "", email: item.booking_requests?.email ?? "", source: "Website",
      })),
      ...bookings.requests.filter((item) => item.status === "pending").map((item) => ({
        id: item.id, patientId: item.id, client: `${item.first_name} ${item.last_name}`,
        treatment: item.treatment ?? item.appointment_type, doctor: item.preferred_doctor ?? "Not assigned",
        date: item.preferred_date, time: preferredTime24(item.preferred_time) ?? "", status: "Pending",
        phone: item.phone, email: item.email, source: "Website",
      })),
    ];
  },
  async save(records) {
    window.localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new Event(APPOINTMENTS_CHANGE_EVENT));
  },
};

export const listAppointmentRecords = () => liveSource.list();
export const saveAppointmentRecords = (records: readonly unknown[]) => liveSource.save(records);
