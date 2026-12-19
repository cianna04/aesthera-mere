import type { PromoCard } from "../types/promo";

const categories = new Set(["launch", "facials", "laser", "wellness", "injectables", "contour"]);
const modes = new Set(["fixed", "starting", "range", "inquiry"]);

function validDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validPromotion(value: unknown): value is PromoCard {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const promo = value as Record<string, unknown>;
  const draft = promo.publicationStatus === "draft";
  if (promo.publicationStatus !== undefined && !["draft", "published"].includes(String(promo.publicationStatus))) return false;
  if (promo.isActive !== undefined && typeof promo.isActive !== "boolean") return false;
  if (!(typeof promo.id === "string" && /^[a-z0-9][a-z0-9-]{1,99}$/.test(promo.id) &&
    typeof promo.title === "string" && promo.title.trim().length > 0 && promo.title.length <= 180 &&
    categories.has(promo.category as string) &&
    typeof promo.categoryLabel === "string" && promo.categoryLabel.trim().length > 0 &&
    typeof promo.badge === "string" && typeof promo.subtitle === "string" && typeof promo.description === "string" &&
    Array.isArray(promo.inclusions) && promo.inclusions.every((item) => typeof item === "string") &&
    typeof promo.image === "string" && (draft || promo.image.length > 0) &&
    (promo.validUntil === undefined || validDate(promo.validUntil)))) return false;
  for (const key of ["promoPrice", "regularPrice"]) {
    const number = promo[key];
    if (number !== undefined && (typeof number !== "number" || !Number.isFinite(number) || number < 0)) return false;
  }
  if (promo.publicationStatus === "published" && (!promo.validUntil || !(promo.inclusions as string[]).some((item) => item.trim()))) return false;
  if (promo.pricing !== undefined) {
    if (!promo.pricing || typeof promo.pricing !== "object" || Array.isArray(promo.pricing)) return false;
    const pricing = promo.pricing as Record<string, unknown>;
    if (!modes.has(pricing.mode as string)) return false;
    if (pricing.maxPrice !== undefined && (typeof pricing.maxPrice !== "number" || !Number.isFinite(pricing.maxPrice) || pricing.maxPrice < 0)) return false;
    if (!draft && pricing.mode !== "inquiry" && typeof promo.promoPrice !== "number") return false;
    if (!draft && pricing.mode === "range" && (typeof pricing.maxPrice !== "number" || pricing.maxPrice < (promo.promoPrice as number))) return false;
  }
  return true;
}
