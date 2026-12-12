import { authorizeStaff } from "@/lib/staff-auth";
import { serviceClient } from "@/lib/superadmin-auth";
import { recordServerAudit } from "@/lib/server-audit";
import { hasVerifiedWebsiteConsent, type ConsentEvidence } from "@/lib/consent-policy";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const roles = ["superadmin", "admin"] as const;
const bucket = "patient-consents";
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,99}$/;
const mimeExtensions: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

function allowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

function validFile(type: string, bytes: Buffer) {
  if (bytes.length < 8 || bytes.length > 10 * 1024 * 1024) return false;
  if (type === "application/pdf") return bytes.subarray(0, 5).toString() === "%PDF-";
  if (type === "image/jpeg") return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  if (type === "image/png") return bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  return false;
}

export async function GET(request: Request) {
  if (!(await authorizeStaff(request, roles))) return fail("Clinic staff access required.", 403);
  const db = serviceClient();
  if (!db) return fail("Consent storage is unavailable.", 503);
  const documentId = new URL(request.url).searchParams.get("document");
  if (documentId) {
    if (!/^[0-9a-f-]{36}$/i.test(documentId)) return fail("Invalid document.", 400);
    const { data: consent, error } = await db.from("patient_consents").select("document_path")
      .eq("id", documentId).maybeSingle();
    if (error || !consent) return fail("Document not found.", 404);
    const { data, error: downloadError } = await db.storage.from(bucket).download(consent.document_path);
    if (downloadError || !data) return fail("Document unavailable.", 503);
    await recordServerAudit(request, db, "consent.document_viewed", "patient_consent", documentId);
    return new Response(data, { headers: { ...headers, "Content-Type": data.type || "application/octet-stream",
      "Content-Disposition": "attachment; filename=patient-consent", "X-Content-Type-Options": "nosniff" } });
  }
  const [patients, results, testimonials, consents] = await Promise.all([
    db.from("patients").select("id,name").order("name").limit(1000),
    db.from("treatment_results").select("id,title,is_published").order("sort_order").limit(1000),
    db.from("testimonials").select("id,name,status,is_published").order("sort_order").limit(1000),
    db.from("patient_consents").select("id,patient_id,target_kind,target_id,content_hash,document_path,signed_at,website_use,social_use,status,created_at,verified_at,revoked_at").order("created_at", { ascending: false }).limit(1000),
  ]);
  if (patients.error || results.error || testimonials.error || consents.error) return fail("Consent records could not be loaded.", 503);
  const targets = [
    ...(results.data ?? []).map((item) => ({ kind: "result" as const, id: item.id, title: item.title, published: item.is_published })),
    ...(testimonials.data ?? []).filter((item) => item.is_published).map((item) => ({
      kind: "testimonial" as const, id: item.id, title: item.name, published: item.status === "approved",
    })),
  ];
  const hashes = await Promise.all(targets.map((item) => db.rpc("consent_content_hash", { p_kind: item.kind, p_target_id: item.id })));
  if (hashes.some((item) => item.error)) return fail("Consent review could not be calculated.", 503);
  const evidence = (consents.data ?? []) as ConsentEvidence[];
  const review = targets.map((item, index) => ({
    targetKind: item.kind, targetId: item.id, title: item.title, published: item.published,
    needsConsent: !hasVerifiedWebsiteConsent(evidence, item.kind, item.id, hashes[index].data as string | null),
  })).filter((item) => item.needsConsent);
  return Response.json({ patients: patients.data, results: results.data, testimonials: testimonials.data, consents: consents.data, review }, { headers });
}

export async function POST(request: Request) {
  if (!allowedOrigin(request)) return fail("Request not allowed.", 403);
  const staff = await authorizeStaff(request, roles);
  if (!staff) return fail("Clinic staff access required.", 403);
  const db = serviceClient();
  if (!db) return fail("Consent storage is unavailable.", 503);
  if (Number(request.headers.get("content-length") || 0) > 11 * 1024 * 1024) return fail("Document is too large.", 413);
  try {
    const form = await request.formData();
    const patientId = form.get("patientId");
    const targetKind = form.get("targetKind");
    const targetId = form.get("targetId");
    const signedAt = form.get("signedAt");
    const websiteUse = form.get("websiteUse") === "true";
    const socialUse = form.get("socialUse") === "true";
    const file = form.get("document");
    if (typeof patientId !== "string" || !idPattern.test(patientId) ||
      (targetKind !== "result" && targetKind !== "testimonial") ||
      typeof targetId !== "string" || !idPattern.test(targetId) ||
      typeof signedAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(signedAt) ||
      signedAt > new Date().toISOString().slice(0, 10) || !websiteUse ||
      !(file instanceof File) || !mimeExtensions[file.type]) return fail("Complete the signed website permission details.", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!validFile(file.type, bytes)) return fail("Use a valid PDF, JPG or PNG under 10 MB.", 400);
    const { data: patient, error: patientError } = await db.from("patients").select("id").eq("id", patientId).maybeSingle();
    if (patientError || !patient) return fail("Patient record not found.", 404);
    const table = targetKind === "result" ? "treatment_results" : "testimonials";
    const { data: target, error: targetError } = await db.from(table).select("id").eq("id", targetId).maybeSingle();
    if (targetError || !target) return fail("Result or testimonial not found.", 404);
    const { data: hash, error: hashError } = await db.rpc("consent_content_hash", { p_kind: targetKind, p_target_id: targetId });
    if (hashError || typeof hash !== "string") return fail("Unable to verify the content covered by this consent.", 503);
    const path = `${patientId}/${crypto.randomUUID()}.${mimeExtensions[file.type]}`;
    const { error: uploadError } = await db.storage.from(bucket).upload(path, bytes, { contentType: file.type, upsert: false });
    if (uploadError) return fail("Unable to store the signed document.", 503);
    const { data, error } = await db.from("patient_consents").insert({
      patient_id: patientId, target_kind: targetKind, target_id: targetId,
      content_hash: hash, document_path: path, signed_at: signedAt,
      website_use: websiteUse, social_use: socialUse, created_by: staff.user.id,
    }).select("id").single();
    if (error) {
      await db.storage.from(bucket).remove([path]);
      return fail("Unable to save consent.", 503);
    }
    await recordServerAudit(request, db, "consent.created", "patient_consent", data.id);
    return Response.json({ id: data.id }, { status: 201, headers });
  } catch { return fail("Invalid consent submission.", 400); }
}

export async function PATCH(request: Request) {
  if (!allowedOrigin(request)) return fail("Request not allowed.", 403);
  const staff = await authorizeStaff(request, roles);
  if (!staff) return fail("Clinic staff access required.", 403);
  const db = serviceClient();
  if (!db) return fail("Consent storage is unavailable.", 503);
  try {
    const body = await request.json() as { id?: unknown; action?: unknown };
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) ||
      (body.action !== "verify" && body.action !== "revoke")) return fail("Invalid consent action.", 400);
    const { data: consent, error } = await db.from("patient_consents")
      .select("id,target_kind,target_id,content_hash,document_path,website_use,status")
      .eq("id", body.id).maybeSingle();
    if (error || !consent) return fail("Consent not found.", 404);
    if (body.action === "verify") {
      if (consent.status !== "pending" || !consent.website_use) return fail("This record cannot be verified.", 409);
      const { data: hash, error: hashError } = await db.rpc("consent_content_hash", {
        p_kind: consent.target_kind, p_target_id: consent.target_id,
      });
      if (hashError || hash !== consent.content_hash) return fail("Content changed after signing. Request a new consent.", 409);
      const { error: downloadError } = await db.storage.from(bucket).download(consent.document_path);
      if (downloadError) return fail("Signed document is missing.", 409);
    } else if (consent.status === "revoked") return fail("Consent is already revoked.", 409);
    const values = body.action === "verify"
      ? { status: "verified", verified_by: staff.user.id, verified_at: new Date().toISOString() }
      : { status: "revoked", revoked_by: staff.user.id, revoked_at: new Date().toISOString() };
    const { data, error: updateError } = await db.from("patient_consents").update(values)
      .eq("id", body.id).eq("status", consent.status).select("id").maybeSingle();
    if (updateError || !data) return fail("Consent changed. Refresh and try again.", 409);
    await recordServerAudit(request, db, `consent.${body.action === "verify" ? "verified" : "revoked"}`, "patient_consent", body.id);
    return Response.json({ id: body.id, status: values.status }, { headers });
  } catch { return fail("Invalid consent action.", 400); }
}
