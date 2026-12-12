import { NextResponse } from "next/server";
import {
  SUPERADMIN_COOKIE, SUPERADMIN_REFRESH_COOKIE, authClient, sameOrigin, serviceClient, sessionCookieOptions,
  strongPassword, superAdminFromRequest,
} from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const user = await superAdminFromRequest(request);
  if (!user?.email) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 512) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  let currentPassword: unknown;
  let newPassword: unknown;
  try {
    const body = await request.text();
    if (body.length > 512) throw new Error("Too large");
    ({ currentPassword, newPassword } = JSON.parse(body) as { currentPassword?: unknown; newPassword?: unknown });
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (typeof currentPassword !== "string" || !strongPassword(newPassword) || currentPassword === newPassword) {
    return NextResponse.json({ error: "Use a new password with 16+ characters, upper and lower case, a number, and a symbol." }, { status: 400, headers });
  }
  const auth = authClient();
  const db = serviceClient();
  if (!auth || !db) return NextResponse.json({ error: "Authentication is unavailable." }, { status: 503, headers });
  const { data: signedIn, error: signInError } = await auth.auth.signInWithPassword({ email: user.email, password: currentPassword });
  if (signInError || signedIn.user?.id !== user.id) return NextResponse.json({ error: "Current password is incorrect." }, { status: 401, headers });
  const token = request.headers.get("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${SUPERADMIN_COOKIE}=`))?.slice(SUPERADMIN_COOKIE.length + 1);
  if (!token) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  const { error: signOutError } = await db.auth.admin.signOut(token, "global");
  if (signOutError) return NextResponse.json({ error: "Could not secure the password change." }, { status: 503, headers });
  const { error } = await db.auth.admin.updateUserById(user.id, {
    password: newPassword,
    app_metadata: { ...user.app_metadata, superadmin_password_upgraded: true,
      superadmin_valid_after: Math.floor(Date.now() / 1000) + 1 },
  });
  if (error) return NextResponse.json({ error: "Password could not be changed." }, { status: 503, headers });
  const response = NextResponse.json({ changed: true }, { headers });
  response.cookies.set(SUPERADMIN_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  response.cookies.set(SUPERADMIN_REFRESH_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  return response;
}
