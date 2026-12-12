import { authorizeStaff } from "@/lib/staff-auth";
import { serviceClient } from "@/lib/superadmin-auth";
import { recordServerAudit } from "@/lib/server-audit";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  if (!(await authorizeStaff(request, ["superadmin"])))
    return Response.json({ error: "Super Admin access required." }, { status: 403, headers });
  const db = serviceClient();
  if (!db) return Response.json({ error: "Audit storage is unavailable." }, { status: 503, headers });
  const { data, error } = await db.from("admin_audit_events")
    .select("id,occurred_at,actor_user_id,actor_role,action,entity_kind,entity_id")
    .order("occurred_at", { ascending: false }).limit(500);
  if (error) return Response.json({ error: "Audit history could not be loaded." }, { status: 503, headers });
  return Response.json({ events: data ?? [] }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Request not allowed." }, { status: 403, headers });
  if (!(await authorizeStaff(request, ["superadmin", "admin"])))
    return Response.json({ error: "Clinic staff access required." }, { status: 403, headers });
  const db = serviceClient();
  if (!db) return Response.json({ error: "Audit storage is unavailable." }, { status: 503, headers });
  try {
    const { patientId } = await request.json() as { patientId?: unknown };
    if (typeof patientId !== "string" || !/^[a-zA-Z0-9-]{2,100}$/.test(patientId))
      return Response.json({ error: "Invalid patient ID." }, { status: 400, headers });
    const { data, error } = await db.from("patients").select("id").eq("id", patientId).maybeSingle();
    if (error || !data) return Response.json({ error: "Patient not found." }, { status: 404, headers });
    if (!(await recordServerAudit(request, db, "patient.viewed", "patient", patientId)))
      return Response.json({ error: "Audit event could not be saved." }, { status: 503, headers });
    return Response.json({ recorded: true }, { headers });
  } catch { return Response.json({ error: "Invalid request." }, { status: 400, headers }); }
}
