import type { PromoCard, PromoCategory } from "../types/promo";

export const promotionCategories: { value: Exclude<PromoCategory, "all">; label: string }[] = [
  { value: "launch", label: "Launch Offers" },
  { value: "facials", label: "Facials & Skin" },
  { value: "laser", label: "Laser Treatments" },
  { value: "wellness", label: "Wellness" },
  { value: "injectables", label: "Injectables" },
  { value: "contour", label: "Lifting & Contouring" },
];

export type PromotionPriceMode = NonNullable<PromoCard["pricing"]>["mode"];
export const formatPromotionMoney = (value: number) => new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", maximumFractionDigits: 2,
}).format(value);

export function inferPromotionPriceMode(form: Omit<PromoCard, "id">): PromotionPriceMode {
  if (form.pricing) return form.pricing.mode;
  if (/^(from|starting)/i.test(form.promoPriceLabel ?? "")) return "starting";
  if (/[–—]|\d\s*-\s*₱?\d/.test(form.promoPriceLabel ?? "")) return "range";
  if (/₱\s*[\d,]+/.test(form.promoPriceLabel ?? "")) return "fixed";
  return typeof form.promoPrice === "number" ? "fixed" : "inquiry";
}

/** Recover editable amounts from legacy display labels without changing those labels. */
export function promotionEditorValues(form: Omit<PromoCard, "id">): Omit<PromoCard, "id"> {
  if (form.pricing) return form;
  const mode = inferPromotionPriceMode(form);
  const amounts = [...(form.promoPriceLabel ?? "").matchAll(/₱\s*([\d,]+(?:\.\d+)?)/g)]
    .map((match) => Number(match[1].replaceAll(",", "")));
  return { ...form, promoPrice: form.promoPrice ?? amounts[0],
    pricing: { mode, ...(mode === "range" && amounts[1] !== undefined ? { maxPrice: amounts[1] } : {}) },
  };
}

/** Only comparable fixed prices can claim an exact discount or savings. */
export function promotionPriceSummary(form: Omit<PromoCard, "id">) {
  const comparable = inferPromotionPriceMode(form) === "fixed"
    && !/from|starting|up to|[–—]/i.test(`${form.promoPriceLabel ?? ""} ${form.regularPriceLabel ?? ""}`)
    && typeof form.regularPrice === "number" && typeof form.promoPrice === "number"
    && Number.isFinite(form.regularPrice) && Number.isFinite(form.promoPrice)
    && form.promoPrice >= 0 && form.regularPrice > form.promoPrice;
  const savings = comparable ? form.regularPrice! - form.promoPrice! : 0;
  return { savings, discount: comparable ? Math.round(savings / form.regularPrice! * 100) : 0 };
}

export function promotionFormDefaults(form: Omit<PromoCard, "id">) {
  const { savings, discount } = promotionPriceSummary(form);
  return {
    categoryLabel: promotionCategories.find((category) => category.value === form.category)?.label ?? "",
    discountLabel: savings ? `${discount}% OFF` : undefined,
    savings: savings ? `Save ${formatPromotionMoney(savings)}` : undefined,
    validity: form.validUntil ? `Valid until ${new Date(`${form.validUntil}T12:00:00`).toLocaleDateString("en-PH", {
      month: "long", day: "numeric", year: "numeric",
    })}.` : undefined,
  };
}

export function preparePromotionForm(form: Omit<PromoCard, "id">): Omit<PromoCard, "id"> {
  const defaults = promotionFormDefaults(form);
  const mode = inferPromotionPriceMode(form);
  const generatedPrice = typeof form.promoPrice !== "number" ? undefined : mode === "starting"
    ? `From ${formatPromotionMoney(form.promoPrice)}`
    : mode === "range" && typeof form.pricing?.maxPrice === "number"
      ? `${formatPromotionMoney(form.promoPrice)}–${formatPromotionMoney(form.pricing.maxPrice)}` : undefined;
  return {
    ...form,
    categoryLabel: form.categoryLabel.trim() || defaults.categoryLabel,
    badge: form.badge.trim(),
    discountLabel: form.discountLabel?.trim() || defaults.discountLabel,
    savings: form.savings?.trim() || defaults.savings,
    validity: form.validity?.trim() || defaults.validity,
    validUntil: form.validUntil || undefined,
    inclusions: form.inclusions.map((item) => item.trim()).filter(Boolean),
    recommendedFor: form.recommendedFor?.map((item) => item.trim()).filter(Boolean),
    terms: form.terms?.map((item) => item.trim()).filter(Boolean),
    complimentaryServices: form.complimentaryServices?.map((item) => ({ ...item, name: item.name.trim() })).filter((item) => item.name),
    ...(form.pricing ? {
      promoPriceLabel: mode === "inquiry" ? undefined : form.promoPriceLabel?.trim() || generatedPrice,
      promoPrice: mode === "inquiry" ? undefined : form.promoPrice,
      regularPrice: mode === "inquiry" ? undefined : form.regularPrice,
      regularPriceLabel: mode === "inquiry" ? undefined : form.regularPriceLabel,
      savings: mode === "inquiry" ? undefined : form.savings?.trim() || defaults.savings,
      discountLabel: mode === "inquiry" ? undefined : form.discountLabel?.trim() || defaults.discountLabel,
    } : {}),
  };
}

/** Drop a previously generated label when amounts change; retain custom wording. */
export function editablePromotionPriceLabel(form: Omit<PromoCard, "id">) {
  const generated = preparePromotionForm({ ...form, promoPriceLabel: "" }).promoPriceLabel;
  const normalize = (label?: string) => label?.replace(/\s/g, "").replace(/\.00(?=\D|$)/g, "");
  return generated && normalize(form.promoPriceLabel) === normalize(generated) ? "" : form.promoPriceLabel;
}
