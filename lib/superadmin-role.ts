import type { User } from "@supabase/supabase-js";

export function configuredSuperAdminId() {
  const id = process.env.SUPERADMIN_USER_ID;
  return id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? id : null;
}

/** Call only after Supabase Auth has verified the access token. */
export function isConfiguredSuperAdmin(user: User | null, token: string) {
  const id = configuredSuperAdminId();
  if (!id || !user || user.id !== id || !user.email_confirmed_at) return false;
  const validAfter = user.app_metadata.superadmin_valid_after;
  if (typeof validAfter === "number") {
    try {
      const issuedAt = (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { iat?: unknown }).iat;
      if (typeof issuedAt !== "number" || issuedAt < validAfter) return false;
    } catch { return false; }
  }
  return true;
}

export function productionPasswordAllowed(user: User) {
  return process.env.NODE_ENV !== "production" ||
    (user.app_metadata.superadmin_password_upgraded === true && !user.email?.toLowerCase().endsWith("@example.com"));
}
