import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { roleCanOpenPath } from "@/lib/admin-role-access";
import { staffRole } from "@/lib/staff-auth";
import type { AdminRole } from "@/lib/admin-role-access";

const accessName = "am_superadmin_session";
const refreshName = "am_superadmin_refresh";
const refreshSeconds = 7 * 24 * 60 * 60;

function expiresSoon(token: string | undefined) {
  if (!token) return true;
  try {
    const expiry = (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { exp?: unknown }).exp;
    return typeof expiry !== "number" || expiry <= Math.floor(Date.now() / 1000) + 60;
  } catch { return true; }
}

async function refreshStaff(request: NextRequest, expectedRole: AdminRole | null) {
  const refreshToken = request.cookies.get(refreshName)?.value;
  if (!refreshToken) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) return null;
  const { data: verified, error: userError } = await auth.auth.getUser(data.session.access_token);
  const actualRole = userError ? null : staffRole(verified.user, data.session.access_token);
  if (!actualRole || (expectedRole && actualRole !== expectedRole)) return null;
  request.cookies.set(accessName, data.session.access_token);
  request.cookies.set(refreshName, data.session.refresh_token);
  const response = NextResponse.next({ request });
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const, path: "/" };
  response.cookies.set(accessName, data.session.access_token,
    { ...options, maxAge: Math.min(data.session.expires_in, 45 * 60) });
  response.cookies.set(refreshName, data.session.refresh_token,
    { ...options, maxAge: refreshSeconds });
  return response;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const role: AdminRole | null = path === "/superadmin" || path.startsWith("/superadmin/") ? "superadmin"
    : path === "/admin" || path.startsWith("/admin/") ? "admin"
      : path === "/marketing" || path.startsWith("/marketing/") ? "marketing" : null;
  if (role && (path === `/${role}/login` || (role === "superadmin" && path.startsWith("/superadmin/reset")))) return NextResponse.next();
  const api = path.startsWith("/api/");
  const access = request.cookies.get(accessName)?.value;
  if (expiresSoon(access)) {
    const refreshed = await refreshStaff(request, role);
    if (refreshed) return refreshed;
    if (role) return NextResponse.redirect(new URL(`/${role}/login`, request.url));
    return NextResponse.next();
  }
  if (role) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key || !access) return NextResponse.redirect(new URL(`/${role}/login`, request.url));
    const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error } = await auth.auth.getUser(access);
    if (error || staffRole(user, access) !== role) return NextResponse.redirect(new URL(`/${role}/login`, request.url));
    if (!roleCanOpenPath(role, path)) return new NextResponse("Not Found", { status: 404 });
  }
  if (api) return NextResponse.next();
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/superadmin/:path*", "/marketing/:path*", "/api/superadmin/:path*", "/api/admin/:path*", "/api/staff/:path*"] };
