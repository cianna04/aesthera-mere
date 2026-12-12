export type PatientBooking = {
  id: string; first_name: string; last_name: string; phone: string; email: string;
  preferred_date: string; preferred_time: string; treatment: string | null;
  appointment_type: string; preferred_doctor: string | null; status: string; created_at: string;
};
export type PatientAppointment = {
  id: string; booking_request_id: string; starts_at: string; ends_at: string;
  status: string; doctor_profiles: { name: string } | null;
};
export type PatientBookingLink = { booking_request_id: string; patient_id: string };
export type PatientHistory = {
  id: string; bookingRequestId: string; appointmentId: string | null; patientId: string;
  date: string; time: string; treatment: string; doctor: string; status: string;
  bookedAt: string;
};

const manilaDate = (iso: string) => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date(iso));
const manilaTime = (iso: string) => new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}).format(new Date(iso));

/** Each linked booking appears once; its scheduled appointment supplies the actual visit time and status. */
export function buildPatientHistory(bookings: PatientBooking[], appointments: PatientAppointment[], links: PatientBookingLink[]) {
  const bookingById = new Map(bookings.map((booking) => [booking.id, booking]));
  const appointmentByBooking = new Map(appointments.map((appointment) => [appointment.booking_request_id, appointment]));
  return links.flatMap((link): PatientHistory[] => {
    const booking = bookingById.get(link.booking_request_id);
    if (!booking) return [];
    const appointment = appointmentByBooking.get(booking.id);
    return [{
      id: booking.id, bookingRequestId: booking.id, appointmentId: appointment?.id ?? null, patientId: link.patient_id,
      date: appointment ? manilaDate(appointment.starts_at) : booking.preferred_date,
      time: appointment ? manilaTime(appointment.starts_at) : booking.preferred_time,
      treatment: booking.treatment || (booking.appointment_type === "consultation" ? "Consultation" : "Treatment not recorded"),
      doctor: appointment?.doctor_profiles?.name || booking.preferred_doctor || "Not assigned",
      status: appointment?.status ?? booking.status,
      bookedAt: booking.created_at,
    }];
  }).sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
}

/** Contact matches are suggestions only; staff must confirm an explicit link. */
export function suggestedBookings(patient: { email: string; phone: string }, bookings: PatientBooking[], links: PatientBookingLink[]) {
  const linked = new Set(links.map((link) => link.booking_request_id));
  const email = patient.email.trim().toLowerCase();
  const normalizePhone = (value: string) => {
    const digits = value.replace(/\D/g, "");
    return digits.startsWith("63") ? `0${digits.slice(2)}` : digits;
  };
  const phone = normalizePhone(patient.phone);
  return bookings.filter((booking) => !linked.has(booking.id) && (
    (email.length > 0 && booking.email.trim().toLowerCase() === email) ||
    (phone.length >= 7 && normalizePhone(booking.phone) === phone)
  ));
}
