import assert from "node:assert/strict";
import test from "node:test";
import { isConfiguredSuperAdmin } from "../lib/superadmin-role.ts";

const id = "7a7d1111-2222-4333-8444-555555555555";
const token = (issuedAt) => `header.${Buffer.from(JSON.stringify({ iat: issuedAt })).toString("base64url")}.signature`;
const user = (overrides = {}) => ({
  id, email: "owner@clinic.test", email_confirmed_at: "2026-12-01T00:00:00Z",
  app_metadata: { superadmin_valid_after: 100 }, ...overrides,
});

test("only the configured verified Super Admin can pass the server role check", () => {
  const previous = process.env.SUPERADMIN_USER_ID;
  process.env.SUPERADMIN_USER_ID = id;
  try {
    assert.equal(isConfiguredSuperAdmin(user(), token(101)), true);
    assert.equal(isConfiguredSuperAdmin(user({ email: "owner@example.com" }), token(101)), true);
    assert.equal(isConfiguredSuperAdmin(user({ id: "99999999-2222-4333-8444-555555555555" }), token(101)), false);
    assert.equal(isConfiguredSuperAdmin(user({ email_confirmed_at: undefined }), token(101)), false);
    assert.equal(isConfiguredSuperAdmin(user(), token(99)), false);
    assert.equal(isConfiguredSuperAdmin(user(), "invalid"), false);
  } finally {
    if (previous === undefined) delete process.env.SUPERADMIN_USER_ID;
    else process.env.SUPERADMIN_USER_ID = previous;
  }
});
