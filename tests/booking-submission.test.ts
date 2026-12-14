import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { sendBookingSubmission } from "../lib/booking-submission.ts";

const reference = "11111111-1111-4111-8111-111111111111";

test("a dropped response retries the same submission and accepts only a verified matching reference", async () => {
  const identifiers: string[] = [];
  const mock: typeof fetch = async (url, options) => {
    assert.equal(url, "/api/booking-requests");
    identifiers.push(new Headers(options?.headers).get("Idempotency-Key") ?? "");
    if (identifiers.length === 1) throw new TypeError("Load failed");
    return Response.json({ id: reference });
  };
  assert.equal(await sendBookingSubmission("{}", reference, mock), reference);
  assert.deepEqual(identifiers, [reference, reference]);
});

test("explicit validation failures are shown once and invalid success responses never show success", async () => {
  let count = 0;
  await assert.rejects(sendBookingSubmission("{}", reference, async () => {
    count += 1;
    return Response.json({ error: "Choose another time." }, { status: 409 });
  }), /Choose another time/);
  assert.equal(count, 1);
  await assert.rejects(sendBookingSubmission("{}", reference, async () =>
    Response.json({ id: "unverified" }, { status: 201 })), /couldn’t confirm receipt/);
});
