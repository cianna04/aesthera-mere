import { createClient } from "@supabase/supabase-js";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { aboutDefaults, aboutImageMaxBytes, parseAboutChanges } from "@/lib/about-content";
import { asContentEntry, siteContentColumns, type SiteContentRow } from "@/lib/site-content";
import { recordServerAudit } from "@/lib/server-audit";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const maxRequestBytes = 4_400_000;

function decodeImage(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > aboutImageMaxBytes) return null;
  const mime = match[1];
  const valid = mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) :
    mime === "image/jpeg" ? bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")) :
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return valid ? { bytes, mime, extension: mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp" } : null;
}

export async function PUT(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("About Us editing is not allowed.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > maxRequestBytes) return fail("Content is too large.", 413);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return fail("Website content is not configured.", 503);
  let changes;
  const images: { id: string; image: NonNullable<ReturnType<typeof decodeImage>> }[] = [];
  try {
    const text = await request.text();
    if (Buffer.byteLength(text) > maxRequestBytes) return fail("Content is too large.", 413);
    const input = JSON.parse(text);
    changes = parseAboutChanges(input.entries, url);
    if (input.images !== undefined) {
      if (!input.images || typeof input.images !== "object" || Array.isArray(input.images) || Object.keys(input.images).length > 3) return fail("Invalid image upload.", 400);
      for (const [id, value] of Object.entries(input.images)) {
        if (!/^about-image-[1-3]$/.test(id) || !changes?.some((entry) => entry.id === id)) return fail("Invalid image slot.", 400);
        const image = decodeImage(value);
        if (!image) return fail("Choose a JPG, PNG, or WebP image up to 1 MB.", 400);
        images.push({ id, image });
      }
    }
  } catch { return fail("Invalid About Us content.", 400); }
  if (!changes) return fail("Check the required fields and image or button URLs.", 400);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const uploaded: string[] = [];
  let committed = false;
  try {
    for (const { id, image } of images) {
      const path = `about/uploads/${crypto.randomUUID()}.${image.extension}`;
      const { error } = await db.storage.from("site-images").upload(path, image.bytes, { contentType: image.mime, upsert: false });
      if (error) return fail("Unable to upload the photo. Your changes are still in the editor.", 503);
      uploaded.push(path);
      changes.find((entry) => entry.id === id)!.body = db.storage.from("site-images").getPublicUrl(path).data.publicUrl;
    }
    const updatedAt = new Date().toISOString();
    const rows = changes.map((entry) => ({
      id: entry.id, title: entry.title, body: entry.body, category: "About Us", status: "published",
      faq_category: null, is_active: true, updated_at: updatedAt,
      sort_order: aboutDefaults.findIndex((item) => item.id === entry.id),
    }));
    const { data, error } = await db.from("site_content").upsert(rows, { onConflict: "id" }).select(siteContentColumns);
    if (error || !data || data.length !== rows.length) return fail("Unable to save About Us. Your changes are still in the editor.", 503);
    committed = true;
    for (const row of rows) await recordServerAudit(request, db, "content.updated", "site_content", row.id);
    return Response.json({ content: (data as SiteContentRow[]).map(asContentEntry) }, { headers });
  } catch { return fail("Unable to save About Us. Please try again.", 503); }
  finally {
    if (!committed && uploaded.length) {
      try { await db.storage.from("site-images").remove(uploaded); } catch { /* Keep the original save error. */ }
    }
  }
}
