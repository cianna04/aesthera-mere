import { createClient } from "@supabase/supabase-js";
import { parseBookingRequest } from "@/lib/booking-request";
import { preferredSlotsForDoctor, type BookingDoctor } from "@/lib/booking-availability";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const submissionId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const success = (id: string, status: 200 | 201) => Response.json({ id }, { status, headers });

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
    if (booking.doctor) {
      const { data: profiles, error: doctorError } = await supabase.from("doctor_profiles")
        .select("id,name,short_name,weekly_schedule,schedule_verified,leave_start_date,leave_end_date")
        .eq("is_published", true);
      if (doctorError) return error("Doctor availability is temporarily unavailable. Please try again.", 503);
      const profile = profiles?.find((item) => (item.short_name || item.name) === booking.doctor);
      if (!profile) return error("Please choose a listed doctor.", 400);
      const doctor: BookingDoctor = {
        id: profile.id, name: profile.name, shortName: profile.short_name,
        weeklySchedule: profile.weekly_schedule, scheduleVerified: profile.schedule_verified, leaveStartDate: profile.leave_start_date,
        leaveEndDate: profile.leave_end_date,
      };
      if (!preferredSlotsForDoctor(booking.date, doctor).some((slot) => slot === booking.time)) {
        return error("That doctor has no preferred time on this date. Please choose another time.", 409);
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
