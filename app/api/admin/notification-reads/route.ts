import { authorizeStaff } from "@/lib/staff-auth";
import { serviceClient } from "@/lib/superadmin-auth";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const tableNotReady = (code?: string) => code === "42P01" || code === "PGRST205";

export async function GET(request: Request) {
  const staff = await authorizeStaff(request, ["superadmin", "admin"]);
  if (!staff) return fail("Unauthorized.", 401);
  const db = serviceClient();
  if (!db) return fail("Notification storage is unavailable.", 503);
  const { data, error } = await db.from("admin_notification_reads")
    .select("booking_request_id")
    .eq("staff_user_id", staff.user.id)
    .order("read_at", { ascending: false })
    .limit(1000);
  if (error && !tableNotReady(error.code)) return fail("Unable to load notifications.", 503);
  return Response.json({ userId: staff.user.id, seen: (data ?? []).map((row) => row.booking_request_id),
    storageReady: !error }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return fail("Request not allowed.", 403);
  const staff = await authorizeStaff(request, ["superadmin", "admin"]);
  if (!staff) return fail("Unauthorized.", 401);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 1000) return fail("Request is too large.", 413);
  let ids: unknown;
  try {
    const body = await request.text();
    if (body.length > 1000) return fail("Request is too large.", 413);
    const value: unknown = JSON.parse(body);
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1)
      return fail("Invalid request.", 400);
    const submitted = value as { id?: unknown; ids?: unknown };
    ids = "id" in submitted ? [submitted.id] : submitted.ids;
  } catch { return fail("Invalid request.", 400); }
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 50 ||
      !ids.every((id) => typeof id === "string" && uuid.test(id)) || new Set(ids).size !== ids.length)
    return fail("Invalid notification.", 400);
  const bookingIds = ids as string[];
  const db = serviceClient();
  if (!db) return fail("Notification storage is unavailable.", 503);
  const { data: bookings, error: bookingError } = await db.from("booking_requests")
    .select("id").in("id", bookingIds);
  if (bookingError) return fail("Unable to verify notification.", 503);
  if (bookings?.length !== bookingIds.length) return fail("Notification not found.", 404);
  const { error } = await db.from("admin_notification_reads")
    .upsert(bookingIds.map((id) => ({ staff_user_id: staff.user.id, booking_request_id: id })),
      { onConflict: "staff_user_id,booking_request_id", ignoreDuplicates: true });
  if (error) return fail("Unable to save notification.", 503);
  return Response.json({ seen: true }, { headers });
}
