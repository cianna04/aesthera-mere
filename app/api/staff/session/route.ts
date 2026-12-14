import { NextResponse } from "next/server";
import { authClient, serviceClient, sameOrigin, sessionCookieOptions,
  SUPERADMIN_COOKIE, SUPERADMIN_REFRESH_COOKIE, REFRESH_SECONDS } from "@/lib/superadmin-auth";
import { accountForRole, staffFromRequest, staffRole, staffToken } from "@/lib/staff-auth";
import { clearFailures, rateLimited, recordFailure } from "@/lib/superadmin-rate-limit";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const denied = () => NextResponse.json({ error: "Incorrect password or account unavailable." }, { status: 401, headers });

export async function GET(request: Request) {
  const staff = await staffFromRequest(request);
  return NextResponse.json({ authenticated: Boolean(staff), role: staff?.role ?? null, userId: staff?.user.id ?? null }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  if (rateLimited(request, "staff-login")) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 300) return denied();
  let role: unknown, password: unknown;
  try {
    const raw = await request.text();
    ({ role, password } = raw.length <= 300 ? JSON.parse(raw) as { role?: unknown; password?: unknown } : {});
  } catch { return denied(); }
  if ((role !== "admin" && role !== "marketing") || typeof password !== "string" || !password || password.length > 200) return denied();
  const account = await accountForRole(role);
  const auth = authClient();
  if (!account?.email || !account.email_confirmed_at || !auth) return denied();
  const { data, error } = await auth.auth.signInWithPassword({ email: account.email, password });
  if (error || !data.session || data.user?.id !== account.id || staffRole(data.user, data.session.access_token) !== role) {
    recordFailure(request, "staff-login");
    return denied();
  }
  clearFailures(request, "staff-login");
  const response = NextResponse.json({ authenticated: true, role }, { headers });
  response.cookies.set(SUPERADMIN_COOKIE, data.session.access_token,
    sessionCookieOptions(Math.min(data.session.expires_in, 45 * 60)));
  response.cookies.set(SUPERADMIN_REFRESH_COOKIE, data.session.refresh_token, sessionCookieOptions(REFRESH_SECONDS));
  return response;
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const staff = await staffFromRequest(request);
  if (staff) {
    const db = serviceClient();
    const token = staffToken(request);
    if (!db || !token) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
    const { error } = await db.auth.admin.signOut(token, "global");
    if (error) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
    const field = staff.role === "superadmin" ? "superadmin_valid_after" : "staff_valid_after";
    const { error: updateError } = await db.auth.admin.updateUserById(staff.user.id, {
      app_metadata: { ...staff.user.app_metadata, [field]: Math.floor(Date.now() / 1000) + 1 },
    });
    if (updateError) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
  }
  const response = NextResponse.json({ authenticated: false }, { headers });
  response.cookies.set(SUPERADMIN_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  response.cookies.set(SUPERADMIN_REFRESH_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  return response;
}
