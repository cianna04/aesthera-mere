import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { parsePatientInput } from "../lib/patient-records.ts";

const validPatient = {
  name: "Test Patient",
  phone: "+63 917 555 0100",
  email: "TEST@example.com",
  birthday: "1995-04-12",
  status: "Active",
  source: "Website",
  notes: "Test record",
};

test("normalizes valid patient input", () => {
  assert.deepEqual(parsePatientInput(validPatient), {
    ...validPatient,
    email: "test@example.com",
  });
});

test("rejects invalid patient fields", () => {
  for (const value of [
    null,
    {},
    { ...validPatient, name: "" },
    { ...validPatient, email: "not-an-email" },
    { ...validPatient, birthday: "04/12/1995" },
    { ...validPatient, status: "Archived" },
    { ...validPatient, notes: "x".repeat(2001) },
    { ...validPatient, birthday: "2026-02-30" },
    { ...validPatient, birthday: "2099-01-01" },
  ]) {
    assert.equal(parsePatientInput(value), null);
  }
});
