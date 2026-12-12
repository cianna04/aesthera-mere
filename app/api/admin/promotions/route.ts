import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import type { PromoCard } from "@/types/promo";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const categories = new Set(["launch", "facials", "laser", "wellness", "injectables", "contour"]);
const bucket = "promotion-images";

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function validPromo(value: unknown): value is PromoCard {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const promo = value as Record<string, unknown>;
  return typeof promo.id === "string" && /^[a-z0-9][a-z0-9-]{1,99}$/.test(promo.id) &&
    typeof promo.title === "string" && promo.title.trim().length > 0 && promo.title.length <= 180 &&
    categories.has(promo.category as string) &&
    typeof promo.categoryLabel === "string" && promo.categoryLabel.trim().length > 0 &&
    typeof promo.badge === "string" && promo.badge.trim().length > 0 &&
    typeof promo.subtitle === "string" &&
    typeof promo.description === "string" &&
    Array.isArray(promo.inclusions) && promo.inclusions.every((item) => typeof item === "string") &&
    typeof promo.image === "string" && promo.image.length > 0 &&
    (promo.promoPrice === undefined || typeof promo.promoPrice === "number" && Number.isFinite(promo.promoPrice) && promo.promoPrice >= 0) &&
    (promo.regularPrice === undefined || typeof promo.regularPrice === "number" && Number.isFinite(promo.regularPrice) && promo.regularPrice >= 0) &&
    (promo.validUntil === undefined || typeof promo.validUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(promo.validUntil));
}

function decodeImage(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > 5 * 1024 * 1024) return null;
  const mime = match[1];
  const valid = mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) :
    mime === "image/jpeg" ? bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")) :
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return valid ? { bytes, mime, extension: mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp" } : null;
}

export async function POST(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Promotion editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 8 * 1024 * 1024) return fail("Promotion is too large.", 413);
  try {
    const body = await request.text();
    if (body.length > 8 * 1024 * 1024) return fail("Promotion is too large.", 413);
    const { promo: submitted }: { promo: unknown } = JSON.parse(body);
    if (!validPromo(submitted)) return fail("Invalid promotion details.", 400);
    const db = database();
    if (!db) return fail("Supabase is not configured.", 503);
    const promo = { ...submitted };
    const image = promo.image;
    const imageBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/`;
    if (image.startsWith("data:")) {
      const decoded = decodeImage(image);
      if (!decoded) return fail("Choose a JPG, PNG, or WebP image under 5 MB.", 400);
      const path = `${promo.id}/${crypto.randomUUID()}.${decoded.extension}`;
      const { error } = await db.storage.from(bucket).upload(path, decoded.bytes, { contentType: decoded.mime, upsert: false });
      if (error) return fail("Unable to upload the promotion image.", 503);
      promo.image = db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    } else if (!image.startsWith("/images/promotions/") && !image.startsWith(imageBase)) {
      return fail("Promotion image must be a website image or an uploaded promotion image.", 400);
    }

    const { data: existing, error: readError } = await db.from("promotions").select("id").eq("id", promo.id).maybeSingle();
    if (readError) return fail("Unable to check the promotion.", 503);
    if (existing) {
      const { data, error } = await db.from("promotions").update({ content: promo, updated_at: new Date().toISOString() })
        .eq("id", promo.id).eq("is_published", true).select("id").maybeSingle();
      if (error) return fail("Unable to save the promotion.", 503);
      if (!data) return fail("Promotion is no longer available.", 404);
    } else {
      const { data: last, error: orderError } = await db.from("promotions").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
      if (orderError) return fail("Unable to save the promotion.", 503);
      const { error } = await db.from("promotions").insert({ id: promo.id, content: promo, sort_order: (last?.sort_order ?? 0) + 1 });
      if (error) return fail("Unable to save the promotion.", 503);
    }
    revalidateTag("promotions", { expire: 0 });
    await recordServerAudit(request, db, existing ? "promotion.updated" : "promotion.created", "promotion", promo.id);
    return Response.json({ promo }, { headers });
  } catch {
    return fail("Unable to save the promotion.", 503);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Promotion editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  try {
    const { id }: { id: unknown } = await request.json();
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{1,99}$/.test(id)) return fail("Invalid promotion ID.", 400);
    const db = database();
    if (!db) return fail("Supabase is not configured.", 503);
    const { data, error } = await db.from("promotions").update({ is_published: false, updated_at: new Date().toISOString() })
      .eq("id", id).eq("is_published", true).select("id").maybeSingle();
    if (error) return fail("Unable to remove the promotion.", 503);
    if (!data) return fail("Promotion not found.", 404);
    revalidateTag("promotions", { expire: 0 });
    await recordServerAudit(request, db, "promotion.unpublished", "promotion", id);
    return Response.json({ removed: id }, { headers });
  } catch {
    return fail("Unable to remove the promotion.", 503);
  }
}
