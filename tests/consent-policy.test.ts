import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript runner requires the explicit extension.
import { hasVerifiedWebsiteConsent } from "../lib/consent-policy.ts";

const synthetic = { target_kind: "result" as const, target_id: "test-result", content_hash: "test-hash",
  document_path: "TEST-ONLY/not-a-signed-form", status: "verified" as const, website_use: true, is_test_only: true };

test("synthetic consent cannot authorize publication", () => {
  assert.equal(hasVerifiedWebsiteConsent([synthetic], "result", "test-result", "test-hash"), false);
});

test("isolated review classification requires current verified website permission", () => {
  const evidence = { ...synthetic, is_test_only: false, document_path: "patient/document.pdf" };
  assert.equal(hasVerifiedWebsiteConsent([evidence], "result", "test-result", "test-hash"), true);
  assert.equal(hasVerifiedWebsiteConsent([{ ...evidence, status: "pending" }], "result", "test-result", "test-hash"), false);
  assert.equal(hasVerifiedWebsiteConsent([evidence], "result", "test-result", "changed-content"), false);
  assert.equal(hasVerifiedWebsiteConsent([evidence], "testimonial", "test-result", "test-hash"), false);
});
