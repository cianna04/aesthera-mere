import { createClient } from "@supabase/supabase-js";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import { asDoctorProfile, doctorColumns, type DoctorRow } from "@/lib/doctors";
import type { DoctorProfileInput, DoctorWorkingDay } from "@/types/doctor";

const bucket = "doctor-images";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const idPattern = /^[a-z0-9][a-z0-9-]{1,99}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function strings(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) =>
    typeof item === "string" && item.length <= maxLength);
}

function workingDays(value: unknown): value is DoctorWorkingDay[] {
  const weekdays = new Set(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
  return Array.isArray(value) && value.length <= 7 && new Set(value.map((item) => item?.day)).size === value.length && value.every((item) =>
    item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.day === "string" && weekdays.has(item.day) &&
    typeof item.enabled === "boolean" &&
    typeof item.startTime === "string" && (item.startTime === "" || timePattern.test(item.startTime)) &&
    typeof item.endTime === "string" && (item.endTime === "" || timePattern.test(item.endTime)) &&
    (!item.enabled || item.startTime !== "" && item.endTime !== "" && item.endTime > item.startTime));
}

function validDoctor(value: unknown): value is DoctorProfileInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const doctor = value as Record<string, unknown>;
  return typeof doctor.name === "string" && doctor.name.trim().length > 0 && doctor.name.length <= 180 &&
    typeof doctor.slug === "string" && (doctor.slug === "" || doctor.slug.length <= 100 && slugPattern.test(doctor.slug)) &&
    typeof doctor.shortName === "string" && doctor.shortName.length <= 120 &&
    typeof doctor.title === "string" && doctor.title.trim().length > 0 && doctor.title.length <= 180 &&
    typeof doctor.tagline === "string" && doctor.tagline.length <= 500 &&
    typeof doctor.image === "string" && doctor.image.length > 0 &&
    typeof doctor.homeSummary === "string" && doctor.homeSummary.length <= 1000 &&
    typeof doctor.homeImage === "string" &&
    strings(doctor.biography, 20, 3000) && strings(doctor.expertise, 30, 500) &&
    strings(doctor.credentials, 30, 1000) && strings(doctor.affiliations, 30, 1000) &&
    (doctor.leaveStartDate === null || typeof doctor.leaveStartDate === "string" && datePattern.test(doctor.leaveStartDate)) &&
    (doctor.leaveEndDate === null || typeof doctor.leaveEndDate === "string" && datePattern.test(doctor.leaveEndDate)) &&
    workingDays(doctor.weeklySchedule) &&
    typeof doctor.sortOrder === "number" && Number.isInteger(doctor.sortOrder) && doctor.sortOrder >= 0 && doctor.sortOrder <= 10000 &&
    (doctor.scheduleVerified === undefined || typeof doctor.scheduleVerified === "boolean") &&
    (doctor.scheduleVerified !== true || doctor.weeklySchedule.length === 7 && doctor.weeklySchedule.some((day: DoctorWorkingDay) => day.enabled)) &&
    ((doctor.leaveStartDate === null && doctor.leaveEndDate === null) ||
      (typeof doctor.leaveStartDate === "string" && typeof doctor.leaveEndDate === "string" && doctor.leaveStartDate <= doctor.leaveEndDate));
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
  if (!(await isAdminEditorRequest(request))) return fail("Doctor editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 15 * 1024 * 1024) return fail("Doctor profile is too large.", 413);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  const client = db;
  const uploaded: string[] = [];
  try {
    const body = await request.text();
    if (body.length > 15 * 1024 * 1024) return fail("Doctor profile is too large.", 413);
    const submitted: { id?: unknown; doctor?: unknown } = JSON.parse(body);
    if (!validDoctor(submitted.doctor)) return fail("Invalid doctor details.", 400);
    if (submitted.id !== undefined && (typeof submitted.id !== "string" || !idPattern.test(submitted.id))) return fail("Invalid doctor ID.", 400);
    const input = submitted.doctor;
    const editing = typeof submitted.id === "string";
    const id = editing ? submitted.id as string : `doctor-${crypto.randomUUID()}`;
    const slug = input.slug || input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    if (!slugPattern.test(slug) || slug.length > 100) return fail("Enter a valid doctor name.", 400);
    if (editing) {
      const { data, error } = await db.from("doctor_profiles").select("id").eq("id", id).eq("is_published", true).maybeSingle();
      if (error) return fail("Unable to load the doctor.", 503);
      if (!data) return fail("Doctor profile no longer exists.", 404);
    }

    const publicBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/`;
    async function imageUrl(value: string, kind: "portrait" | "home") {
      if (!value.startsWith("data:")) {
        if (value === "" && kind === "home") return "";
        if (value.startsWith("/images/doctors/") || value.startsWith(publicBase)) return value;
        throw new Error("Doctor images must be existing website images or uploaded JPG, PNG, or WebP files.");
      }
      const image = decodeImage(value);
      if (!image) throw new Error("Choose a JPG, PNG, or WebP image under 5 MB.");
      const path = `${id}/${crypto.randomUUID()}-${kind}.${image.extension}`;
      const { error } = await client.storage.from(bucket).upload(path, image.bytes, { contentType: image.mime, upsert: false });
      if (error) throw new Error("Unable to upload the doctor image.");
      uploaded.push(path);
      return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    }

    const image = await imageUrl(input.image, "portrait");
    const homeImage = await imageUrl(input.homeImage, "home");
    const values = {
      slug, name: input.name.trim(), short_name: input.shortName.trim(), title: input.title.trim(),
      tagline: input.tagline.trim(), image, home_summary: input.homeSummary.trim(), home_image: homeImage,
      biography: input.biography, expertise: input.expertise, credentials: input.credentials,
      affiliations: input.affiliations, leave_start_date: input.leaveStartDate,
      leave_end_date: input.leaveEndDate, weekly_schedule: input.weeklySchedule,
      sort_order: input.sortOrder, updated_at: new Date().toISOString(),
      schedule_verified: input.scheduleVerified === true,
    };
    const mutation = editing
      ? db.from("doctor_profiles").update(values).eq("id", id).eq("is_published", true)
      : db.from("doctor_profiles").insert({ id, ...values, schedule_verified: false, is_published: true });
    const { data, error } = await mutation.select(doctorColumns).single();
    if (error) {
      if (error.code === "23505") {
        if (uploaded.length) await db.storage.from(bucket).remove(uploaded);
        return fail("That doctor URL is already in use.", 409);
      }
      throw new Error("Unable to save the doctor profile.");
    }
    await recordServerAudit(request, db, "doctor.updated", "doctor", data.id);
    return Response.json({ doctor: asDoctorProfile(data as DoctorRow) }, { headers });
  } catch (error) {
    if (uploaded.length) await db.storage.from(bucket).remove(uploaded);
    const message = error instanceof Error ? error.message : "Unable to save the doctor profile.";
    return fail(message, message.startsWith("Choose a JPG") || message.startsWith("Doctor images must") ? 400 : 503);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Doctor editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const { id }: { id: unknown } = await request.json();
    if (typeof id !== "string" || !idPattern.test(id)) return fail("Invalid doctor ID.", 400);
    const { data, error } = await db.from("doctor_profiles")
      .update({ is_published: false, updated_at: new Date().toISOString() })
      .eq("id", id).eq("is_published", true).select("id").maybeSingle();
    if (error) return fail("Unable to remove the doctor profile.", 503);
    if (!data) return fail("Doctor profile not found.", 404);
    await recordServerAudit(request, db, "doctor.unpublished", "doctor", id);
    return Response.json({ removed: id }, { headers });
  } catch {
    return fail("Unable to remove the doctor profile.", 503);
  }
}
