// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { parseTreatmentPackage } from "./treatment-pricing.ts";

export type TreatmentKnowledge = {
  slug: string;
  name: string;
  description: string;
  cardDescription?: string;
  price: string;
  priceLabel: string;
  packagePrice?: string;
  priceNote?: string;
  sessions?: string;
  duration?: string;
  downtime?: string;
  benefits?: string[];
};

export const normalizeSearchText = (value: string) => value
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .replace(/\s+/g, " ")
  .trim();

export const containsTreatmentPhrase = (query: string, phrase: string) =>
  Boolean(phrase) && ` ${normalizeSearchText(query)} `.includes(` ${normalizeSearchText(phrase)} `);

export function buildTreatmentAliases(treatment: Pick<TreatmentKnowledge, "slug" | "name">): string[] {
  const name = normalizeSearchText(treatment.name);
  const slug = normalizeSearchText(treatment.slug);
  const withoutBrand = name.replace(/^(?:thera|aesthera)\s+/, "");
  const withoutGenericSuffix = withoutBrand.replace(/\b(?:facial|treatment|therapy|services?|protocol|program)\b/g, "").replace(/\s+/g, " ").trim();
  const genericWords = new Set(["hair", "removal", "facial", "treatment", "therapy", "service", "program", "protocol", "premium", "elite"]);
  const distinctiveTokens = treatment.name.match(/[A-Za-z0-9+]+/g)?.filter((token) =>
    (/^[A-Z0-9+]{3,}$/.test(token) || token.length >= 5) && !genericWords.has(token.toLowerCase()),
  ).map(normalizeSearchText) ?? [];
  return [...new Set([name, slug, withoutBrand, withoutGenericSuffix, ...distinctiveTokens].filter((value) => value.length >= 3))];
}
const editDistanceAtMostOne = (left: string, right: string) => {
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;
  let changes = 0;
  for (let i = 0, j = 0; i < left.length && j < right.length;) {
    if (left[i] === right[j]) { i++; j++; continue; }
    if (++changes > 1) return false;
    if (left.length === right.length && left[i] === right[j + 1] && left[i + 1] === right[j]) { i += 2; j += 2; continue; }
    if (left.length > right.length) i++;
    else if (right.length > left.length) j++;
    else { i++; j++; }
  }
  return true;
};

export function treatmentMatchScore(query: string, searchable: string, aliases: string[] = []): number {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedSearchable = normalizeSearchText(searchable);
  if (!normalizedQuery) return 0;
  let score = 0;
  const queryWords = normalizedQuery.split(" ");
  const genericAliases = new Set(["laser", "skin", "body", "drip", "facial", "hair", "removal", "treatment", "therapy", "protocol"]);
  for (const alias of aliases) {
    const normalizedAlias = normalizeSearchText(alias);
    if (containsTreatmentPhrase(normalizedQuery, normalizedAlias)) score += Math.max(5, normalizedAlias.split(" ").length * 3);
    else if (normalizedAlias.length >= 4 && !normalizedAlias.includes(" ") && !genericAliases.has(normalizedAlias)
      && queryWords.some((word) => word.length >= 4 && editDistanceAtMostOne(word, normalizedAlias))) score += 2.5;
  }
  const ignored = new Set(["the", "and", "are", "what", "which", "how", "can", "you", "for", "does", "have", "about", "please", "price", "prices", "pricing", "magkano", "treatment", "service", "details", "benefits", "package", "sessions", "recovery", "downtime"]);
  const meaningfulWords = queryWords.filter((word) => word.length >= 3 && !ignored.has(word));
  const searchableWords = new Set(normalizedSearchable.split(" ").filter((word) => word.length >= 3));
  for (const word of meaningfulWords) {
    if (searchableWords.has(word)) score += 1;
    else if (word.length >= 5 && [...searchableWords].some((candidate) => candidate.length >= 5 && editDistanceAtMostOne(word, candidate))) score += 0.6;
  }
  return score;
}

export function buildTreatmentAnswer(treatment: TreatmentKnowledge): string {
  const lines = [
    `**${treatment.name}:** ${treatment.description}`,
    "",
    buildTreatmentPriceBlock(treatment),
  ];
  if (treatment.priceNote) lines.push(`**Price details:** ${treatment.priceNote}`);
  if (treatment.sessions && treatment.sessions !== "Personalized after assessment") lines.push(`**Sessions:** ${treatment.sessions}`);
  if (treatment.duration && treatment.duration !== "Confirmed during consultation") lines.push(`**Duration:** ${treatment.duration}`);
  if (treatment.downtime && treatment.downtime !== "Discussed before treatment") lines.push(`**Possible recovery effects:** ${treatment.downtime}`);
  if (treatment.benefits?.length) lines.push(`**Designed for:** ${treatment.benefits.join("; ")}`);
  lines.push("The clinic confirms the final treatment area, inclusions, price, and suitability before treatment.");
  return lines.join("\n");
}

export type TreatmentQuestionIntent = "availability" | "price" | "details";

export type UnconfirmedTreatmentDetail = "duration" | "sessions" | "preparation" | "aftercare" | "precautions" | "product" | "inclusions";

export function unconfirmedTreatmentDetail(question: string, treatment: TreatmentKnowledge): UnconfirmedTreatmentDetail | null {
  const q = normalizeSearchText(question);
  if (/\b(how long|duration|gaano katagal|ilang minuto|ilang oras)\b/.test(q) && !/\b(results?|effect|last|package|promo|offer|valid)\b/.test(q)) {
    return treatment.duration && treatment.duration !== "Confirmed during consultation" ? null : "duration";
  }
  if (/\b(how many sessions|how often|session intervals?|ilang sessions?|gaano kadalas)\b/.test(q) && !/\b(package|bundle)\b/.test(q)) {
    return treatment.sessions && treatment.sessions !== "Personalized after assessment" ? null : "sessions";
  }
  if (/\b(prepar\w*|before (?:the )?(?:treatment|procedure)|bago (?:ang )?(?:treatment|procedure))\b/.test(q)) return "preparation";
  if (/\b(aftercare|post treatment|after (?:the )?(?:treatment|procedure)|pagkatapos (?:ng )?(?:treatment|procedure))\b/.test(q)) return "aftercare";
  if (/\b(contraindications?|precautions?|who should avoid|who cannot)\b/.test(q)) return "precautions";
  if (/\b(ingredients?|exact (?:product|formula|device)|which (?:product|formula|device)|anong (?:product|formula|device))\b/.test(q)) return "product";
  if (/\b(inclusions?|included|includes|kasama)\b/.test(q)) return "inclusions";
  return null;
}

export function treatmentQuestionIntent(question: string): TreatmentQuestionIntent {
  const q = normalizeSearchText(question);
  if (/\b(price|prices|pricing|cost|costs|rate|rates|fee|fees|magkano|presyo|hm|how much|package|packages|promo|discount)\b/.test(q)) return "price";
  if (/\b(what is|what are|what does|how does|how it works|explain|tell me (?:more|about)|more details|paano gumagana|ano ang)\b|^(?:details?|more|tell me more)$/.test(q)) return "details";
  if (/\b(do you (?:have|offer)|do they (?:have|offer)|is (?:there|it) (?:available|offered)|available ba|meron ba|may (?:kayo|ba)|may\b.{0,60}\bba\b|nag ooffer|nag offer)\b/.test(q) || q.split(" ").length <= 4) return "availability";
  return "details";
}

const priceParts = (value: string) => value.split(";").map((part) => part.trim()).filter(Boolean);

export function buildTreatmentPriceBlock(treatment: Pick<TreatmentKnowledge, "price" | "priceLabel" | "packagePrice">): string {
  const lines = [
    `**${treatment.priceLabel}**`,
    ...priceParts(treatment.price).map((price) => `- ${price}`),
  ];

  if (treatment.packagePrice) {
    const packageDetails = parseTreatmentPackage(treatment.packagePrice);
    lines.push("", `**${packageDetails.chatLabel}**`, ...priceParts(packageDetails.amount).map((price) => `- ${price}`));
  }

  return lines.join("\n");
}

