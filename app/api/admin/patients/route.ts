import { authorizeBookingAdmin } from "@/lib/admin-booking-auth";
import { recordServerAudit } from "@/lib/server-audit";
import { buildPatientHistory } from "@/lib/patient-history";
import type { PatientAppointment, PatientBooking, PatientBookingLink } from "@/lib/patient-history";
import {
  PATIENT_COLUMNS,
  PATIENT_ID_PATTERN,
  asPatientRecord,
  parsePatientInput,
} from "@/lib/patient-records";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });

async function authorize(request: Request) {
  return authorizeBookingAdmin(request);
}

function mutationOriginAllowed(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

async function readBody(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Error("Expected JSON.");
  if (Number(request.headers.get("content-length") || 0) > 16_000) throw new Error("Request is too large.");
  const body = await request.text();
  if (body.length > 16_000) throw new Error("Request is too large.");
  return JSON.parse(body) as unknown;
}

async function readPatients(db: Awaited<ReturnType<typeof authorize>>) {
  if (!db) throw new Error("Unauthorized");
  const { data, error } = await db.from("patients").select(PATIENT_COLUMNS).order("name", { ascending: true }).limit(1001);
  if (error) throw new Error("Unable to load patient records.");
  const [bookings, appointments, links, photos, consents] = await Promise.all([
    db.from("booking_requests").select("id,first_name,last_name,phone,email,preferred_date,preferred_time,treatment,appointment_type,preferred_doctor,status,created_at")
      .order("created_at", { ascending: false }).limit(1001),
    db.from("appointments").select("id,booking_request_id,starts_at,ends_at,status,doctor_profiles(name)")
      .order("starts_at", { ascending: false }).limit(1001),
    db.from("patient_booking_links").select("booking_request_id,patient_id").limit(1001),
    db.from("patient_concern_photos").select("id,patient_id,caption,uploaded_at").is("removed_at", null)
      .order("uploaded_at", { ascending: false }).limit(1001),
    db.from("patient_consents").select("id,patient_id,target_kind,target_id,status,website_use,signed_at")
      .order("created_at", { ascending: false }).limit(1001),
  ]);
  if (bookings.error || appointments.error) throw new Error("Unable to load booking and appointment history.");
  const missingTable = (code?: string) => code === "PGRST205" || code === "42P01";
  if (links.error && !missingTable(links.error.code)) throw new Error("Unable to load patient booking links.");
  if (photos.error && !missingTable(photos.error.code)) throw new Error("Unable to load concern photos.");
  if (consents.error && !missingTable(consents.error.code)) throw new Error("Unable to load patient consent status.");
  const linkRows = (links.data ?? []) as PatientBookingLink[];
  return {
    patients: (data ?? []).slice(0, 1000).map((row) => asPatientRecord(row as Parameters<typeof asPatientRecord>[0])),
    bookings: (bookings.data ?? []).slice(0, 1000) as PatientBooking[],
    links: linkRows.slice(0, 1000),
    history: buildPatientHistory((bookings.data ?? []) as PatientBooking[],
      (appointments.data ?? []) as unknown as PatientAppointment[], linkRows),
    photos: (photos.data ?? []).slice(0, 1000),
    consents: (consents.data ?? []).slice(0, 1000),
    setup: { links: Boolean(links.error), photos: Boolean(photos.error), consents: Boolean(consents.error) },
    truncated: [data, bookings.data, appointments.data, links.data, photos.data, consents.data]
      .some((rows) => (rows?.length ?? 0) > 1000),
  };
}

export async function GET(request: Request) {
  try {
    const db = await authorize(request);
    if (!db) return fail("Unauthorized.", 401);
    const result = await readPatients(db);
    await recordServerAudit(request, db, "patient.list_viewed", "patient", "collection");
    const url = new URL(request.url);
    const search = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const status = url.searchParams.get("status");
    const patients = result.patients.filter((patient) =>
      (!status || status === "all" || patient.status === status) &&
      (!search || [patient.id, patient.name, patient.phone, patient.email].some((value) => value.toLowerCase().includes(search))),
    );
    return Response.json({ ...result, patients }, { headers });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Unable to load patient records.", 503);
  }
}

export async function POST(request: Request) {
  if (!mutationOriginAllowed(request)) return fail("Request not allowed.", 403);
  try {
    const db = await authorize(request);
    if (!db) return fail("Unauthorized.", 401);
    const body = await readBody(request);
    const input = parsePatientInput(body);
    if (!input) return fail("Invalid patient details.", 400);
    const id = `PAT-${crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
    const { data, error } = await db.from("patients").insert({
      id, name: input.name, phone: input.phone, email: input.email, birthday: input.birthday,
      status: input.status, source: input.source, notes: input.notes,
    }).select(PATIENT_COLUMNS).single();
    if (error) return fail("Unable to create the patient.", 503);
    await recordServerAudit(request, db, "patient.created", "patient", id);
    return Response.json({ patient: asPatientRecord(data as Parameters<typeof asPatientRecord>[0]) }, { status: 201, headers });
  } catch (error) {
    return fail(error instanceof Error && error.message === "Expected JSON." ? error.message : "Invalid request.", 400);
  }
}

export async function PATCH(request: Request) {
  if (!mutationOriginAllowed(request)) return fail("Request not allowed.", 403);
  try {
    const db = await authorize(request);
    if (!db) return fail("Unauthorized.", 401);
    const body = await readBody(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Invalid request.", 400);
    const { id, patient, expectedUpdatedAt, action, bookingRequestId } = body as {
      id?: unknown; patient?: unknown; expectedUpdatedAt?: unknown; action?: unknown; bookingRequestId?: unknown;
    };
    if (typeof id !== "string" || !PATIENT_ID_PATTERN.test(id)) return fail("Invalid patient ID.", 400);
    if (action === "link" || action === "unlink") {
      if (typeof bookingRequestId !== "string" || !/^[0-9a-f-]{36}$/i.test(bookingRequestId))
        return fail("Invalid booking request ID.", 400);
      const [existingPatient, existingBooking] = await Promise.all([
        db.from("patients").select("id").eq("id", id).maybeSingle(),
        db.from("booking_requests").select("id").eq("id", bookingRequestId).maybeSingle(),
      ]);
      if (existingPatient.error || existingBooking.error) return fail("Unable to verify the booking link.", 503);
      if (!existingPatient.data || !existingBooking.data) return fail("Patient or booking request not found.", 404);
      if (action === "link") {
        const staff = await import("@/lib/staff-auth").then(({ staffFromRequest }) => staffFromRequest(request));
        if (!staff) return fail("Unauthorized.", 401);
        const { error } = await db.from("patient_booking_links").insert({
          patient_id: id, booking_request_id: bookingRequestId, linked_by: staff.user.id,
        });
        if (error) return fail(error.code === "23505" ? "Booking is already linked to a patient." : "Unable to link booking.", error.code === "23505" ? 409 : 503);
      } else {
        const { data, error } = await db.from("patient_booking_links").delete()
          .eq("patient_id", id).eq("booking_request_id", bookingRequestId).select("booking_request_id").maybeSingle();
        if (error) return fail("Unable to unlink booking.", 503);
        if (!data) return fail("Booking is not linked to this patient.", 404);
      }
      await recordServerAudit(request, db, `patient.booking_${action}ed`, "patient", id);
      return Response.json({ patientId: id, bookingRequestId, linked: action === "link" }, { headers });
    }
    if (action !== undefined || typeof expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(expectedUpdatedAt)))
      return fail("Refresh the patient record before editing.", 400);
    const input = parsePatientInput(patient);
    if (!input) return fail("Invalid patient details.", 400);

    const { data, error } = await db.from("patients").update({
      name: input.name, phone: input.phone, email: input.email, birthday: input.birthday,
      status: input.status, source: input.source, notes: input.notes, updated_at: new Date().toISOString(),
    }).eq("id", id).eq("updated_at", expectedUpdatedAt).select(PATIENT_COLUMNS).maybeSingle();
    if (error) return fail("Unable to update the patient.", 503);
    if (!data) return fail("Patient changed or no longer exists. Refresh before editing.", 409);
    await recordServerAudit(request, db, input.status === "Inactive" ? "patient.archived" : "patient.updated", "patient", id);
    return Response.json({ patient: asPatientRecord(data as Parameters<typeof asPatientRecord>[0]) }, { headers });
  } catch (error) {
    return fail(error instanceof Error && error.message === "Expected JSON." ? error.message : "Invalid request.", 400);
  }
}
