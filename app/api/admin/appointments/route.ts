import { authorizeBookingAdmin } from "@/lib/admin-booking-auth";
import { recordServerAudit } from "@/lib/server-audit";
import { parseCalendarRange } from "@/lib/admin-calendar-requests";
import { APPOINTMENT_COLUMNS, appointmentActionWindow, canTransitionAppointment, parseAppointmentTransition, parseManilaSchedule, requiresAppointmentDoctor } from "@/lib/admin-scheduling";
import { doctorScheduleError, type SchedulingDoctor } from "@/lib/admin-doctor-availability";
import { missingLeavePeriodsColumn } from "@/lib/doctor-leave";
import { getPublicBookingTreatments } from "@/lib/public-content";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const allowedConflictMessages = new Set([
  "Booking request changed", "Appointment changed", "Doctor is unavailable", "Doctor is on recorded leave",
  "Doctor is not scheduled that day", "Outside verified doctor hours",
]);
const doctorLedNames = async () => (await getPublicBookingTreatments()).filter((item) => item.doctorLed).map((item) => item.name);

function databaseError(error: { code?: string; message?: string }) {
  if (error.code === "23P01") return fail("That doctor already has an appointment at this time.", 409);
  if (error.code === "23505" || error.code === "P0001") return fail(
    allowedConflictMessages.has(error.message ?? "") ? error.message! : "The appointment changed or conflicts with another booking.", 409);
  if (error.code === "P0002") return fail("Booking request or appointment not found.", 404);
  if (error.code === "22023" || error.code === "23514" || error.code === "23503") return fail("Invalid appointment details.", 400);
  return fail("Scheduling is temporarily unavailable. Please try again.", 503);
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

async function appointmentResponse(
  db: NonNullable<Awaited<ReturnType<typeof authorizeBookingAdmin>>>,
  saved: { id: string },
) {
  const appointment = await Promise.resolve(db.from("appointments")
    .select(APPOINTMENT_COLUMNS).eq("id", saved.id).single())
    .then((result) => result.data).catch(() => null);
  return Response.json({ appointment: appointment ?? saved }, { headers });
}

async function readBody(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  if (Number(request.headers.get("content-length") || 0) > 2000) return null;
  try {
    const raw = await request.text();
    return raw.length <= 2000 ? JSON.parse(raw) as unknown : null;
  } catch { return null; }
}

export async function GET(request: Request) {
  try {
    const db = await authorizeBookingAdmin(request);
    if (!db) return fail("Unauthorized.", 401);
    const url = new URL(request.url);
    const hasRange = url.searchParams.has("from") || url.searchParams.has("to");
    const range = hasRange ? parseCalendarRange(url.searchParams.get("from"), url.searchParams.get("to")) : null;
    if (hasRange && !range) return fail("Invalid calendar date range.", 400);
    let query = db.from("appointments").select(APPOINTMENT_COLUMNS);
    if (range) {
      const end = new Date(`${range.to}T00:00:00+08:00`);
      end.setUTCDate(end.getUTCDate() + 1);
      query = query.gte("starts_at", `${range.from}T00:00:00+08:00`).lt("starts_at", end.toISOString());
    }
    const { data, error } = await query.order("starts_at", { ascending: range ? true : false }).limit(1001);
    if (error) return fail(error.code === "PGRST205"
      ? "The appointments table is not installed in this database yet."
      : "Unable to load appointments.", 503);
    const { data: doctors, error: doctorError } = await db.from("doctor_profiles")
      .select("id,name,short_name,schedule_verified").eq("is_published", true).order("sort_order");
    if (doctorError) return fail("Unable to load appointments.", 503);
    await recordServerAudit(request, db, "appointment.list_viewed", "appointment", "collection");
    return Response.json({ appointments: (data ?? []).slice(0, 1000), doctors: doctors ?? [],
      doctorLedTreatments: hasRange ? [] : await doctorLedNames(), truncated: (data?.length ?? 0) > 1000 }, { headers });
  } catch { return fail("Unable to load appointments.", 503); }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request not allowed.", 403);
  try {
    const db = await authorizeBookingAdmin(request);
    if (!db) return fail("Unauthorized.", 401);
    const parsed = parseManilaSchedule(await readBody(request));
    if (!parsed) return fail("Choose a day other than Wednesday and a start time between 11:00 AM and 7:30 PM.", 400);
    if (Date.parse(parsed.startsAt) <= Date.now()) return fail("Choose a future appointment time.", 400);
    if (!parsed.doctorId) {
      const { data: booking, error: bookingError } = await db.from("booking_requests")
        .select("appointment_type,preferred_doctor,treatment").eq("id", parsed.requestId).maybeSingle();
      if (bookingError) return fail("Unable to check the booking request.", 503);
      if (!booking) return fail("Booking request not found.", 404);
      if (requiresAppointmentDoctor(booking, booking.appointment_type === "treatment" && booking.treatment && !booking.preferred_doctor
        ? await doctorLedNames() : [])) return fail("Select a doctor for this appointment.", 400);
    }
    if (parsed.doctorId) {
      let { data: doctor, error: doctorError } = await db.from("doctor_profiles")
        .select("leave_start_date,leave_end_date,leave_periods,schedule_verified,weekly_schedule")
        .eq("id", parsed.doctorId).eq("is_published", true).maybeSingle();
      if (missingLeavePeriodsColumn(doctorError)) {
        ({ data: doctor, error: doctorError } = await db.from("doctor_profiles")
          .select("leave_start_date,leave_end_date,schedule_verified,weekly_schedule")
          .eq("id", parsed.doctorId).eq("is_published", true).maybeSingle());
      }
      if (doctorError) return fail("Unable to check doctor availability.", 503);
      if (!doctor) return fail("Doctor is unavailable", 409);
      const unavailable = doctorScheduleError(doctor as SchedulingDoctor, parsed.startsAt, parsed.endsAt);
      if (unavailable) return fail(unavailable, 409);
    }
    const { data, error } = await db.rpc("admin_schedule_appointment", {
      p_request_id: parsed.requestId, p_doctor_id: parsed.doctorId,
      p_starts_at: parsed.startsAt, p_ends_at: parsed.endsAt,
      p_expected_request_status: parsed.expectedStatus, p_expected_updated_at: parsed.expectedUpdatedAt,
    });
    if (error) return databaseError(error);
    const saved = Array.isArray(data) ? data[0] : data;
    if (!saved?.id) return fail("Appointment saved; refresh to view its latest details.", 503);
    await recordServerAudit(request, db, "appointment.scheduled", "appointment", saved.id).catch(() => false);
    return appointmentResponse(db, saved);
  } catch { return fail("Scheduling is temporarily unavailable. Please try again.", 503); }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return fail("Request not allowed.", 403);
  try {
    const db = await authorizeBookingAdmin(request);
    if (!db) return fail("Unauthorized.", 401);
    const parsed = parseAppointmentTransition(await readBody(request));
    if (!parsed) return fail("Invalid appointment status change.", 400);
    const { data: current, error: currentError } = await db.from("appointments")
      .select("starts_at,ends_at").eq("id", parsed.id).maybeSingle();
    if (currentError) return databaseError(currentError);
    if (!current) return fail("Appointment not found.", 404);
    const window = appointmentActionWindow(current.starts_at, current.ends_at);
    if (!canTransitionAppointment(parsed.status, window))
      return fail(parsed.status === "cancelled"
        ? "This appointment can only be cancelled before it starts."
        : "This appointment can only be completed or marked no-show after its scheduled time starts.", 409);
    const { data, error } = await db.rpc("admin_transition_appointment", {
      p_appointment_id: parsed.id, p_expected_updated_at: parsed.expectedUpdatedAt, p_status: parsed.status,
    });
    if (error) return databaseError(error);
    const saved = Array.isArray(data) ? data[0] : data;
    if (!saved?.id) return fail("Appointment saved; refresh to view its latest details.", 503);
    await recordServerAudit(request, db, `appointment.${parsed.status}`, "appointment", saved.id).catch(() => false);
    return appointmentResponse(db, saved);
  } catch { return fail("Scheduling is temporarily unavailable. Please try again.", 503); }
}
