import { NextResponse } from "next/server";
import {
  SUPERADMIN_RECOVERY_COOKIE, authClient, sessionCookieOptions, verifiedRecoveryAccount,
} from "@/lib/superadmin-auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const failure = () => NextResponse.redirect(new URL("/superadmin/reset?invalid=1", url.origin));
  if (!tokenHash || !/^[a-zA-Z0-9_-]{20,256}$/.test(tokenHash)) return failure();
  const auth = authClient();
  if (!auth) return failure();
  const { data, error } = await auth.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
  if (error || !data.session || !await verifiedRecoveryAccount(data.session.access_token)) return failure();
  const response = NextResponse.redirect(new URL("/superadmin/reset/password", url.origin));
  response.headers.set("Cache-Control", "no-store, private");
  response.cookies.set(SUPERADMIN_RECOVERY_COOKIE, data.session.access_token, sessionCookieOptions(10 * 60));
  return response;
}
