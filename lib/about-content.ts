import seed from "@/data/content-seed.json";
import type { ContentEntry } from "@/types/content";

export type AboutField = { id: string; label: string; titleLabel?: string; bodyLabel: string; hint?: string; kind?: "image" | "link" };
export type AboutSection = { id: string; label: string; description: string; fields: AboutField[] };
export const aboutImageMaxBytes = 1024 * 1024;
export const aboutSections: AboutSection[] = [
  { id: "hero", label: "Hero", description: "The large headline and introduction at the top of the About Us page.", fields: [
    { id: "about-hero", label: "Hero heading", titleLabel: "Main heading", bodyLabel: "Italic heading", hint: "The italic heading appears on a new line in green." },
    { id: "about-intro", label: "Introduction", bodyLabel: "Introduction paragraph" },
  ] },
  { id: "story", label: "Our Story", description: "The dark green section below the hero, including the company information card.", fields: [
    { id: "about-story-label", label: "Section label", bodyLabel: "Small label above the story heading" },
    { id: "about-story", label: "Clinic story", titleLabel: "Story heading", bodyLabel: "Story paragraphs", hint: "Leave a blank line between paragraphs." },
    { id: "about-founded", label: "Founded", titleLabel: "Year label", bodyLabel: "Year founded" },
    { id: "about-company", label: "Parent company", titleLabel: "Company label", bodyLabel: "Company name" },
  ] },
  { id: "philosophy", label: "Philosophy & Values", description: "The pale green section with the italic headline, quotation, and five value cards.", fields: [
    { id: "about-philosophy-label", label: "Section label", bodyLabel: "Small label above the philosophy heading" },
    { id: "about-philosophy", label: "Philosophy heading", titleLabel: "Main heading", bodyLabel: "Italic heading" },
    { id: "about-quote", label: "Quotation", bodyLabel: "Philosophy quotation", hint: "Include quotation marks if you want them displayed." },
    ...Array.from({ length: 5 }, (_, i) => ({ id: `about-value-${i + 1}`, label: `Value card ${i + 1}`, titleLabel: "Value name", bodyLabel: "Value description" })),
  ] },
  { id: "mission", label: "Mission & Vision", description: "The two statements below the value cards.", fields: [
    { id: "about-mission", label: "Mission", titleLabel: "Mission heading", bodyLabel: "Mission statement" },
    { id: "about-vision", label: "Vision", titleLabel: "Vision heading", bodyLabel: "Vision statement" },
  ] },
  { id: "clinic", label: "Clinic Photos", description: "The clinic gallery: one large photo on the left and two smaller photos on the right.", fields: [
    { id: "about-facility", label: "Gallery heading", titleLabel: "Small section label", bodyLabel: "Gallery heading" },
    ...Array.from({ length: 3 }, (_, i): AboutField => ({ id: `about-image-${i + 1}`, label: ["Large left photo", "Top right photo", "Bottom right photo"][i], titleLabel: "Image description (accessibility)", bodyLabel: "Upload image", kind: "image", hint: "Choose a JPG, PNG, or WebP image up to 1 MB. Your new photo is published only when you save." })),
    { id: "about-visit", label: "Visit button", titleLabel: "Button text", bodyLabel: "Button destination", kind: "link" },
  ] },
  { id: "credentials", label: "Credentials & Partners", description: "The two cards at the bottom of the page, with their contact buttons.", fields: [
    { id: "about-credentials-label", label: "Credentials label", bodyLabel: "Small label above credentials" },
    { id: "about-credentials", label: "Credentials card", titleLabel: "Card heading", bodyLabel: "Card description" },
    { id: "about-verification", label: "Verification button", titleLabel: "Button text", bodyLabel: "Button destination", kind: "link", hint: "Use the clinic phone number from Contact Details, or turn this off to enter a custom destination." },
    { id: "about-partners-label", label: "Partners label", bodyLabel: "Small label above partners" },
    { id: "about-partners", label: "Partners card", titleLabel: "Card heading", bodyLabel: "Card description" },
    { id: "about-coverage", label: "Coverage button", titleLabel: "Button text", bodyLabel: "Button destination", kind: "link" },
  ] },
  { id: "seo", label: "Search Appearance", description: "The title and description used for browser tabs and search results.", fields: [
    { id: "about-seo", label: "Search appearance", titleLabel: "Page title", bodyLabel: "Search description" },
  ] },
  { id: "homepage", label: "Homepage About", description: "These fields appear only in the About section of the homepage, not on the About Us page.", fields: [
    { id: "about-home-heading", label: "Homepage heading", bodyLabel: "Homepage About heading" },
    { id: "about-home-body", label: "Homepage description", bodyLabel: "Homepage About description" },
  ] },
];

export const aboutDefaults = seed.filter((entry) => entry.category === "About Us") as ContentEntry[];
export const aboutFields = new Map(aboutSections.flatMap((section) => section.fields.map((field) => [field.id, field] as const)));

/** New fields are editable immediately on existing installations; saved rows always win. */
export function withAboutDefaults(entries: ContentEntry[]): ContentEntry[] {
  const ids = new Set(entries.map((entry) => entry.id));
  return [...entries, ...aboutDefaults.filter((entry) => !ids.has(entry.id))];
}

export function validAboutDestination(value: string, image = false, supabaseUrl?: string) {
  if (image) {
    if (/^\/images\/[a-zA-Z0-9_./%-]+$/.test(value) && !value.includes("..")) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && !!supabaseUrl &&
        url.origin === new URL(supabaseUrl).origin && url.pathname.startsWith("/storage/v1/object/public/site-images/");
    } catch { return false; }
  }
  if (/^\/(?!\/)[^\\\s]*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return !url.username && !url.password && ["https:", "tel:", "mailto:"].includes(url.protocol);
  } catch { return false; }
}

export function parseAboutChanges(value: unknown, supabaseUrl?: string): ContentEntry[] | null {
  if (!Array.isArray(value) || !value.length || value.length > aboutFields.size) return null;
  const ids = new Set<string>();
  const changes: ContentEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || ids.has(item.id)) return null;
    const field = aboutFields.get(item.id);
    if (!field || typeof item.title !== "string" || !item.title.trim() || item.title.length > 180 ||
      typeof item.body !== "string" || !item.body.trim() || item.body.length > 10000) return null;
    const body = item.body.trim();
    if (field.kind && !(item.id === "about-verification" && body === "clinic-phone") &&
      !validAboutDestination(body, field.kind === "image", supabaseUrl)) return null;
    ids.add(item.id);
    changes.push({ id: item.id, title: item.title.trim(), body, category: "About Us", status: "published", updatedAt: "" });
  }
  return changes;
}
