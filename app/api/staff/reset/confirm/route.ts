import { NextResponse } from "next/server";
import { authClient, sameOrigin, sessionCookieOptions, SUPERADMIN_RECOVERY_COOKIE } from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private" };
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  let input: { accessToken?: string; tokenHash?: string; type?: string };
  try { const raw = await request.text(); input = raw.length <= 1500 ? JSON.parse(raw) : {}; }
  catch { return NextResponse.json({ error: "Invalid link." }, { status: 400, headers }); }
  const auth = authClient();
  if (!auth) return NextResponse.json({ error: "Authentication is unavailable." }, { status: 503, headers });
  let token = input.accessToken;
  if (!token && input.tokenHash && /^[A-Za-z0-9_-]{20,256}$/.test(input.tokenHash) &&
    (input.type === "invite" || input.type === "recovery")) {
    const { data, error } = await auth.auth.verifyOtp({ token_hash: input.tokenHash, type: input.type });
    if (error) return NextResponse.json({ error: "Link expired. Request a new one." }, { status: 401, headers });
    token = data.session?.access_token;
  }
  if (!token || token.length > 1500) return NextResponse.json({ error: "Invalid link." }, { status: 400, headers });
  const { data: { user }, error } = await auth.auth.getUser(token);
  if (error || !user?.email_confirmed_at ||
    (user.app_metadata?.staff_role !== "admin" && user.app_metadata?.staff_role !== "marketing") ||
    user.app_metadata?.staff_active !== true) return NextResponse.json({ error: "Account unavailable." }, { status: 401, headers });
  const response = NextResponse.json({ ready: true }, { headers });
  response.cookies.set(SUPERADMIN_RECOVERY_COOKIE, token, sessionCookieOptions(10 * 60));
  return response;
}
