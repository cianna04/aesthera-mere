import { authorizeBookingAdmin } from "@/lib/admin-booking-auth";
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
  const { data, error } = await db.from("patients").select(PATIENT_COLUMNS).order("name", { ascending: true }).limit(1000);
  if (error) throw new Error("Unable to load patient records.");
  const { data: links, error: linksError } = await db.from("patient_appointment_links").select("appointment_id,patient_id").limit(10_000);
  if (linksError) throw new Error("Unable to load appointment links.");
  return {
    patients: (data ?? []).map((row) => asPatientRecord(row as Parameters<typeof asPatientRecord>[0])),
    links: (links ?? []).map((link) => ({ appointmentId: link.appointment_id, patientId: link.patient_id })),
  };
}

export async function GET(request: Request) {
  try {
    const db = await authorize(request);
    if (!db) return fail("Unauthorized.", 401);
    const result = await readPatients(db);
    const url = new URL(request.url);
    const search = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const status = url.searchParams.get("status");
    const patients = result.patients.filter((patient) =>
      (!status || status === "all" || patient.status === status) &&
      (!search || [patient.id, patient.name, patient.phone, patient.email].some((value) => value.toLowerCase().includes(search))),
    );
    return Response.json({ patients, links: result.links }, { headers });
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
    if (input.appointmentIds.length) {
      const { error: linkError } = await db.from("patient_appointment_links").insert(
        input.appointmentIds.map((appointmentId) => ({ appointment_id: appointmentId, patient_id: id })),
      );
      if (linkError) {
        await db.from("patients").delete().eq("id", id);
        return fail("Unable to link the patient appointments.", 503);
      }
    }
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
    const { id, patient } = body as { id?: unknown; patient?: unknown };
    if (typeof id !== "string" || !PATIENT_ID_PATTERN.test(id)) return fail("Invalid patient ID.", 400);
    const input = parsePatientInput(patient);
    if (!input) return fail("Invalid patient details.", 400);

    const { data, error } = await db.from("patients").update({
      name: input.name, phone: input.phone, email: input.email, birthday: input.birthday,
      status: input.status, source: input.source, notes: input.notes, updated_at: new Date().toISOString(),
    }).eq("id", id).select(PATIENT_COLUMNS).maybeSingle();
    if (error) return fail("Unable to update the patient.", 503);
    if (!data) return fail("Patient record not found.", 404);

    const { error: deleteError } = await db.from("patient_appointment_links").delete().eq("patient_id", id);
    if (deleteError) return fail("Unable to update appointment links.", 503);
    if (input.appointmentIds.length) {
      const { error: insertError } = await db.from("patient_appointment_links").insert(
        input.appointmentIds.map((appointmentId) => ({ appointment_id: appointmentId, patient_id: id })),
      );
      if (insertError) return fail("Unable to update appointment links.", 503);
    }
    return Response.json({ patient: asPatientRecord(data as Parameters<typeof asPatientRecord>[0]) }, { headers });
  } catch (error) {
    return fail(error instanceof Error && error.message === "Expected JSON." ? error.message : "Invalid request.", 400);
  }
}
