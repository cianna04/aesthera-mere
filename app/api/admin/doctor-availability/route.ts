import { authorizeStaff } from "@/lib/staff-auth";
import { serviceClient } from "@/lib/superadmin-auth";
import { asDoctorProfile, doctorColumns, type DoctorRow } from "@/lib/doctors";
import { parseDoctorAvailabilityInput } from "@/lib/doctor-availability-input";
import { recordServerAudit } from "@/lib/server-audit";
import { missingLeavePeriodsColumn } from "@/lib/doctor-leave";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });

export async function PATCH(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail("Request not allowed.", 403);
  const staff = await authorizeStaff(request, ["admin", "superadmin"]);
  if (!staff) return fail("Unauthorized.", 401);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 5000) return fail("Availability details are too large.", 413);
  const db = serviceClient();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const body = await request.text();
    if (body.length > 5000) return fail("Availability details are too large.", 413);
    const input = parseDoctorAvailabilityInput(JSON.parse(body));
    if (!input) return fail("Check the working hours and leave dates.", 400);
    const { data, error } = await db.from("doctor_profiles").update({
      weekly_schedule: input.weeklySchedule,
      schedule_verified: input.scheduleVerified,
      leave_periods: input.leavePeriods,
      leave_start_date: null,
      leave_end_date: null,
      updated_at: new Date().toISOString(),
    }).eq("id", input.id).eq("is_published", true).eq("updated_at", input.expectedUpdatedAt)
      .select(doctorColumns).maybeSingle();
    if (missingLeavePeriodsColumn(error)) return fail("The multiple-leave database migration has not been applied yet.", 503);
    if (error) return fail("Unable to save doctor availability.", 503);
    if (!data) return fail("This doctor changed or is unavailable. Refresh the page and try again.", 409);
    await recordServerAudit(request, db, "doctor.availability_updated", "doctor", input.id).catch(() => false);
    return Response.json({ doctor: asDoctorProfile(data as DoctorRow) }, { headers });
  } catch { return fail("Invalid availability details.", 400); }
}
