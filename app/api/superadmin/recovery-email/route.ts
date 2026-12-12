import { NextResponse } from "next/server";
import { authClient, sameOrigin, serviceClient, superAdminFromRequest } from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const user = await superAdminFromRequest(request);
  if (!user?.email) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 500) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  let email: unknown;
  let password: unknown;
  try {
    const body = await request.text();
    if (body.length > 500) throw new Error("Too large");
    ({ email, password } = JSON.parse(body) as { email?: unknown; password?: unknown });
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
    typeof password !== "string" || !password || password.length > 200 || email.toLowerCase() === user.email.toLowerCase()) {
    return NextResponse.json({ error: "Enter a different valid recovery email and your current password." }, { status: 400, headers });
  }
  const auth = authClient();
  if (!auth) return NextResponse.json({ error: "Authentication is unavailable." }, { status: 503, headers });
  const { data, error: loginError } = await auth.auth.signInWithPassword({ email: user.email, password });
  if (loginError || !data.session || data.user?.id !== user.id) return NextResponse.json({ error: "Current password is incorrect." }, { status: 401, headers });
  if (process.env.NODE_ENV === "development" && user.email.toLowerCase().endsWith("@example.com")) {
    const db = serviceClient();
    if (!db) return NextResponse.json({ error: "Authentication is unavailable." }, { status: 503, headers });
    const target = email.trim().toLowerCase();
    const localTest = target.endsWith("@example.com");
    const { error: updateError } = await db.auth.admin.updateUserById(user.id, { email: target, email_confirm: localTest });
    if (updateError) return NextResponse.json({ error: "Recovery email could not be changed." }, { status: 503, headers });
    if (!localTest) {
      const { error: inviteError } = await db.auth.admin.inviteUserByEmail(target,
        { redirectTo: `${new URL(request.url).origin}/superadmin/login` });
      if (inviteError) return NextResponse.json({ error: "Email changed, but verification could not be sent. Retry from Supabase Auth." }, { status: 503, headers });
    }
    return NextResponse.json({ verificationSent: !localTest, changed: localTest }, { headers });
  }
  const { error } = await auth.auth.updateUser({ email: email.trim().toLowerCase() }, { emailRedirectTo: `${new URL(request.url).origin}/superadmin/login` });
  if (error) return NextResponse.json({ error: "Could not send the email verification link." }, { status: 503, headers });
  return NextResponse.json({ verificationSent: true }, { headers });
}
