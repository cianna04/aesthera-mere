import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { parseClinicSettingChanges } from "../lib/clinic-settings.ts";

test("accepts a subset of valid clinic settings without changing their IDs", () => {
  assert.deepEqual(parseClinicSettingChanges({
    "contact-phone": " +63 918 936 5679 ",
    "clinic-hours-regular": "Monday–Tuesday\n10:00 AM–8:00 PM",
    "contact-instagram": "https://www.instagram.com/aestheramereph/",
  }), {
    "contact-phone": "+63 918 936 5679",
    "clinic-hours-regular": "Monday–Tuesday\n10:00 AM–8:00 PM",
    "contact-instagram": "https://www.instagram.com/aestheramereph/",
  });
});

test("rejects unknown, malformed and incomplete clinic settings", () => {
  for (const value of [
    {}, { "patients": "private" }, { "contact-phone": "123" },
    { "clinic-hours-regular": "Monday only" },
    { "contact-facebook": "http://example.com" },
    { "contact-address": " " },
  ]) assert.equal(parseClinicSettingChanges(value), null);
});
