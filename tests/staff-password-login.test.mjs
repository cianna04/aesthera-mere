import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { NextResponse } from "next/server.js";

// Exercise the route handlers with an isolated Supabase fixture. No accounts or emails are created.
function loadModule(path, imports) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  runInNewContext(source, {
    exports, Buffer, URL, process: { env: { NODE_ENV: "test" } },
    require(name) {
      if (name === "next/server") return { NextResponse };
      if (Object.hasOwn(imports, name)) return imports[name];
      throw new Error(`Unexpected import: ${name}`);
    },
  }, { filename: path });
  return exports;
}

const origin = "https://clinic.test";
const request = (path, body, method = "POST", requestOrigin = origin) => new Request(`${origin}${path}`, {
  method, headers: { origin: requestOrigin, "content-type": "application/json" }, body: JSON.stringify(body),
});
const staffUser = (role, suffix, active = true) => ({
  id: `${role}-${suffix}`, email: `${role}-${suffix}@clinic.test`, email_confirmed_at: "2026-12-01T00:00:00Z",
  app_metadata: { staff_role: role, staff_active: active }, user_metadata: { full_name: `Staff ${suffix}` },
});

function fixture() {
  const users = [staffUser("admin", "one"), staffUser("marketing", "one")];
  const calls = { signIn: [], invites: [], updates: [], failures: 0, cleared: 0 };
  const settings = { authorized: true, limited: false };
  const db = { auth: { admin: {
    listUsers: async () => ({ data: { users }, error: null }),
    inviteUserByEmail: async (email) => {
      calls.invites.push(email);
      const user = { id: `invite-${users.length}`, email, app_metadata: {}, user_metadata: {} };
      users.push(user);
      return { data: { user }, error: null };
    },
    updateUserById: async (id, update) => {
      calls.updates.push({ id, update });
      const user = users.find((item) => item.id === id);
      Object.assign(user, update);
      return { data: { user }, error: null };
    },
  } } };
  const auth = { auth: { signInWithPassword: async ({ email, password }) => {
    calls.signIn.push({ email });
    const user = users.find((item) => item.email === email);
    return user && password === "fixture-password" ? {
      data: { user, session: { access_token: `session-${user.id}`, refresh_token: `refresh-${user.id}`, expires_in: 3600 } }, error: null,
    } : { data: { user: null, session: null }, error: { message: "Invalid credentials" } };
  } } };
  const common = {
    sameOrigin: (req) => req.headers.get("origin") === new URL(req.url).origin,
    authClient: () => auth, serviceClient: () => db,
    superAdminFromRequest: async () => settings.authorized ? { id: "owner" } : null,
    SUPERADMIN_COOKIE: "session", SUPERADMIN_REFRESH_COOKIE: "refresh", REFRESH_SECONDS: 604800,
    sessionCookieOptions: (maxAge) => ({ httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge }),
  };
  const roleModule = loadModule("../lib/staff-auth.ts", {
    "server-only": {}, "next/headers": {}, "next/navigation": {},
    "@/lib/superadmin-auth": common,
    "@/lib/superadmin-role": { isConfiguredSuperAdmin: (user) => user?.id === "owner" },
  });
  const session = loadModule("../app/api/staff/session/route.ts", {
    "@/lib/superadmin-auth": common, "@/lib/staff-auth": roleModule,
    "@/lib/superadmin-rate-limit": {
      rateLimited: () => settings.limited,
      recordFailure: () => { calls.failures++; }, clearFailures: () => { calls.cleared++; },
    },
  });
  const staff = loadModule("../app/api/superadmin/staff/route.ts", {
    "@/lib/superadmin-auth": common,
    "@/lib/superadmin-role": { configuredSuperAdminId: () => "owner" },
  });
  return { users, calls, settings, session, staff };
}


test("Admin and Marketing sign in with a password and no email", async () => {
  const { users, session, calls } = fixture();
  for (const user of users) {
    const response = await session.POST(request("/api/staff/session", {
      role: user.app_metadata.staff_role, password: "fixture-password",
    }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("set-cookie"), new RegExp("session-" + user.id));
    assert.match(response.headers.get("set-cookie"), /HttpOnly/);
  }
  assert.equal(calls.cleared, 2);
});

test("bad passwords, inactive and unverified accounts cannot sign in", async () => {
  for (const mode of ["password", "inactive", "unverified", "ambiguous"]) {
    const { users, session } = fixture();
    if (mode === "inactive") users[0].app_metadata.staff_active = false;
    if (mode === "unverified") users[0].email_confirmed_at = undefined;
    if (mode === "ambiguous") users.push(staffUser("admin", "two"));
    const response = await session.POST(request("/api/staff/session", {
      role: "admin", password: mode === "password" ? "incorrect" : "fixture-password",
    }));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("set-cookie"), null);
  }
});

test("password-only login retains same-origin and rate-limit checks", async () => {
  const { session, settings, calls } = fixture();
  const body = { role: "admin", password: "fixture-password" };
  assert.equal((await session.POST(request("/api/staff/session", body, "POST", "https://other.test"))).status, 403);
  settings.limited = true;
  assert.equal((await session.POST(request("/api/staff/session", body))).status, 429);
  assert.equal(calls.signIn.length, 0);
});

test("staff management prevents a second active account for a password-only role", async () => {
  const { staff, users, calls } = fixture();
  assert.equal((await staff.POST(request("/api/superadmin/staff", { name: "New staff", email: "new@clinic.test", role: "admin" }))).status, 409);
  users.push(staffUser("admin", "inactive", false));
  const inactive = users.at(-1);
  assert.equal((await staff.PATCH(request("/api/superadmin/staff", { id: inactive.id, name: "Staff", email: inactive.email, role: "admin", active: true }, "PATCH"))).status, 409);
  assert.equal(calls.invites.length, 0);
  assert.equal(calls.updates.length, 0);
});
