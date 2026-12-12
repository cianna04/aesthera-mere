import "server-only";

import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { AdminRole } from "@/lib/admin-role-access";
import { authClient, serviceClient, SUPERADMIN_COOKIE, tokenFromCookies } from "@/lib/superadmin-auth";
import { isConfiguredSuperAdmin, productionPasswordAllowed } from "@/lib/superadmin-role";

const staffRoles = new Set(["admin", "marketing"]);

export function staffRole(user: User | null, token: string): AdminRole | null {
  if (!user?.email || !user.email_confirmed_at) return null;
  if (isConfiguredSuperAdmin(user, token)) return productionPasswordAllowed(user) ? "superadmin" : null;
  const role = user.app_metadata?.staff_role;
  if (!staffRoles.has(role) || user.app_metadata?.staff_active !== true) return null;
  if (process.env.NODE_ENV === "production" &&
    (user.app_metadata?.staff_password_upgraded !== true || user.email.toLowerCase().endsWith("@example.com"))) return null;
  const validAfter = user.app_metadata?.staff_valid_after;
  if (typeof validAfter === "number") {
    try {
      const issued = (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { iat?: unknown }).iat;
      if (typeof issued !== "number" || issued < validAfter) return null;
    } catch { return null; }
  }
  return role as AdminRole;
}

export async function staffFromToken(token: string | null) {
  const auth = authClient();
  if (!token || !auth) return null;
  const { data: { user }, error } = await auth.auth.getUser(token);
  if (error || !user) return null;
  const role = staffRole(user, token);
  return role ? { user, role } : null;
}

export function staffToken(request: Request) {
  return tokenFromCookies(request.headers.get("cookie"), SUPERADMIN_COOKIE);
}

export async function staffFromRequest(request: Request) {
  return staffFromToken(staffToken(request));
}

export async function authorizeStaff(request: Request, roles: readonly AdminRole[]) {
  const staff = await staffFromRequest(request);
  return staff && roles.includes(staff.role) ? staff : null;
}

export async function requireStaffRole(role: AdminRole) {
  await connection();
  const cookieStore = await cookies();
  const staff = await staffFromToken(cookieStore.get(SUPERADMIN_COOKIE)?.value ?? null);
  if (!staff || staff.role !== role) redirect(`${role === "superadmin" ? "/superadmin" : `/${role}`}/login`);
  return staff.user;
}

export async function accountForRole(role: "admin" | "marketing") {
  const db = serviceClient();
  if (!db) return null;
  let found: User | null = null;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
    if (error) return null;
    for (const user of data.users) {
      if (user.app_metadata?.staff_role !== role || user.app_metadata?.staff_active !== true) continue;
      if (found) return null;
      found = user;
    }
    if (data.users.length < 100) break;
  }
  return found;
}
