import { NextResponse } from "next/server";
import {
  SUPERADMIN_COOKIE, SUPERADMIN_REFRESH_COOKIE, REFRESH_SECONDS, authClient, configuredSuperAdmin, sameOrigin, sessionCookieOptions,
  serviceClient, superAdminFromRequest,
} from "@/lib/superadmin-auth";
import { clearFailures, rateLimited, recordFailure } from "@/lib/superadmin-rate-limit";
import { productionPasswordAllowed } from "@/lib/superadmin-role";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const denied = () => NextResponse.json({ error: "Incorrect password or account unavailable." }, { status: 401, headers });

export async function GET(request: Request) {
  const user = await superAdminFromRequest(request);
  return NextResponse.json({ authenticated: Boolean(user), email: user?.email ?? null }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  if (rateLimited(request, "login")) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 256) return denied();
  let password: unknown;
  try {
    const body = await request.text();
    password = body.length <= 256 ? (JSON.parse(body) as { password?: unknown }).password : null;
  } catch { password = null; }
  if (typeof password !== "string" || !password || password.length > 200) return denied();
  const account = await configuredSuperAdmin();
  const auth = authClient();
  if (!account?.email || !auth) return denied();
  const { data, error } = await auth.auth.signInWithPassword({ email: account.email, password });
  if (error || !data.session || data.user?.id !== account.id || !data.user.email_confirmed_at) {
    recordFailure(request, "login");
    return denied();
  }
  if (!productionPasswordAllowed(data.user)) {
    return NextResponse.json({ error: "A verified real email and stronger password are required for deployment." }, { status: 403, headers });
  }
  clearFailures(request, "login");
  const response = NextResponse.json({ authenticated: true }, { headers });
  response.cookies.set(SUPERADMIN_COOKIE, data.session.access_token,
    sessionCookieOptions(Math.min(data.session.expires_in, 45 * 60)));
  response.cookies.set(SUPERADMIN_REFRESH_COOKIE, data.session.refresh_token,
    sessionCookieOptions(REFRESH_SECONDS));
  return response;
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const user = await superAdminFromRequest(request);
  if (user) {
    const db = serviceClient();
    if (!db) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
    const token = request.headers.get("cookie")?.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(`${SUPERADMIN_COOKIE}=`))?.slice(SUPERADMIN_COOKIE.length + 1);
    if (!token) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
    const { error: signOutError } = await db.auth.admin.signOut(token, "global");
    if (signOutError) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
    const { error } = await db.auth.admin.updateUserById(user.id, {
      app_metadata: { ...user.app_metadata, superadmin_valid_after: Math.floor(Date.now() / 1000) + 1 },
    });
    if (error) return NextResponse.json({ error: "Sign out is unavailable." }, { status: 503, headers });
  }
  const response = NextResponse.json({ authenticated: false }, { headers });
  response.cookies.set(SUPERADMIN_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  response.cookies.set(SUPERADMIN_REFRESH_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  return response;
}
