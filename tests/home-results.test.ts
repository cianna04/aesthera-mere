import test from "node:test";
import assert from "node:assert/strict";
import type { TreatmentResult } from "../data/results";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { featuredHomeResults } from "../lib/home-results.ts";

const result = (overrides: Partial<TreatmentResult> = {}): TreatmentResult => ({
  id: "treatment", title: "Treatment", sourcePages: [], labelEvidence: "Test fixture",
  isPublished: true,
  photos: [
    { before: "/first-before.png", after: "/first-after.png", view: "Front", showOnHomepage: false },
    { before: "/second-before.png", after: "/second-after.png", view: "Side", showOnHomepage: true },
  ],
  ...overrides,
});

test("homepage selects individual comparisons and preserves the gallery data", () => {
  const input = [result()];
  const original = structuredClone(input);
  const featured = featuredHomeResults(input);
  assert.equal(featured.length, 1);
  assert.equal(featured[0].id, "treatment-1");
  assert.equal(featured[0].kind === "split" && featured[0].before, "/second-before.png");
  assert.deepEqual(input, original);
});

test("selected drafts and records without confirmed publication stay off the homepage", () => {
  assert.deepEqual(featuredHomeResults([result({ isPublished: false }), result({ isPublished: undefined })]), []);
});

test("unselected and legacy comparisons are not implicitly featured", () => {
  assert.deepEqual(featuredHomeResults([result({ photos: [
    { before: "/before.png", after: "/after.png", view: "Front" },
  ] })]), []);
  assert.deepEqual(featuredHomeResults([]), []);
});

test("combined and stacked comparisons retain their display format", () => {
  const featured = featuredHomeResults([result({ photos: [
    { before: "/combined.png", after: "/combined.png", view: "Front", combined: true, showOnHomepage: true },
    { before: "/before.png", after: "/after.png", view: "Forehead", layout: "stacked", showOnHomepage: true },
  ] })]);
  assert.equal(featured[0].kind === "combined" && featured[0].combined, "/combined.png");
  assert.equal(featured[1].kind === "split" && featured[1].layout, "stacked");
});

test("homepage order sorts comparisons across treatments without changing gallery order", () => {
  const input = [
    result({ id: "first", photos: [
      { before: "/a", after: "/b", view: "Front", showOnHomepage: true, homepageOrder: 8 },
      { before: "/c", after: "/d", view: "Side", showOnHomepage: true, homepageOrder: 1 },
    ] }),
    result({ id: "second", photos: [
      { before: "/e", after: "/f", view: "Front", showOnHomepage: true, homepageOrder: 3 },
    ] }),
  ];
  const original = structuredClone(input);
  assert.deepEqual(featuredHomeResults(input).map((item) => item.id), ["first-1", "second-0", "first-0"]);
  assert.deepEqual(input, original);
});

test("matching and missing homepage orders retain a stable relative order", () => {
  const photos = [3, undefined, 3, undefined].map((homepageOrder, index) => ({
    before: `/before-${index}`, after: `/after-${index}`, view: String(index), showOnHomepage: true, homepageOrder,
  }));
  assert.deepEqual(featuredHomeResults([result({ photos })]).map((item) => item.id), ["treatment-0", "treatment-2", "treatment-1", "treatment-3"]);
});

test("homepage uses its own pictures and title while preserving the gallery comparison", () => {
  const input = [result({ photos: [{
    before: "/gallery-before", after: "/gallery-after", view: "Forehead", layout: "stacked", showOnHomepage: true,
    homepageTitle: "Homepage treatment", homepageBefore: "/homepage-before", homepageAfter: "/homepage-after",
  }] })];
  const original = structuredClone(input);
  assert.deepEqual(featuredHomeResults(input), [{ id: "treatment-0", title: "Homepage treatment", kind: "split", before: "/homepage-before", after: "/homepage-after", layout: undefined }]);
  assert.deepEqual(input, original);
});
