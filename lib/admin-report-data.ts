export type ReportStatus = "Pending" | "Confirmed" | "Completed" | "Cancelled" | "No-show";
export type ReportRow = { id: string; date: string; dateAssumed: false; time: string; client: string;
  treatment: string; doctor: string; source: string; status: ReportStatus };
export type BookingForReport = { id: string; first_name: string; last_name: string; preferred_date: string;
  preferred_time: string; treatment: string | null; appointment_type: string; preferred_doctor: string | null;
  status: string; email: string };
export type AppointmentForReport = { id: string; booking_request_id: string; starts_at: string;
  status: string; doctor_profiles: { name: string } | null };

export function manilaDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
export function manilaTime(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  return `${parts.find((part) => part.type === "hour")?.value ?? "00"}:${parts.find((part) => part.type === "minute")?.value ?? "00"}`;
}
function reportStatus(value: string): ReportStatus {
  if (value === "confirmed") return "Confirmed";
  if (value === "completed") return "Completed";
  if (value === "cancelled") return "Cancelled";
  if (value === "no-show") return "No-show";
  return "Pending";
}

/** One report row per booking request, even after it becomes an appointment. */
export function buildReportRows(requests: BookingForReport[], appointments: AppointmentForReport[]): ReportRow[] {
  const scheduled = new Map(appointments.map((appointment) => [appointment.booking_request_id, appointment]));
  return requests.map((request) => {
    const appointment = scheduled.get(request.id);
    return {
      id: request.id,
      date: appointment ? manilaDate(appointment.starts_at) : request.preferred_date,
      dateAssumed: false,
      time: appointment ? manilaTime(appointment.starts_at) : request.preferred_time,
      client: `${request.first_name} ${request.last_name}`.trim(),
      treatment: request.treatment || (request.appointment_type === "consultation" ? "Consultation" : "Treatment not recorded"),
      doctor: appointment?.doctor_profiles?.name || request.preferred_doctor || "Not assigned",
      source: "Website",
      status: reportStatus(appointment?.status || request.status),
    };
  });
}

export function overviewStats(rows: ReportRow[], patientCount: number, today: string, requests: BookingForReport[]) {
  const start = new Date(`${today}T12:00:00+08:00`);
  const weekday = (start.getUTCDay() + 6) % 7;
  const weekStart = new Date(start.getTime() - weekday * 86400000);
  const weekDates = Array.from({ length: 7 }, (_, index) => new Date(weekStart.getTime() + index * 86400000)
    .toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }));
  const todayRows = rows.filter((row) => row.date === today);
  const requestEmail = new Map(requests.map((request) => [request.id, request.email.trim().toLowerCase()]));
  return { today: todayRows, weeklyCounts: weekDates.map((date) => rows.filter((row) => row.date === date).length),
    monthlyBookedPatients: new Set(rows.filter((row) => row.date.startsWith(today.slice(0, 7)))
      .map((row) => requestEmail.get(row.id) || row.id)).size,
    patientCount };
}
