import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { configuredSuperAdminId } from "@/lib/superadmin-role";
import { sameOrigin, serviceClient, superAdminFromRequest } from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers });
type Role = "admin" | "marketing";
const role = (value: unknown): value is Role => value === "admin" || value === "marketing";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const namePattern = /^[^<>\u0000-\u001f\u007f]{2,80}$/;

function row(user: User) {
  return { id: user.id, name: typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "",
    email: user.email ?? "", role: user.id === configuredSuperAdminId() ? "superadmin" : user.app_metadata?.staff_role,
    active: user.id === configuredSuperAdminId() || user.app_metadata?.staff_active === true,
    verified: Boolean(user.email_confirmed_at), localTest: user.email?.toLowerCase().endsWith("@example.com") ?? false };
}

async function listAccounts() {
  const db = serviceClient();
  if (!db) return null;
  const users: User[] = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
    if (error) return null;
    users.push(...data.users);
    if (data.users.length < 100) break;
  }
  return users;
}

async function bodyOf(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 1200) return null;
  try { const raw = await request.text(); return raw.length <= 1200 ? JSON.parse(raw) as Record<string, unknown> : null; }
  catch { return null; }
}

export async function GET(request: Request) {
  if (!await superAdminFromRequest(request)) return fail("Unauthorized.", 401);
  const users = await listAccounts();
  if (!users) return fail("Accounts are unavailable.", 503);
  return NextResponse.json({ staff: users.filter((user) => user.id === configuredSuperAdminId() || role(user.app_metadata?.staff_role)).map(row) }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request not allowed.", 403);
  if (!await superAdminFromRequest(request)) return fail("Unauthorized.", 401);
  const input = await bodyOf(request);
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const name = typeof input?.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (!role(input?.role) || !emailPattern.test(email) || email.length > 254 || !namePattern.test(name)) return fail("Enter a valid name, email, and role.", 400);
  const users = await listAccounts();
  const db = serviceClient();
  if (!users || !db) return fail("Accounts are unavailable.", 503);
  if (users.some((user) => user.email?.toLowerCase() === email)) return fail("That email already has an account.", 409);
  if (users.some((user) => user.app_metadata?.staff_role === input.role && user.app_metadata?.staff_active === true)) return fail("Deactivate the current account for this role first.", 409);
  const localTest = process.env.NODE_ENV === "development" && email.endsWith("@example.com");
  if (email.endsWith("@example.com") && !localTest) return fail("Test addresses are local only.", 400);
  if (localTest) {
    const password = input.role === "admin" ? process.env.ADMIN_INITIAL_PASSWORD : process.env.MARKETING_INITIAL_PASSWORD;
    if (!password || password.length < 8) return fail("Local account password is not configured.", 503);
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true,
      user_metadata: { full_name: name }, app_metadata: { staff_role: input.role, staff_active: true, staff_password_upgraded: false } });
    return error || !data.user ? fail("Could not create the account.", 503) : NextResponse.json({ staff: row(data.user) }, { headers });
  }
  const { data: invited, error: inviteError } = await db.auth.admin.inviteUserByEmail(email,
    { redirectTo: `${new URL(request.url).origin}/staff/reset/confirm` });
  if (inviteError || !invited.user) return fail("Account invite could not be sent.", 503);
  const { data, error } = await db.auth.admin.updateUserById(invited.user.id, {
    user_metadata: { ...invited.user.user_metadata, full_name: name },
    app_metadata: { ...invited.user.app_metadata, staff_role: input.role, staff_active: true, staff_password_upgraded: false },
  });
  return error || !data.user ? fail("Invite sent, but account setup needs review.", 503) : NextResponse.json({ staff: row(data.user) }, { headers });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return fail("Request not allowed.", 403);
  if (!await superAdminFromRequest(request)) return fail("Unauthorized.", 401);
  const input = await bodyOf(request);
  if (typeof input?.id !== "string") return fail("Invalid account.", 400);
  const users = await listAccounts();
  const db = serviceClient();
  if (!users || !db) return fail("Accounts are unavailable.", 503);
  const user = users.find((candidate) => candidate.id === input.id);
  if (!user || user.id === configuredSuperAdminId() || !role(user.app_metadata?.staff_role)) return fail("Staff account not found.", 404);
  const action = input.action;
  if (action === "reset") {
    if (!user.email) return fail("Account email is missing.", 409);
    if (process.env.NODE_ENV === "development" && user.email.toLowerCase().endsWith("@example.com")) {
      const password = user.app_metadata.staff_role === "admin" ? process.env.ADMIN_INITIAL_PASSWORD : process.env.MARKETING_INITIAL_PASSWORD;
      if (!password) return fail("Local password is not configured.", 503);
      const { error } = await db.auth.admin.updateUserById(user.id, { password, app_metadata: { ...user.app_metadata,
        staff_password_upgraded: false, staff_valid_after: Math.floor(Date.now() / 1000) + 1 } });
      return error ? fail("Password reset failed.", 503) : NextResponse.json({ reset: true, localTest: true }, { headers });
    }
    const auth = await import("@/lib/superadmin-auth");
    const client = auth.authClient();
    if (!client) return fail("Authentication is unavailable.", 503);
    const { error } = await client.auth.resetPasswordForEmail(user.email, { redirectTo: `${new URL(request.url).origin}/staff/reset/confirm` });
    return error ? fail("Reset email could not be sent.", 503) : NextResponse.json({ reset: true, localTest: false }, { headers });
  }
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!namePattern.test(name) || !emailPattern.test(email) || email.length > 254 || !role(input.role) || typeof input.active !== "boolean") return fail("Invalid account details.", 400);
  if (users.some((other) => other.id !== user.id && other.email?.toLowerCase() === email)) return fail("That email already has an account.", 409);
  if (input.active && users.some((other) => other.id !== user.id && other.app_metadata?.staff_role === input.role && other.app_metadata?.staff_active === true)) return fail("Another active account already has this role.", 409);
  const emailChanged = email !== user.email?.toLowerCase();
  const localTest = process.env.NODE_ENV === "development" && email.endsWith("@example.com");
  if (email.endsWith("@example.com") && !localTest) return fail("Test addresses are local only.", 400);
  const { data, error } = await db.auth.admin.updateUserById(user.id, {
    ...(emailChanged ? { email, email_confirm: localTest } : {}),
    user_metadata: { ...user.user_metadata, full_name: name },
    app_metadata: { ...user.app_metadata, staff_role: input.role, staff_active: input.active,
      staff_password_upgraded: emailChanged ? false : user.app_metadata.staff_password_upgraded,
      staff_valid_after: Math.floor(Date.now() / 1000) + 1 },
  });
  if (error || !data.user) return fail("Account could not be updated.", 503);
  if (emailChanged && !localTest) {
    const sent = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${new URL(request.url).origin}/staff/reset/confirm` });
    if (sent.error) return NextResponse.json({ staff: row(data.user), warning: "Email changed, but verification could not be sent. Retry password reset." }, { headers });
  }
  return NextResponse.json({ staff: row(data.user) }, { headers });
}
