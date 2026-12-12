import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import type { PromoCampaignSettings } from "@/types/promo";

const bucket = "promotion-images";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });

function validCampaign(value: unknown): value is PromoCampaignSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const campaign = value as Record<string, unknown>;
  return ["eyebrow", "headlineLine1", "headlineLine2", "description", "heroImageAlt"].every((key) =>
    typeof campaign[key] === "string" && campaign[key].trim().length > 0 && campaign[key].length <= 500
  ) && typeof campaign.heroImage === "string" && campaign.heroImage.length > 0;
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
  if (!(await isAdminEditorRequest(request))) return fail("Campaign editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 8 * 1024 * 1024) return fail("Campaign is too large.", 413);
  try {
    const body = await request.text();
    if (body.length > 8 * 1024 * 1024) return fail("Campaign is too large.", 413);
    const { campaign: submitted }: { campaign: unknown } = JSON.parse(body);
    if (!validCampaign(submitted)) return fail("Enter the campaign text and image.", 400);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) return fail("Supabase is not configured.", 503);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const campaign = { ...submitted };
    const imageBase = `${url.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/`;
    if (campaign.heroImage.startsWith("data:")) {
      const decoded = decodeImage(campaign.heroImage);
      if (!decoded) return fail("Choose a JPG, PNG, or WebP image under 5 MB.", 400);
      const path = `campaign/${crypto.randomUUID()}.${decoded.extension}`;
      const { error } = await db.storage.from(bucket).upload(path, decoded.bytes, { contentType: decoded.mime, upsert: false });
      if (error) return fail("Unable to upload the campaign image.", 503);
      campaign.heroImage = db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    } else if (!campaign.heroImage.startsWith("/images/promotions/") && !campaign.heroImage.startsWith(imageBase)) {
      return fail("Campaign image must be a website image or an uploaded promotion image.", 400);
    }
    const { data, error } = await db.from("promotion_campaign")
      .update({ settings: campaign, updated_at: new Date().toISOString() }).eq("id", "main").select("id").maybeSingle();
    if (error || !data) return fail("Unable to save the campaign.", 503);
    revalidateTag("promotions", { expire: 0 });
    await recordServerAudit(request, db, "campaign.updated", "promotion_campaign", "main");
    return Response.json({ campaign }, { headers });
  } catch {
    return fail("Unable to save the campaign.", 503);
  }
}
