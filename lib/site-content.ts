import "server-only";

import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import type { ContentEntry } from "@/types/content";
import { withAboutDefaults } from "@/lib/about-content";

export const siteContentColumns = "id,category,title,body,status,faq_category,sort_order,updated_at";

export type SiteContentRow = {
  id: string;
  category: ContentEntry["category"];
  title: string;
  body: string;
  status: ContentEntry["status"];
  faq_category: ContentEntry["faqCategory"] | null;
  sort_order: number;
  updated_at: string;
};

export function asContentEntry(row: SiteContentRow): ContentEntry {
  return {
    id: row.id, category: row.category, title: row.title, body: row.body,
    status: row.status, updatedAt: row.updated_at,
    ...(row.faq_category ? { faqCategory: row.faq_category } : {}),
  };
}

export async function getContentEntries(): Promise<ContentEntry[]> {
  await io();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase website content configuration is missing.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.from("site_content").select(siteContentColumns)
    .eq("is_active", true).order("sort_order").order("id");
  if (error) throw new Error(`Unable to load website content: ${error.code || error.message}`);
  return withAboutDefaults((data as SiteContentRow[]).map(asContentEntry));
}

export function publishedContent(entries: ContentEntry[], id: string): ContentEntry {
  const entry = entries.find((item) => item.id === id && item.status === "published");
  if (!entry) throw new Error(`Published website content is missing: ${id}`);
  return entry;
}
