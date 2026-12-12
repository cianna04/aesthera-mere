import { NextResponse } from "next/server";
import {
  SUPERADMIN_COOKIE, SUPERADMIN_REFRESH_COOKIE, SUPERADMIN_RECOVERY_COOKIE, authClient, configuredSuperAdmin,
  sameOrigin, serviceClient, sessionCookieOptions, strongPassword, tokenFromCookies,
  verifiedRecoveryAccount,
} from "@/lib/superadmin-auth";
import { rateLimited, recordFailure } from "@/lib/superadmin-rate-limit";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const generic = () => NextResponse.json({ sent: true }, { headers });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  if (rateLimited(request, "reset")) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 300) return generic();
  let email: unknown;
  try {
    const body = await request.text();
    email = body.length <= 300 ? (JSON.parse(body) as { email?: unknown }).email : null;
  } catch { email = null; }
  recordFailure(request, "reset");
  const account = await configuredSuperAdmin();
  if (typeof email !== "string" || !account?.email || email.trim().toLowerCase() !== account.email.toLowerCase()) return generic();
  const auth = authClient();
  if (!auth) return generic();
  await auth.auth.resetPasswordForEmail(account.email, {
    redirectTo: `${new URL(request.url).origin}/superadmin/reset/confirm`,
  });
  return generic();
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const token = tokenFromCookies(request.headers.get("cookie"), SUPERADMIN_RECOVERY_COOKIE);
  const user = await verifiedRecoveryAccount(token);
  if (!user) return NextResponse.json({ error: "Reset link expired. Request another link." }, { status: 401, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 300) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  let password: unknown;
  try {
    const body = await request.text();
    password = body.length <= 300 ? (JSON.parse(body) as { password?: unknown }).password : null;
  } catch { password = null; }
  if (!strongPassword(password)) return NextResponse.json({ error: "Use 16+ characters, upper and lower case, a number, and a symbol." }, { status: 400, headers });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Authentication is unavailable." }, { status: 503, headers });
  const { error: signOutError } = await db.auth.admin.signOut(token!, "global");
  if (signOutError) return NextResponse.json({ error: "Could not secure the password reset." }, { status: 503, headers });
  const { error } = await db.auth.admin.updateUserById(user.id, {
    password, app_metadata: { ...user.app_metadata, superadmin_password_upgraded: true,
      superadmin_valid_after: Math.floor(Date.now() / 1000) + 1 },
  });
  if (error) return NextResponse.json({ error: "Password could not be reset." }, { status: 503, headers });
  const response = NextResponse.json({ changed: true }, { headers });
  response.cookies.set(SUPERADMIN_RECOVERY_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  response.cookies.set(SUPERADMIN_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  response.cookies.set(SUPERADMIN_REFRESH_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  return response;
}
