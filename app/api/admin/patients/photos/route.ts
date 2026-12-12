import { authorizeBookingAdmin } from "@/lib/admin-booking-auth";
import { staffFromRequest } from "@/lib/staff-auth";
import { recordServerAudit } from "@/lib/server-audit";
import { PATIENT_ID_PATTERN } from "@/lib/patient-records";

const bucket = "patient-concern-photos";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
function validImage(type: string, bytes: Buffer) {
  if (bytes.length < 12 || bytes.length > 5 * 1024 * 1024) return false;
  if (type === "image/jpeg") return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  if (type === "image/png") return bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  if (type === "image/webp") return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return false;
}

export async function GET(request: Request) {
  const db = await authorizeBookingAdmin(request);
  if (!db) return fail("Unauthorized.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !uuid.test(id)) return fail("Invalid photo ID.", 400);
  const { data: photo, error } = await db.from("patient_concern_photos")
    .select("storage_path").eq("id", id).is("removed_at", null).maybeSingle();
  if (error || !photo) return fail("Photo not found.", 404);
  const { data, error: downloadError } = await db.storage.from(bucket).download(photo.storage_path);
  if (downloadError || !data) return fail("Photo unavailable.", 503);
  await recordServerAudit(request, db, "patient.photo_viewed", "patient_concern_photo", id);
  return new Response(data, { headers: { ...headers, "Content-Type": data.type || "application/octet-stream" } });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request not allowed.", 403);
  const db = await authorizeBookingAdmin(request);
  const staff = await staffFromRequest(request);
  if (!db || !staff) return fail("Unauthorized.", 401);
  if (Number(request.headers.get("content-length") || 0) > 6 * 1024 * 1024) return fail("Photo is too large.", 413);
  try {
    const form = await request.formData();
    const patientId = form.get("patientId");
    const caption = form.get("caption");
    const image = form.get("image");
    if (typeof patientId !== "string" || !PATIENT_ID_PATTERN.test(patientId) ||
      typeof caption !== "string" || caption.length > 200 ||
      !(image instanceof File) || !extensions[image.type]) return fail("Invalid concern photo.", 400);
    const bytes = Buffer.from(await image.arrayBuffer());
    if (!validImage(image.type, bytes)) return fail("Choose a JPG, PNG, or WebP image under 5 MB.", 400);
    const { data: patient, error: patientError } = await db.from("patients").select("id").eq("id", patientId).maybeSingle();
    if (patientError || !patient) return fail("Patient not found.", 404);
    const path = `${patientId}/${crypto.randomUUID()}.${extensions[image.type]}`;
    const { error: uploadError } = await db.storage.from(bucket).upload(path, bytes, { contentType: image.type, upsert: false });
    if (uploadError) return fail("Unable to store the photo.", 503);
    const { data, error } = await db.from("patient_concern_photos").insert({
      patient_id: patientId, storage_path: path, caption: caption.trim(), uploaded_by: staff.user.id,
    }).select("id,patient_id,caption,uploaded_at").single();
    if (error) {
      await db.storage.from(bucket).remove([path]);
      return fail("Unable to save the photo record.", 503);
    }
    await recordServerAudit(request, db, "patient.photo_uploaded", "patient_concern_photo", data.id);
    return Response.json({ photo: data }, { status: 201, headers });
  } catch { return fail("Invalid photo submission.", 400); }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return fail("Request not allowed.", 403);
  const db = await authorizeBookingAdmin(request);
  if (!db) return fail("Unauthorized.", 401);
  try {
    const { id } = await request.json() as { id?: unknown };
    if (typeof id !== "string" || !uuid.test(id)) return fail("Invalid photo ID.", 400);
    const { data, error } = await db.from("patient_concern_photos")
      .update({ removed_at: new Date().toISOString() }).eq("id", id).is("removed_at", null)
      .select("id").maybeSingle();
    if (error) return fail("Unable to remove concern photo.", 503);
    if (!data) return fail("Photo not found.", 404);
    await recordServerAudit(request, db, "patient.photo_removed", "patient_concern_photo", id);
    return Response.json({ removed: id }, { headers });
  } catch { return fail("Invalid photo request.", 400); }
}
