import { authorizeStaff } from "@/lib/staff-auth";
import { serviceClient } from "@/lib/superadmin-auth";
import { recordServerAudit } from "@/lib/server-audit";
import { buildReportRows, manilaDate, overviewStats, type AppointmentForReport, type BookingForReport } from "@/lib/admin-report-data";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
export async function GET(request: Request) {
  const overview = new URL(request.url).searchParams.get("scope") === "overview";
  const staff = await authorizeStaff(request, overview ? ["superadmin", "admin"] : ["superadmin"]);
  if (!staff) return Response.json({ error: "Access denied." }, { status: 403, headers });
  const db = serviceClient();
  if (!db) return Response.json({ error: "Reports are unavailable." }, { status: 503, headers });
  async function readRequests() {
    const rows: BookingForReport[] = [];
    for (let offset = 0; offset <= 10000; offset += 1000) {
      const { data, error } = await db!.from("booking_requests")
        .select("id,first_name,last_name,email,preferred_date,preferred_time,treatment,appointment_type,preferred_doctor,status")
        .order("created_at", { ascending: false }).range(offset, offset + 999);
      if (error) throw error;
      rows.push(...data as BookingForReport[]);
      if (!data || data.length < 1000) break;
    }
    return rows;
  }
  async function readAppointments() {
    const rows: AppointmentForReport[] = [];
    for (let offset = 0; offset <= 10000; offset += 1000) {
      const { data, error } = await db!.from("appointments")
        .select("id,booking_request_id,starts_at,status,doctor_profiles(name)")
        .order("created_at", { ascending: false }).range(offset, offset + 999);
      if (error) throw error;
      rows.push(...data as unknown as AppointmentForReport[]);
      if (!data || data.length < 1000) break;
    }
    return rows;
  }
  let requestRows: BookingForReport[];
  let appointmentRows: AppointmentForReport[];
  const patients = await db.from("patients").select("id", { count: "exact", head: true });
  try { [requestRows, appointmentRows] = await Promise.all([readRequests(), readAppointments()]); }
  catch { return Response.json({ error: "Reports could not load clinic records." }, { status: 503, headers }); }
  if (patients.error)
    return Response.json({ error: "Reports could not load clinic records." }, { status: 503, headers });
  const truncated = requestRows.length > 10000 || appointmentRows.length > 10000;
  const rows = buildReportRows(requestRows.slice(0, 10000), appointmentRows.slice(0, 10000));
  const today = manilaDate(new Date().toISOString());
  const summary = overviewStats(rows, patients.count ?? 0, today, requestRows);
  if (!overview) await recordServerAudit(request, db, "report.viewed", "report", "booking_activity");
  return Response.json({ rows, summary, today, truncated }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Request not allowed." }, { status: 403, headers });
  if (!(await authorizeStaff(request, ["superadmin"]))) return Response.json({ error: "Access denied." }, { status: 403, headers });
  const db = serviceClient();
  if (!db) return Response.json({ error: "Audit storage is unavailable." }, { status: 503, headers });
  try {
    const { format } = await request.json() as { format?: unknown };
    if (format !== "pdf" && format !== "csv") return Response.json({ error: "Invalid export format." }, { status: 400, headers });
    if (!(await recordServerAudit(request, db, "report.exported", "report", format)))
      return Response.json({ error: "Export activity could not be recorded." }, { status: 503, headers });
    return Response.json({ recorded: true }, { headers });
  } catch { return Response.json({ error: "Invalid export request." }, { status: 400, headers }); }
}
