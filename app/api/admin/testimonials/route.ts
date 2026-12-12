import { createClient } from "@supabase/supabase-js";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import { asTestimonial, testimonialColumns, type TestimonialRow } from "@/lib/testimonials";
import type { TestimonialRecord } from "@/types/testimonial";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const idPattern = /^[a-z0-9][a-z0-9-]{1,99}$/;

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type TestimonialInput = Omit<TestimonialRecord, "id">;
function validTestimonial(value: unknown): value is TestimonialInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return typeof record.quote === "string" && record.quote.trim().length > 0 && record.quote.length <= 5000 &&
    typeof record.name === "string" && record.name.trim().length > 0 && record.name.length <= 180 &&
    typeof record.detail === "string" && record.detail.length <= 300 &&
    (record.rating === undefined || Number.isInteger(record.rating) && Number(record.rating) >= 1 && Number(record.rating) <= 5) &&
    (record.status === "pending" || record.status === "approved" || record.status === "hidden") &&
    typeof record.isFeatured === "boolean";
}

export async function POST(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Testimonial editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 10000) return fail("Testimonial is too large.", 413);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const body = await request.text();
    if (body.length > 10000) return fail("Testimonial is too large.", 413);
    const submitted: { id?: unknown; testimonial?: unknown } = JSON.parse(body);
    if (!validTestimonial(submitted.testimonial)) return fail("Invalid testimonial details.", 400);
    if (submitted.id !== undefined && (typeof submitted.id !== "string" || !idPattern.test(submitted.id))) return fail("Invalid testimonial ID.", 400);
    const editing = typeof submitted.id === "string";
    const id = editing ? submitted.id as string : `testimonial-${crypto.randomUUID()}`;
    const item = submitted.testimonial;
    if (!editing && item.status === "approved") return fail("Save the testimonial for review before publication.", 409);
    if (item.status === "approved") {
      const { data: previous, error: previousError } = await db.from("testimonials")
        .select("name,quote,status").eq("id", id).maybeSingle();
      if (previousError || !previous) return fail("Testimonial no longer exists.", 404);
      if (previous.name !== item.name.trim() || previous.quote !== item.quote.trim())
        return fail("Save the changed review, obtain new consent, then approve it.", 409);
      const { data: hash, error: hashError } = await db.rpc("consent_content_hash", { p_kind: "testimonial", p_target_id: id });
      if (hashError || !hash) return fail("Unable to verify testimonial consent.", 503);
      const { data: consent, error: consentError } = await db.from("patient_consents").select("id")
        .eq("target_kind", "testimonial").eq("target_id", id).eq("content_hash", hash)
        .eq("status", "verified").eq("website_use", true).maybeSingle();
      const { data: legacy, error: legacyError } = await db.from("legacy_testimonial_publications")
        .select("testimonial_id").eq("testimonial_id", id).eq("content_hash", hash).maybeSingle();
      if (consentError || legacyError || (!consent && !(legacy && previous.status === "approved")))
        return fail("Verified signed consent is required before approval.", 409);
    }
    const values = {
      quote: item.quote.trim(), name: item.name.trim(), detail: item.detail.trim(),
      rating: item.rating ?? null, status: item.status, is_featured: item.isFeatured,
      updated_at: new Date().toISOString(),
    };
    if (editing) {
      const { data, error } = await db.from("testimonials").update(values).eq("id", id)
        .eq("is_published", true).select(testimonialColumns).maybeSingle();
      if (error) return fail(error.code === "23514" ? "Verified signed consent is required before approval." : "Unable to save the testimonial.", error.code === "23514" ? 409 : 503);
      if (!data) return fail("Testimonial no longer exists.", 404);
      await recordServerAudit(request, db, item.status === "approved" ? "testimonial.approved" : "testimonial.updated", "testimonial", id);
      return Response.json({ testimonial: asTestimonial(data as TestimonialRow) }, { headers });
    }
    const { data: last, error: orderError } = await db.from("testimonials")
      .select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    if (orderError) return fail("Unable to save the testimonial.", 503);
    const { data, error } = await db.from("testimonials")
      .insert({ id, ...values, sort_order: (last?.sort_order ?? -1) + 1, is_published: true })
      .select(testimonialColumns).single();
    if (error) return fail("Unable to save the testimonial.", 503);
    await recordServerAudit(request, db, "testimonial.created", "testimonial", id);
    return Response.json({ testimonial: asTestimonial(data as TestimonialRow) }, { headers });
  } catch {
    return fail("Unable to save the testimonial.", 503);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Testimonial editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const { id }: { id: unknown } = await request.json();
    if (typeof id !== "string" || !idPattern.test(id)) return fail("Invalid testimonial ID.", 400);
    const { data, error } = await db.from("testimonials")
      .update({ is_published: false, updated_at: new Date().toISOString() })
      .eq("id", id).eq("is_published", true).select("id").maybeSingle();
    if (error) return fail("Unable to remove the testimonial.", 503);
    if (!data) return fail("Testimonial not found.", 404);
    await recordServerAudit(request, db, "testimonial.unpublished", "testimonial", id);
    return Response.json({ removed: id }, { headers });
  } catch {
    return fail("Unable to remove the testimonial.", 503);
  }
}
