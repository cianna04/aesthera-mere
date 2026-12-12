import "server-only";

import { createClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { configuredSuperAdminId, isConfiguredSuperAdmin, productionPasswordAllowed } from "@/lib/superadmin-role";

export const SUPERADMIN_COOKIE = "am_superadmin_session";
export const SUPERADMIN_REFRESH_COOKIE = "am_superadmin_refresh";
export const SUPERADMIN_RECOVERY_COOKIE = "am_superadmin_recovery";
export const SESSION_SECONDS = 60 * 45;
export const REFRESH_SECONDS = 60 * 60 * 24 * 7;

export function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export async function configuredSuperAdmin() {
  const db = serviceClient();
  const id = configuredSuperAdminId();
  if (!db || !id) return null;
  const { data: { user }, error } = await db.auth.admin.getUserById(id);
  return !error && user?.email && user.email_confirmed_at ? user : null;
}

export function tokenFromCookies(header: string | null, name = SUPERADMIN_COOKIE) {
  return header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;
}

export async function verifiedRecoveryAccount(token: string | null): Promise<User | null> {
  const auth = authClient();
  if (!auth || !token) return null;
  const { data: { user }, error } = await auth.auth.getUser(token);
  return !error && isConfiguredSuperAdmin(user, token) ? user : null;
}

export async function verifiedSuperAdmin(token: string | null): Promise<User | null> {
  const user = await verifiedRecoveryAccount(token);
  if (user && !productionPasswordAllowed(user)) return null;
  return user;
}

export async function superAdminFromRequest(request: Request) {
  return verifiedSuperAdmin(tokenFromCookies(request.headers.get("cookie")));
}

export async function requireSuperAdmin() {
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get(SUPERADMIN_COOKIE)?.value ?? null;
  const user = await verifiedSuperAdmin(token);
  if (!user) redirect("/superadmin/login");
  return user;
}

export function sameOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}

export function sessionCookieOptions(maxAge = SESSION_SECONDS) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge };
}

export function strongPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 16 && value.length <= 128 &&
    /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^\w\s]/.test(value) && !/\s/.test(value);
}
