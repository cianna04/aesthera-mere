import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import { isHomepageHeroSettings } from "@/data/homepage-hero";
import type { HomepageHeroSettings } from "@/types/homepage-hero";

const bucket = "homepage-images";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const maxImageBytes = 2 * 1024 * 1024;

function decodeImage(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > maxImageBytes) return null;
  const mime = match[1];
  const valid = mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) :
    mime === "image/jpeg" ? bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")) :
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return valid ? { bytes, mime, extension: mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp" } : null;
}

export async function POST(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Homepage editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 3_000_000) return fail("Image is too large.", 413);

  try {
    const body = await request.text();
    if (body.length > 3_000_000) return fail("Image is too large.", 413);
    const input: unknown = JSON.parse(body);
    if (!input || typeof input !== "object" || Array.isArray(input)) return fail("Invalid homepage image change.", 400);
    const change = input as Record<string, unknown>;
    const kind = change.kind;
    const index = change.index;
    if ((kind !== "desktop" && kind !== "mobile") || typeof index !== "number" || !Number.isInteger(index)) {
      return fail("Invalid image slot.", 400);
    }
    if (change.action !== "replace" && change.action !== "move" && change.action !== "reorder" && change.action !== "add" && change.action !== "remove") {
      return fail("Invalid homepage image change.", 400);
    }
    if ((change.action === "replace" || change.action === "add") && typeof change.image !== "string") {
      return fail("Choose an image first.", 400);
    }
    if (change.action === "move" && change.direction !== -1 && change.direction !== 1) return fail("Invalid slide order.", 400);
    if (change.action === "reorder" && (typeof change.targetIndex !== "number" || !Number.isInteger(change.targetIndex))) {
      return fail("Invalid slide order.", 400);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) return fail("Supabase is not configured.", 503);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: current, error: readError } = await db.from("homepage_hero")
      .select("settings,updated_at").eq("id", "main").single();
    if (readError || !current || !isHomepageHeroSettings(current.settings)) {
      return fail("Homepage images are not set up in Supabase yet.", 503);
    }
    const settings: HomepageHeroSettings = {
      desktop: current.settings.desktop.map((slide) => ({ ...slide })),
      mobile: current.settings.mobile.map((slide) => ({ ...slide })),
    };
    const slides = settings[kind];
    if (change.action === "add" ? (index !== slides.length || slides.length >= 30) : (index < 0 || index >= slides.length)) {
      return fail("Invalid image slot.", 400);
    }

    let uploadedPath = "";
    if (change.action === "replace" || change.action === "add") {
      const image = decodeImage(change.image as string);
      if (!image) return fail("Choose a JPG, PNG, or WebP image under 2 MB.", 400);
      uploadedPath = `${kind}/${crypto.randomUUID()}.${image.extension}`;
      const { error } = await db.storage.from(bucket).upload(uploadedPath, image.bytes, {
        contentType: image.mime, upsert: false,
      });
      if (error) return fail("Unable to upload the homepage image.", 503);
      const src = db.storage.from(bucket).getPublicUrl(uploadedPath).data.publicUrl;
      if (change.action === "add") slides.push({ src, position: "center center" });
      else slides[index].src = src;
    } else if (change.action === "move") {
      const target = index + (change.direction as number);
      if (target < 0 || target >= slides.length) return fail("Invalid slide order.", 400);
      [slides[index], slides[target]] = [slides[target], slides[index]];
    } else if (change.action === "reorder") {
      const target = change.targetIndex as number;
      if (target < 0 || target >= slides.length || target === index) return fail("Invalid slide order.", 400);
      const [slide] = slides.splice(index, 1);
      slides.splice(target, 0, slide);
    } else {
      if (slides.length === 1) return fail("Keep at least one picture in the slideshow.", 400);
      slides.splice(index, 1);
    }

    const { data: updated, error: updateError } = await db.from("homepage_hero")
      .update({ settings, updated_at: new Date().toISOString() })
      .eq("id", "main").eq("updated_at", current.updated_at)
      .select("settings").maybeSingle();
    if (updateError || !updated) {
      if (uploadedPath) await db.storage.from(bucket).remove([uploadedPath]);
      return fail(updateError ? "Unable to save homepage images." : "Homepage images changed. Refresh and try again.", updateError ? 503 : 409);
    }
    revalidateTag("homepage-hero", { expire: 0 });
    await recordServerAudit(request, db, "homepage.updated", "homepage_hero", "main");
    return Response.json({ settings: updated.settings }, { headers });
  } catch {
    return fail("Unable to save homepage images.", 503);
  }
}
