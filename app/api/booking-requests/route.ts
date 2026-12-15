import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseBookingRequest } from "@/lib/booking-request";
import { availableDoctorSlots, doctorSlotsByDate, type BookingDoctor } from "@/lib/booking-availability";
import { isClinicBookingDay } from "@/lib/clinic-booking-hours";
import { missingLeavePeriodsColumn } from "@/lib/doctor-leave";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const submissionId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const success = (id: string, status: 200 | 201) => Response.json({ id }, { status, headers });

type DoctorRow = { id: string; name: string; short_name: string; weekly_schedule: BookingDoctor["weeklySchedule"]; schedule_verified: boolean; leave_start_date: string | null; leave_end_date: string | null; leave_periods: BookingDoctor["leavePeriods"] };

function asBookingDoctor(profile: DoctorRow): BookingDoctor {
  return { id: profile.id, name: profile.name, shortName: profile.short_name,
    weeklySchedule: profile.weekly_schedule, scheduleVerified: profile.schedule_verified,
    leaveStartDate: profile.leave_start_date, leaveEndDate: profile.leave_end_date, leavePeriods: profile.leave_periods ?? [] };
}

function monthIsValid(month: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && Number(month.slice(0, 4)) >= 2020 && Number(month.slice(0, 4)) <= 2100;
}

async function publishedDoctors(db: SupabaseClient) {
  const { data, error: doctorError } = await db.from("doctor_profiles")
    .select("id,name,short_name,weekly_schedule,schedule_verified,leave_start_date,leave_end_date,leave_periods")
    .eq("is_published", true);
  if (missingLeavePeriodsColumn(doctorError)) {
    const fallback = await db.from("doctor_profiles")
      .select("id,name,short_name,weekly_schedule,schedule_verified,leave_start_date,leave_end_date")
      .eq("is_published", true);
    if (fallback.error) return null;
    return (fallback.data as DoctorRow[]).map(asBookingDoctor);
  }
  return doctorError ? null : (data as DoctorRow[]).map(asBookingDoctor);
}

async function confirmedAppointments(db: SupabaseClient, start: string, end: string) {
  const rows: { doctor_id: string | null; starts_at: string; ends_at: string }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error: lookupError } = await db.from("appointments")
      .select("doctor_id,starts_at,ends_at").eq("status", "confirmed")
      .lt("starts_at", end).gt("ends_at", start)
      .order("starts_at").order("id").range(offset, offset + 499);
    if (lookupError || !data) return null;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

async function openDoctorSlots(date: string, doctor: BookingDoctor) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const start = new Date(`${date}T00:00:00+08:00`);
  const end = new Date(start.getTime() + 86_400_000);
  const { data, error: scheduleError } = await db.from("appointments")
    .select("starts_at,ends_at").eq("doctor_id", doctor.id).eq("status", "confirmed")
    .lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString());
  if (scheduleError) return null;
  return availableDoctorSlots(date, doctor, data ?? []);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? "";
  const doctorId = searchParams.get("doctorId") ?? "";
  const month = searchParams.get("month") ?? "";
  if (month) {
    if (!monthIsValid(month)) return error("Invalid availability request.", 400);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) return error("Doctor availability is unavailable.", 503);
    try {
      const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const doctors = await publishedDoctors(db);
      if (!doctors) return error("Doctor availability is unavailable.", 503);
      const start = new Date(`${month}-01T00:00:00+08:00`);
      const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1) - 8 * 60 * 60_000);
      const appointments = await confirmedAppointments(db, start.toISOString(), end.toISOString());
      if (!appointments) return error("Doctor availability is unavailable.", 503);
      return Response.json({ days: doctorSlotsByDate(month, doctors, appointments) }, { headers });
    } catch { return error("Doctor availability is unavailable.", 503); }
  }
  if (!isClinicBookingDay(date) || !/^[a-z0-9-]{1,100}$/.test(doctorId)) return error("Invalid availability request.", 400);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return error("Doctor availability is unavailable.", 503);
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    let { data, error: doctorError } = await db.from("doctor_profiles")
      .select("id,name,short_name,weekly_schedule,schedule_verified,leave_start_date,leave_end_date,leave_periods")
      .eq("id", doctorId).eq("is_published", true).maybeSingle();
    if (missingLeavePeriodsColumn(doctorError)) {
      ({ data, error: doctorError } = await db.from("doctor_profiles")
        .select("id,name,short_name,weekly_schedule,schedule_verified,leave_start_date,leave_end_date")
        .eq("id", doctorId).eq("is_published", true).maybeSingle());
    }
    if (doctorError) return error("Doctor availability is unavailable.", 503);
    if (!data) return error("Doctor not found.", 404);
    const slots = await openDoctorSlots(date, asBookingDoctor(data));
    return slots ? Response.json({ slots }, { headers }) : error("Doctor availability is unavailable.", 503);
  } catch { return error("Doctor availability is unavailable.", 503); }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return error("Request not allowed.", 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return error("Expected JSON.", 415);
  const keyForRequest = request.headers.get("idempotency-key")?.toLowerCase();
  if (keyForRequest && !submissionId.test(keyForRequest)) return error("Invalid booking reference.", 400);
  if (Number(request.headers.get("content-length") || 0) > 5000) return error("Request is too large.", 413);
  let raw: string;
  try { raw = await request.text(); } catch { return error("Unable to read request.", 400); }
  if (raw.length > 5000) return error("Request is too large.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return error("Invalid JSON.", 400); }
  const booking = parseBookingRequest(body);
  if (!booking) return error("Please check your booking details and try again.", 400);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return error("Booking is temporarily unavailable. Please contact the clinic directly.", 503);
  try {
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const fields = {
      first_name: booking.firstName, last_name: booking.lastName,
      phone: booking.phone, email: booking.email, preferred_date: booking.date,
      preferred_time: booking.time, appointment_type: booking.appointmentType,
      consultation_type: booking.consultationType, treatment: booking.treatment,
      preferred_doctor: booking.doctor, notes: booking.notes,
    };
    async function checkSaved(id: string) {
      const { data, error: lookupError } = await supabase.from("booking_requests")
        .select(`id,${Object.keys(fields).join(",")}`).eq("id", id).maybeSingle();
      if (lookupError) return error("We could not verify your request. Please try again.", 503);
      if (!data) return null;
      const record = data as unknown as Record<string, unknown>;
      return Object.entries(fields).every(([field, value]) => record[field] === value)
        ? success(id, 200)
        : error("This booking reference belongs to a different request. Return to the form and review your details.", 409);
    }
    if (keyForRequest) {
      const saved = await checkSaved(keyForRequest);
      if (saved) return saved;
    }
    if (booking.doctor || booking.appointmentType === "consultation") {
      const doctors = await publishedDoctors(supabase);
      if (!doctors) return error("Doctor availability is temporarily unavailable. Please try again.", 503);
      const candidates = booking.doctor
        ? doctors.filter((item) => (item.shortName || item.name) === booking.doctor)
        : doctors;
      if (booking.doctor && !candidates.length) return error("Please choose a listed doctor.", 400);
      const dayStart = new Date(`${booking.date}T00:00:00+08:00`);
      const dayEnd = new Date(dayStart.getTime() + 86_400_000);
      const appointments = await confirmedAppointments(supabase, dayStart.toISOString(), dayEnd.toISOString());
      if (!appointments) return error("Doctor availability is temporarily unavailable. Please try again.", 503);
      if (!candidates.some((item) => availableDoctorSlots(booking.date, item, appointments.filter((appointment) => appointment.doctor_id === item.id)).includes(booking.time))) {
        return error(booking.doctor
          ? "That doctor is already booked or unavailable at this time. Please choose another time."
          : "No doctor is available at this time. Please choose another date or time.", 409);
      }
    }
    const { data, error: insertError } = await supabase.from("booking_requests").insert({
      ...fields,
      ...(keyForRequest ? { id: keyForRequest } : {}),
      privacy_accepted_at: new Date().toISOString(),
    }).select("id").single();
    if (insertError && keyForRequest) {
      const saved = await checkSaved(keyForRequest);
      if (saved) return saved;
    }
    if (insertError || !data) return error("We could not save your request. Please try again or contact the clinic.", 503);
    return success(data.id, 201);
  } catch {
    return error("We could not save your request. Please try again or contact the clinic.", 503);
  }
}
