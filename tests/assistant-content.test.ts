import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { buildTreatmentAliases, buildTreatmentAnswer, buildTreatmentPriceBlock, containsTreatmentPhrase, treatmentMatchScore, treatmentQuestionIntent, unconfirmedTreatmentDetail } from "../lib/assistant-content.ts";

const sample = {
  slug: "aqua-reset-facial",
  name: "Aqua Reset Facial",
  description: "Verified description.",
  price: "₱1,280",
  priceLabel: "Per session",
  packagePrice: "5+1 package: ₱6,400",
  sessions: "Personalized after assessment",
  duration: "Confirmed during consultation",
  downtime: "Usually minimal",
  benefits: ["Hydration", "Surface cleansing"],
};

test("distinctive treatment typo is scored without matching an unrelated word", () => {
  const diode = buildTreatmentAliases({ slug: "diode-hair-removal", name: "Diode Hair Removal" });
  assert.ok(treatmentMatchScore("diod", "Diode Hair Removal", diode) >= 2);
  assert.equal(treatmentMatchScore("diabetes", "Diode Hair Removal", diode), 0);
  assert.equal(containsTreatmentPhrase("multiple treatments", "ipl"), false);
  assert.equal(containsTreatmentPhrase("IPL vs Diode", "ipl"), true);
});

test("treatment answer reads the current object instead of copied chatbot prices", () => {
  assert.match(buildTreatmentAnswer(sample), /\*\*Per session\*\*\n- ₱1,280/);
  assert.match(buildTreatmentAnswer({ ...sample, price: "₱1,380" }), /\*\*Per session\*\*\n- ₱1,380/);
});
test("package and per-session prices remain separately labeled", () => {
  const answer = buildTreatmentAnswer(sample);
  assert.match(answer, /\*\*Per session\*\*\n- ₱1,280/);
  assert.match(answer, /\*\*Package 5\+1\*\*\n- ₱6,400/);
});

test("multi-dose and package prices render as readable lines", () => {
  const block = buildTreatmentPriceBlock({
    priceLabel: "Per session",
    price: "2.5 mg: ₱2,490; 5 mg: ₱3,490; 7.5 mg: ₱4,490",
    packagePrice: "3+1 — 2.5 mg: ₱7,968; 5 mg: ₱11,168; 7.5 mg: ₱14,368",
  });
  assert.match(block, /\*\*Per session\*\*\n- 2\.5 mg: ₱2,490\n- 5 mg: ₱3,490\n- 7\.5 mg: ₱4,490/);
  assert.match(block, /\*\*Package 3\+1\*\*\n- 2\.5 mg: ₱7,968\n- 5 mg: ₱11,168\n- 7\.5 mg: ₱14,368/);
});

test("package notation is preserved exactly", () => {
  const answer = buildTreatmentAnswer({ ...sample, packagePrice: "10+1: ₱19,900" });
  assert.match(answer, /\*\*Package 10\+1\*\*\n- ₱19,900/);
  assert.doesNotMatch(answer, /11 sessions/);
});

test("a package price range remains one value", () => {
  const block = buildTreatmentPriceBlock({ priceLabel: "Per session", price: "₱1,495–₱2,695 by area", packagePrice: "5+2: ₱7,475–₱13,475" });
  assert.match(block, /\*\*Package 5\+2\*\*\n- ₱7,475–₱13,475/);
});

test("session packages keep their label and split variant prices consistently", () => {
  const sessionBlock = buildTreatmentPriceBlock({ priceLabel: "Per session", price: "₱5,480", packagePrice: "3 sessions (10% off): ₱14,796" });
  assert.match(sessionBlock, /\*\*Package 3 sessions \(10% off\)\*\*\n- ₱14,796/);
  const variants = buildTreatmentPriceBlock({ priceLabel: "Per session", price: "₱5,990", packagePrice: "5+1: ₱29,950 standard; ₱39,950 RemeePro" });
  assert.match(variants, /\*\*Package 5\+1\*\*\n- ₱29,950 standard\n- ₱39,950 RemeePro/);
});

test("optional fields appear only when approved data supplies them", () => {
  const answer = buildTreatmentAnswer({ ...sample, packagePrice: undefined, priceNote: undefined });
  assert.doesNotMatch(answer, /Package:/);
  assert.doesNotMatch(answer, /Price details:/);
});

test("unverified placeholders are omitted while known recovery effects and purposes remain", () => {
  const answer = buildTreatmentAnswer(sample);
  for (const expected of ["Verified description.", "Possible recovery effects:", "Designed for:"]) assert.match(answer, new RegExp(expected));
  for (const placeholder of ["Confirmed during consultation", "Personalized after assessment", "Preparation/recovery note:"]) assert.doesNotMatch(answer, new RegExp(placeholder));
  assert.match(buildTreatmentAnswer({ ...sample, duration: "45 minutes", sessions: "Three visits" }), /\*\*Duration:\*\* 45 minutes/);
  assert.match(buildTreatmentAnswer({ ...sample, duration: "45 minutes", sessions: "Three visits" }), /\*\*Sessions:\*\* Three visits/);
});

test("missing treatment details are identified without turning package counts into medical guidance", () => {
  for (const [question, expected] of [
    ["How long is Aqua Reset Facial?", "duration"],
    ["How many sessions for Aqua Reset Facial?", "sessions"],
    ["How should I prepare for Aqua Reset Facial?", "preparation"],
    ["What is the aftercare for Aqua Reset Facial?", "aftercare"],
    ["What are the contraindications for Aqua Reset Facial?", "precautions"],
    ["What ingredients are in Aqua Reset Facial?", "product"],
    ["What is included in the Aqua Reset Facial package?", "inclusions"],
  ] as const) assert.equal(unconfirmedTreatmentDetail(question, sample), expected, question);
  assert.equal(unconfirmedTreatmentDetail("How many sessions are in the package?", sample), null);
  assert.equal(unconfirmedTreatmentDetail("How long do results last?", sample), null);
  assert.equal(unconfirmedTreatmentDetail("How long is it?", { ...sample, duration: "45 minutes" }), null);
});

test("new treatment aliases are derived automatically", () => {
  const added = { slug: "new-glow-treatment", name: "Thera New Glow Treatment" };
  assert.ok(buildTreatmentAliases(added).includes("new glow"));
  assert.ok(treatmentMatchScore("new glow price", added.name, buildTreatmentAliases(added)) > 0);
});

test("acronyms and distinctive names work as short aliases", () => {
  assert.ok(buildTreatmentAliases({ slug: "ipl-hair-removal", name: "IPL Hair Removal" }).includes("ipl"));
  assert.ok(buildTreatmentAliases({ slug: "diode-hair-removal", name: "Diode Hair Removal" }).includes("diode"));
});

test("renamed treatment aliases follow the new approved name", () => {
  const renamed = { slug: "aqua-reset-facial", name: "Aqua Renewal Facial" };
  const aliases = buildTreatmentAliases(renamed);
  assert.ok(treatmentMatchScore("aqua renewal price", renamed.name, aliases) > treatmentMatchScore("old unrelated name", renamed.name, aliases));
});

test("removed treatment is not discoverable when absent from the supplied catalog", () => {
  const catalog = [sample].filter((item) => item.slug !== "removed-treatment");
  const found = catalog.filter((item) => treatmentMatchScore("removed treatment", item.name, buildTreatmentAliases(item)) > 0);
  assert.equal(found.length, 0);
});

test("one-character spelling errors still match meaningful treatment words", () => {
  const score = treatmentMatchScore("aqua reset facail", "Aqua Reset Facial", buildTreatmentAliases(sample));
  assert.ok(score >= 2.5);
});

test("generic price words alone do not select an arbitrary treatment", () => {
  assert.equal(treatmentMatchScore("magkano price", "Aqua Reset Facial treatment price magkano", buildTreatmentAliases(sample)), 0);
});

test("availability questions do not automatically become price-list requests", () => {
  for (const question of ["Do you have diode hair removal?", "May diode ba kayo?", "May diode hair removal ba kayo sa underarms?", "diode hair removal"]) {
    assert.equal(treatmentQuestionIntent(question), "availability");
  }
  assert.equal(treatmentQuestionIntent("How much is diode hair removal?"), "price");
  assert.equal(treatmentQuestionIntent("What is diode hair removal?"), "details");
  assert.equal(treatmentQuestionIntent("What is diode?"), "details");
});

