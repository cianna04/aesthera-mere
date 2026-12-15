import { authorizeStaff } from "@/lib/staff-auth";
import { serviceClient } from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  if (!(await authorizeStaff(request, ["superadmin"])))
    return Response.json({ error: "Super Admin access required." }, { status: 403, headers });
  const db = serviceClient();
  if (!db) return Response.json({ error: "Audit storage is unavailable." }, { status: 503, headers });
  const { data, error } = await db.from("admin_audit_events")
    .select("id,occurred_at,actor_user_id,actor_role,action,entity_kind,entity_id")
    .not("action", "ilike", "%viewed%")
    .order("occurred_at", { ascending: false }).limit(500);
  if (error) return Response.json({ error: "Audit history could not be loaded." }, { status: 503, headers });
  const events = data ?? [];
  const names = new Map<string, string>();
  const actorIds = [...new Set(events.map((event) => event.actor_user_id))];
  for (let offset = 0; offset < actorIds.length; offset += 10) {
    const results = await Promise.all(actorIds.slice(offset, offset + 10).map(async (id) => {
      try {
        const { data: account, error: lookupError } = await db.auth.admin.getUserById(id);
        if (lookupError) return [id, ""] as const;
        const name = account.user?.user_metadata?.full_name;
        return [id, typeof name === "string" ? name.trim() : ""] as const;
      } catch { return [id, ""] as const; }
    }));
    for (const [id, name] of results) names.set(id, name);
  }
  return Response.json({ events: events.map((event) => ({ ...event, actor_name: names.get(event.actor_user_id) || null })) }, { headers });
}
