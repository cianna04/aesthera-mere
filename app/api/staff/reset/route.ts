import { NextResponse } from "next/server";
import { authClient, sameOrigin, serviceClient, sessionCookieOptions, strongPassword, tokenFromCookies,
  SUPERADMIN_COOKIE, SUPERADMIN_REFRESH_COOKIE, SUPERADMIN_RECOVERY_COOKIE } from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private" };
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const token = tokenFromCookies(request.headers.get("cookie"), SUPERADMIN_RECOVERY_COOKIE);
  const auth = authClient();
  const db = serviceClient();
  if (!token || !auth || !db) return NextResponse.json({ error: "Reset link expired." }, { status: 401, headers });
  const { data: { user }, error: verifyError } = await auth.auth.getUser(token);
  if (verifyError || !user?.email_confirmed_at || user.app_metadata?.staff_active !== true ||
    (user.app_metadata?.staff_role !== "admin" && user.app_metadata?.staff_role !== "marketing")) {
    return NextResponse.json({ error: "Reset link expired." }, { status: 401, headers });
  }
  let password: unknown;
  try { const raw = await request.text(); password = raw.length <= 300 ? (JSON.parse(raw) as { password?: unknown }).password : null; }
  catch { password = null; }
  if (!strongPassword(password)) return NextResponse.json({ error: "Use 16+ characters, upper and lower case, a number, and a symbol." }, { status: 400, headers });
  const { error: signOutError } = await db.auth.admin.signOut(token, "global");
  if (signOutError) return NextResponse.json({ error: "Could not secure the password reset." }, { status: 503, headers });
  const { error } = await db.auth.admin.updateUserById(user.id, { password,
    app_metadata: { ...user.app_metadata, staff_password_upgraded: true, staff_valid_after: Math.floor(Date.now() / 1000) + 1 } });
  if (error) return NextResponse.json({ error: "Password could not be reset." }, { status: 503, headers });
  const response = NextResponse.json({ changed: true, role: user.app_metadata.staff_role }, { headers });
  for (const name of [SUPERADMIN_RECOVERY_COOKIE, SUPERADMIN_COOKIE, SUPERADMIN_REFRESH_COOKIE]) {
    response.cookies.set(name, "", { ...sessionCookieOptions(0), maxAge: 0 });
  }
  return response;
}
