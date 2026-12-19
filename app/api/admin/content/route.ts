import { createClient } from "@supabase/supabase-js";
import seed from "@/data/content-seed.json";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import { asContentEntry, siteContentColumns, type SiteContentRow } from "@/lib/site-content";
import { FAQ_CATEGORIES } from "@/app/faq/faqData";
import { parseClinicSettingChanges } from "@/lib/clinic-settings";
import type { ContentEntry } from "@/types/content";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const idPattern = /^[a-z0-9][a-z0-9-]{1,99}$/;
const fixed = new Map(seed.filter((item) => item.category !== "FAQ").map((item) => [item.id, item.category]));

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function validContent(value: unknown): value is Omit<ContentEntry, "id" | "updatedAt"> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (item.category === "About Us" || item.category === "FAQ" || item.category === "Contact Details" || item.category === "Clinic Hours") &&
    typeof item.title === "string" && item.title.trim().length > 0 && item.title.length <= 180 &&
    typeof item.body === "string" && item.body.trim().length > 0 && item.body.length <= 10000 &&
    (item.status === "published" || item.status === "draft") &&
    (item.category === "FAQ" ? FAQ_CATEGORIES.includes(item.faqCategory as typeof FAQ_CATEGORIES[number]) : item.faqCategory === undefined);
}

function validUrl(value: string) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export async function POST(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Content editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 12000) return fail("Content is too large.", 413);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const body = await request.text();
    if (body.length > 12000) return fail("Content is too large.", 413);
    const submitted: { id?: unknown; content?: unknown } = JSON.parse(body);
    if (!validContent(submitted.content)) return fail("Invalid content details.", 400);
    if (submitted.id !== undefined && (typeof submitted.id !== "string" || !idPattern.test(submitted.id))) return fail("Invalid content ID.", 400);
    const item = submitted.content;
    if (item.category === "About Us") return fail("Use the About Us editor to save this page.", 400);
    const editing = typeof submitted.id === "string";
    const id = editing ? submitted.id as string : `faq-${crypto.randomUUID()}`;
    if (!editing && item.category !== "FAQ") return fail("Only FAQ entries can be added.", 400);
    if (editing && fixed.has(id) && (item.category !== fixed.get(id) || item.status !== "published")) return fail("This website section must stay published.", 400);
    if (editing && !fixed.has(id) && item.category !== "FAQ") return fail("Only FAQ entries can change category.", 400);
    if (id.startsWith("contact-") && id !== "contact-address" && id !== "contact-phone" && !validUrl(item.body.trim())) return fail("Enter a valid HTTPS social link.", 400);
    if (id === "contact-phone" && !/^\+?[\d\s()\-]{7,30}$/.test(item.body.trim())) return fail("Enter a valid phone number.", 400);
    const values = {
      category: item.category, title: item.title.trim(), body: item.body.trim(), status: item.status,
      faq_category: item.category === "FAQ" ? item.faqCategory : null,
      updated_at: new Date().toISOString(),
    };
    if (editing) {
      const { data, error } = await db.from("site_content").update(values).eq("id", id).eq("is_active", true)
        .select(siteContentColumns).maybeSingle();
      if (error) return fail("Unable to save the content.", 503);
      if (!data) return fail("Content entry no longer exists.", 404);
      await recordServerAudit(request, db, "content.updated", "site_content", id);
      return Response.json({ content: asContentEntry(data as SiteContentRow) }, { headers });
    }
    const { data: last, error: orderError } = await db.from("site_content").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    if (orderError) return fail("Unable to save the content.", 503);
    const { data, error } = await db.from("site_content").insert({ id, ...values, sort_order: (last?.sort_order ?? -1) + 1, is_active: true })
      .select(siteContentColumns).single();
    if (error) return fail("Unable to save the content.", 503);
    await recordServerAudit(request, db, "content.created", "site_content", id);
    return Response.json({ content: asContentEntry(data as SiteContentRow) }, { headers });
  } catch {
    return fail("Unable to save the content.", 503);
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Content editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 8000) return fail("Settings are too large.", 413);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const body = await request.text();
    if (body.length > 8000) return fail("Settings are too large.", 413);
    const changes = parseClinicSettingChanges(JSON.parse(body));
    if (!changes) return fail("Invalid clinic settings.", 400);
    const ids = Object.keys(changes);
    const { data: existing, error: readError } = await db.from("site_content")
      .select(siteContentColumns).in("id", ids).eq("is_active", true);
    if (readError) return fail("Unable to load clinic settings.", 503);
    if (!existing || existing.length !== ids.length || existing.some((row) =>
      fixed.get(row.id) !== row.category || row.status !== "published")) {
      return fail("A published clinic setting is missing.", 409);
    }
    const updatedAt = new Date().toISOString();
    const rows = existing.map((row) => ({
      ...row, body: changes[row.id as keyof typeof changes], updated_at: updatedAt,
    }));
    const { data, error } = await db.from("site_content").upsert(rows, { onConflict: "id" })
      .select(siteContentColumns);
    if (error || !data || data.length !== ids.length) return fail("Unable to save clinic settings.", 503);
    for (const id of ids) await recordServerAudit(request, db, "setting.updated", "site_content", id);
    return Response.json({ content: (data as SiteContentRow[]).map(asContentEntry) }, { headers });
  } catch { return fail("Unable to save clinic settings.", 503); }
}

export async function DELETE(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Content editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const { id }: { id: unknown } = await request.json();
    if (typeof id !== "string" || !idPattern.test(id)) return fail("Invalid content ID.", 400);
    if (!id.startsWith("faq-") || fixed.has(id)) return fail("This website section cannot be removed.", 400);
    const { data, error } = await db.from("site_content")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id).eq("category", "FAQ").eq("is_active", true).select("id").maybeSingle();
    if (error) return fail("Unable to remove the FAQ.", 503);
    if (!data) return fail("FAQ not found.", 404);
    await recordServerAudit(request, db, "content.removed", "site_content", id);
    return Response.json({ removed: id }, { headers });
  } catch { return fail("Unable to remove the FAQ.", 503); }
}
