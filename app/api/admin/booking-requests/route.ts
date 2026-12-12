import { BOOKING_REQUEST_COLUMNS, isDirectRequestTransitionAllowed, parseStatusChange } from "@/lib/admin-booking-requests";
import { parseCalendarRange } from "@/lib/admin-calendar-requests";
import { authorizeBookingAdmin } from "@/lib/admin-booking-auth";
import { recordServerAudit } from "@/lib/server-audit";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    const db = await authorizeBookingAdmin(request);
    if (!db) return fail("Unauthorized.", 401);
    const url = new URL(request.url);
    const hasRange = url.searchParams.has("from") || url.searchParams.has("to");
    const range = hasRange ? parseCalendarRange(url.searchParams.get("from"), url.searchParams.get("to")) : null;
    if (hasRange && !range) return fail("Invalid calendar date range.", 400);
    if (range) {
      const { data, error } = await db.from("booking_requests")
        .select(BOOKING_REQUEST_COLUMNS)
        .gte("preferred_date", range.from).lte("preferred_date", range.to)
        .order("preferred_date", { ascending: true })
        .order("preferred_time", { ascending: true })
        .limit(1001);
      if (error) return fail("Unable to load booking requests.", 503);
      await recordServerAudit(request, db, "booking.list_viewed", "booking_request", "collection");
      return Response.json({ requests: (data ?? []).slice(0, 1000), truncated: (data?.length ?? 0) > 1000 }, { headers });
    }
    const { data, error } = await db.from("booking_requests")
      .select(BOOKING_REQUEST_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(1001);
    if (error) return fail("Unable to load booking requests.", 503);
    await recordServerAudit(request, db, "booking.list_viewed", "booking_request", "collection");
    return Response.json({ requests: (data ?? []).slice(0, 1000), truncated: (data?.length ?? 0) > 1000 }, { headers });
  } catch {
    return fail("Unable to load booking requests.", 503);
  }
}

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return fail("Request not allowed.", 403);
  try {
    const db = await authorizeBookingAdmin(request);
    if (!db) return fail("Unauthorized.", 401);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
    if (Number(request.headers.get("content-length") || 0) > 1000) return fail("Request is too large.", 413);
    const body = await request.text();
    if (body.length > 1000) return fail("Request is too large.", 413);
    const value: unknown = JSON.parse(body);
    if (!value || typeof value !== "object" || Array.isArray(value)) return fail("Invalid request.", 400);
    const { id } = value as { id?: unknown };
    const update = parseStatusChange(Object.fromEntries(Object.entries(value).filter(([key]) => key !== "id")));
    if (typeof id !== "string" || !uuid.test(id) || !update || Object.keys(value).length !== 3) return fail("Invalid request.", 400);
    // A scheduled appointment and its request must change together through the appointments API.
    if (!isDirectRequestTransitionAllowed(update)) return fail("Use the appointments workflow for confirmed requests.", 409);
    const { data, error } = await db.from("booking_requests").update({ status: update.status })
      .eq("id", id).eq("status", update.expectedStatus).select(BOOKING_REQUEST_COLUMNS).maybeSingle();
    if (error) return fail("Unable to update booking request.", 503);
    if (!data) return fail("This request changed or is unavailable. Refresh the list before trying again.", 409);
    await recordServerAudit(request, db, `booking.${update.status}`, "booking_request", id);
    return Response.json({ request: data }, { headers });
  } catch {
    return fail("Invalid request.", 400);
  }
}
