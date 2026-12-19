import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { editablePromotionPriceLabel, preparePromotionForm, promotionEditorValues, promotionPriceSummary } from "../lib/promotion-form.ts";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { validPromotion } from "../lib/promotion-validation.ts";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { isPublicPromoOnDate } from "../lib/promo-visibility.ts";
import type { PromoCard } from "../types/promo";

const basic: Omit<PromoCard, "id"> = {
  title: "Facial offer", category: "facials", categoryLabel: "", badge: "", subtitle: "",
  description: "One facial", inclusions: ["One session"], image: "/images/promotions/test.png",
  promoPrice: 999, regularPrice: 1499, validUntil: "2027-01-01",
};

test("main form fields generate display values without requiring advanced details", () => {
  const saved = preparePromotionForm(basic);
  assert.equal(saved.categoryLabel, "Facials & Skin");
  assert.equal(saved.badge, "");
  assert.equal(saved.discountLabel, "33% OFF");
  assert.equal(saved.savings, "Save ₱500.00");
  assert.match(saved.validity!, /January 1, 2027/);
  assert.deepEqual(saved.inclusions, basic.inclusions);
  assert.equal(basic.categoryLabel, "");
});

test("editing and saving preserves custom advanced details", () => {
  const custom = {
    ...basic, categoryLabel: "Skin care", badge: "Holiday offer", subtitle: "Seasonal special",
    discountLabel: "UP TO 40% OFF", savings: "Save more with a package", validity: "Weekdays only",
    promoPriceLabel: "From ₱999", regularPriceLabel: "₱1,499 per session", sessions: "3 sessions",
    bonusText: "Free consultation", complimentaryServices: [{ name: "Consultation", regularValue: "₱500" }],
    terms: ["By appointment"], recommendedFor: ["Dry skin"],
  };
  assert.deepEqual(preparePromotionForm(custom), custom);
});

test("optional pricing does not produce invalid discounts or savings", () => {
  for (const prices of [{ promoPrice: undefined, regularPrice: undefined },
    { promoPrice: 0, regularPrice: 0 }, { promoPrice: 1500, regularPrice: 1000 }]) {
    const saved = preparePromotionForm({ ...basic, ...prices });
    assert.equal(saved.discountLabel, undefined);
    assert.equal(saved.savings, undefined);
  }
  const free = preparePromotionForm({ ...basic, promoPrice: 0, regularPrice: 1000 });
  assert.equal(free.discountLabel, "100% OFF");
});

test("all pricing modes produce accurate public labels and comparisons", () => {
  const starting = preparePromotionForm({ ...basic, pricing: { mode: "starting" } });
  assert.equal(starting.promoPriceLabel, "From ₱999.00");
  assert.equal(starting.savings, undefined);
  assert.equal(promotionPriceSummary(starting).discount, 0);
  const range = preparePromotionForm({ ...basic, pricing: { mode: "range", maxPrice: 1999 } });
  assert.equal(range.promoPriceLabel, "₱999.00–₱1,999.00");
  assert.equal(range.savings, undefined);
  assert.equal(promotionPriceSummary(range).discount, 0);
  const inquiry = preparePromotionForm({ ...basic, pricing: { mode: "inquiry" }, promoPriceLabel: "Old price", savings: "Old savings" });
  assert.equal(inquiry.promoPrice, undefined);
  assert.equal(inquiry.regularPrice, undefined);
  assert.equal(inquiry.promoPriceLabel, undefined);
  assert.equal(inquiry.savings, undefined);
});

test("legacy pricing remains editable without losing custom labels", () => {
  const legacy = { ...basic, promoPrice: undefined, promoPriceLabel: "₱999–₱1,999", badge: "Legacy badge" };
  const editor = promotionEditorValues(legacy);
  assert.deepEqual(editor.pricing, { mode: "range", maxPrice: 1999 });
  assert.equal(editor.promoPrice, 999);
  const saved = preparePromotionForm(editor);
  assert.equal(saved.promoPriceLabel, legacy.promoPriceLabel);
  assert.equal(saved.badge, legacy.badge);
});

test("a partial draft can be saved but cannot appear publicly or be published incomplete", () => {
  const partial = { ...preparePromotionForm({ ...basic, image: "", validUntil: "", inclusions: [], promoPrice: undefined, regularPrice: undefined }), id: "draft-offer", publicationStatus: "draft" as const };
  assert.equal(validPromotion(partial), true);
  assert.equal(isPublicPromoOnDate({ ...partial, isActive: true }, "2026-12-19"), false);
  assert.equal(validPromotion({ ...partial, publicationStatus: "published" }), false);
  const complete = { ...preparePromotionForm(basic), id: "publish-offer", publicationStatus: "published" };
  assert.equal(validPromotion(complete), true);
  assert.equal(isPublicPromoOnDate({ ...basic, publicationStatus: "published" }, "2026-12-19"), true);
});

test("server rejects invalid pricing metadata and reversed ranges", () => {
  const complete = { ...preparePromotionForm(basic), id: "valid-offer", publicationStatus: "published" };
  for (const pricing of [{ mode: "invalid" }, { mode: "range", maxPrice: 100 }, { mode: "fixed", maxPrice: -1 }]) {
    assert.equal(validPromotion({ ...complete, pricing }), false);
  }
  assert.equal(validPromotion({ ...complete, promoPrice: Infinity }), false);
  assert.equal(validPromotion({ ...complete, publicationStatus: "unknown" }), false);
  assert.equal(validPromotion({ ...complete, validUntil: "2027-02-30" }), false);
  assert.equal(validPromotion({ ...complete, validUntil: "2027-13-01" }), false);
  assert.equal(validPromotion({ ...complete, pricing: { mode: "range", maxPrice: 1999 } }), true);
});

test("editing starting prices and ranges refreshes generated labels and preserves custom wording", () => {
  for (const pricing of [{ mode: "starting" as const }, { mode: "range" as const, maxPrice: 1999 }]) {
    const saved = preparePromotionForm({ ...basic, pricing });
    const edited = preparePromotionForm({ ...saved, promoPriceLabel: editablePromotionPriceLabel(saved), promoPrice: 899 });
    assert.match(edited.promoPriceLabel!, /899/);
    assert.doesNotMatch(edited.promoPriceLabel!, /₱999/);
  }
  const custom = { ...basic, pricing: { mode: "starting" as const }, promoPriceLabel: "From ₱999 per unit" };
  assert.equal(editablePromotionPriceLabel(custom), custom.promoPriceLabel);
});
