import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { roleCanOpenPath } from "../lib/admin-role-access.ts";

test("Super Admin can open every dashboard module", () => {
  for (const page of ["overview", "appointments", "calendar", "availability", "patients", "homepage", "doctors", "treatments",
    "promotions", "results", "testimonials", "content", "reports", "users", "settings", "audit-logs", "profile"]) {
    assert.equal(roleCanOpenPath("superadmin", `/superadmin/${page}`), true, page);
  }
});

test("Admin and Marketing see only their assigned modules", () => {
  for (const page of ["overview", "appointments", "calendar", "availability", "patients", "profile"]) {
    assert.equal(roleCanOpenPath("admin", `/admin/${page}`), true, page);
  }
  for (const page of ["promotions", "results", "testimonials", "content", "profile"]) {
    assert.equal(roleCanOpenPath("marketing", `/marketing/${page}`), true, page);
  }
  for (const page of ["users", "settings", "reports", "doctors", "treatments", "promotions"]) {
    assert.equal(roleCanOpenPath("admin", `/admin/${page}`), false, page);
  }
  for (const page of ["patients", "appointments", "calendar", "availability", "doctors", "users", "settings", "homepage"]) {
    assert.equal(roleCanOpenPath("marketing", `/marketing/${page}`), false, page);
  }
  assert.equal(roleCanOpenPath("admin", "/frontdesk"), false);
});

test("the retired Patient Consent module is unavailable to every role", () => {
  for (const role of ["superadmin", "admin", "marketing"] as const) {
    assert.equal(roleCanOpenPath(role, `/${role}/consents`), false);
  }
});
