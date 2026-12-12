import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { treatmentCategories } from "@/data/treatments";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import type { ManagedTreatment } from "@/types/managed-treatment";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const slugPattern = /^[a-z0-9][a-z0-9-]{0,99}$/;
const bucket = "treatment-images";

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

function validTreatment(value: unknown): value is ManagedTreatment {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const category = treatmentCategories.find((entry) => entry.slug === item.categorySlug);
  const group = category?.groups.find((entry) => entry.slug === item.groupSlug);
  const text = (key: string, max = 2000) => typeof item[key] === "string" && (item[key] as string).length <= max;
  const optionalText = (key: string, max = 2000) => item[key] === undefined || text(key, max);
  return typeof item.id === "string" && slugPattern.test(item.id) &&
    typeof item.slug === "string" && slugPattern.test(item.slug) &&
    typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 180 &&
    !!category && !!group && item.categoryName === category.name && item.groupName === group.title &&
    text("description", 6000) && optionalText("cardDescription") && text("price", 200) &&
    optionalText("packagePrice", 200) && optionalText("priceNote", 500) && text("image", 8_000_000) &&
    (item.imageAvailable === false || !!item.image) &&
    ["Per session", "Starting price", "Package", "Price"].includes(item.priceLabel as string) &&
    (item.collection === undefined || ["Premium Facial Selections", "Elite Facial Selections"].includes(item.collection as string)) &&
    (item.imageAvailable === undefined || typeof item.imageAvailable === "boolean") &&
    Array.isArray(item.benefits) && item.benefits.length <= 30 && item.benefits.every((entry) => typeof entry === "string" && entry.length <= 300) &&
    text("duration", 300) && text("sessions", 300) && text("downtime", 300) &&
    typeof item.isAvailable === "boolean" && typeof item.sortOrder === "number" && Number.isInteger(item.sortOrder) && item.sortOrder >= 0 && item.sortOrder <= 100_000;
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
  if (!(await isAdminEditorRequest(request))) return fail("Treatment editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 8 * 1024 * 1024) return fail("Treatment is too large.", 413);
  try {
    const body = await request.text();
    if (body.length > 8 * 1024 * 1024) return fail("Treatment is too large.", 413);
    const submitted: unknown = JSON.parse(body).treatment;
    if (!validTreatment(submitted)) return fail("Check treatment details and collection.", 400);
    if (submitted.isAvailable && !submitted.price.trim()) return fail("Enter a price before making this treatment available.", 400);
    const db = database();
    if (!db) return fail("Supabase is not configured.", 503);
    const item = { ...submitted };
    const { data: existing, error: readError } = await db.from("treatments").select("id").eq("id", item.id).maybeSingle();
    if (readError) return fail("Unable to check the treatment.", 503);
    const { data: duplicate, error: duplicateError } = await db.from("treatments").select("id")
      .eq("is_deleted", false).eq("content->>categorySlug", item.categorySlug)
      .eq("content->>groupSlug", item.groupSlug).eq("content->>slug", item.slug)
      .neq("id", item.id).limit(1).maybeSingle();
    if (duplicateError) return fail("Unable to check the treatment path.", 503);
    if (duplicate) return fail("Another treatment already uses this category, collection, and slug.", 409);
    const imageBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/`;
    let uploadedPath: string | null = null;
    if (item.image.startsWith("data:")) {
      const decoded = decodeImage(item.image);
      if (!decoded) return fail("Choose a JPG, PNG, or WebP image under 5 MB.", 400);
      const path = `${item.id}/${crypto.randomUUID()}.${decoded.extension}`;
      const { error } = await db.storage.from(bucket).upload(path, decoded.bytes, { contentType: decoded.mime, upsert: false });
      if (error) return fail("Unable to upload the treatment image.", 503);
      uploadedPath = path;
      item.image = db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    } else if (item.image && !item.image.startsWith("/images/treatments/") && !item.image.startsWith(imageBase)) {
      return fail("Treatment image must be a website image or uploaded treatment image.", 400);
    }
    const { id, isAvailable, sortOrder } = item;
    const content = Object.fromEntries(Object.entries(item).filter(([key]) => !["id", "isAvailable", "sortOrder", "createdAt", "updatedAt"].includes(key)));
    const values = { content, is_available: isAvailable, sort_order: sortOrder, is_deleted: false, updated_at: new Date().toISOString() };
    const result = existing
      ? await db.from("treatments").update(values).eq("id", id).select("created_at,updated_at").single()
      : await db.from("treatments").insert({ id, ...values }).select("created_at,updated_at").single();
    if (result.error) {
      if (uploadedPath) await db.storage.from(bucket).remove([uploadedPath]);
      return fail(result.error.code === "23505" ? "Another treatment already uses this public path." : "Unable to save the treatment.", result.error.code === "23505" ? 409 : 503);
    }
    revalidateTag("treatments", { expire: 0 });
    await recordServerAudit(request, db, "treatment.updated", "treatment", item.id);
    return Response.json({ treatment: { ...item, createdAt: result.data.created_at, updatedAt: result.data.updated_at } }, { headers });
  } catch {
    return fail("Unable to save the treatment.", 503);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Treatment editing is not allowed from this origin.", 403);
  try {
    const { id }: { id: unknown } = await request.json();
    if (typeof id !== "string" || !slugPattern.test(id)) return fail("Invalid treatment ID.", 400);
    const db = database();
    if (!db) return fail("Supabase is not configured.", 503);
    const { data, error } = await db.from("treatments").update({ is_deleted: true, updated_at: new Date().toISOString() })
      .eq("id", id).eq("is_deleted", false).select("id").maybeSingle();
    if (error) return fail("Unable to remove the treatment.", 503);
    if (!data) return fail("Treatment not found.", 404);
    revalidateTag("treatments", { expire: 0 });
    await recordServerAudit(request, db, "treatment.unpublished", "treatment", id);
    return Response.json({ removed: id }, { headers });
  } catch {
    return fail("Unable to remove the treatment.", 503);
  }
}
