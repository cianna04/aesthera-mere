import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import type { MenuCategory } from "@/app/promos/holidayMenu";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const categoryIds = ["facials", "drips", "laser", "injectables", "contouring", "renewal"];
const slug = /^[a-z0-9][a-z0-9-]{0,99}$/;
const text = (value: unknown, max = 180) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const optionalText = (value: unknown, max = 500) => value === undefined || (typeof value === "string" && value.length <= max);
const price = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10_000_000;

function validMenu(value: unknown): value is MenuCategory[] {
  if (!Array.isArray(value) || value.length !== categoryIds.length) return false;
  const ids = new Set<string>();
  const collectionIds = new Set<string>();
  for (const category of value) {
    if (!category || typeof category !== "object" || !categoryIds.includes(category.id) || ids.has(category.id) || !text(category.label) || !Array.isArray(category.collections) || category.collections.length < 1 || category.collections.length > 30) return false;
    ids.add(category.id);
    for (const collection of category.collections) {
      if (!collection || typeof collection !== "object" || typeof collection.id !== "string" || !slug.test(collection.id) || collectionIds.has(collection.id) || !text(collection.title) || !text(collection.eyebrow) || !optionalText(collection.description) || !optionalText(collection.singleLabel) || !optionalText(collection.offerLabel) || !Array.isArray(collection.rows) || collection.rows.length < 1 || collection.rows.length > 100) return false;
      collectionIds.add(collection.id);
      for (const row of collection.rows) {
        if (!row || typeof row !== "object" || !text(row.name) || !price(row.singlePrice) || !price(row.offerPrice) || typeof row.includedSessions !== "number" || !Number.isInteger(row.includedSessions) || row.includedSessions < 1 || row.includedSessions > 100 || !optionalText(row.detail) || !optionalText(row.pricePrefix, 50)) return false;
      }
    }
  }
  return true;
}

export async function POST(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Package editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 500_000) return fail("Package data is too large.", 413);
  try {
    const body = await request.text();
    if (body.length > 500_000) return fail("Package data is too large.", 413);
    const { menu }: { menu: unknown } = JSON.parse(body);
    if (!validMenu(menu)) return fail("Check package names, session counts, and prices.", 400);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) return fail("Supabase is not configured.", 503);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from("promotion_packages")
      .update({ menu, updated_at: new Date().toISOString() }).eq("id", "main").select("id").maybeSingle();
    if (error || !data) return fail("Unable to save packages.", 503);
    revalidateTag("promotions", { expire: 0 });
    await recordServerAudit(request, db, "packages.updated", "promotion_packages", "main");
    return Response.json({ menu }, { headers });
  } catch {
    return fail("Unable to save packages.", 503);
  }
}
