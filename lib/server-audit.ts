import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { staffFromRequest } from "@/lib/staff-auth";

/** Record only identifiers and actions, never patient details or form contents. */
export async function recordServerAudit(
  request: Request, db: SupabaseClient, action: string, entityKind: string, entityId: string,
) {
  let staff: Awaited<ReturnType<typeof staffFromRequest>>;
  try { staff = await staffFromRequest(request); }
  catch {
    console.error("Admin audit insert skipped: staff lookup failed");
    return false;
  }
  if (!staff) {
    console.error("Admin audit insert skipped: staff identity unavailable");
    return false;
  }
  try {
    const { error } = await db.from("admin_audit_events").insert({
      actor_user_id: staff.user.id, actor_role: staff.role,
      action, entity_kind: entityKind, entity_id: entityId,
    });
    if (error) console.error("Admin audit insert failed", error.code);
    return !error;
  } catch {
    console.error("Admin audit insert failed: storage unavailable");
    return false;
  }
}
