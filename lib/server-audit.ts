import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { staffFromRequest } from "@/lib/staff-auth";

/** Record only identifiers and actions, never patient details or form contents. */
export async function recordServerAudit(
  request: Request, db: SupabaseClient, action: string, entityKind: string, entityId: string,
) {
  const staff = await staffFromRequest(request);
  if (!staff) return false;
  const { error } = await db.from("admin_audit_events").insert({
    actor_user_id: staff.user.id, actor_role: staff.role,
    action, entity_kind: entityKind, entity_id: entityId,
  });
  if (error) console.error("Admin audit insert failed", error.code);
  return !error;
}
