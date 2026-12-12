import { NextResponse } from "next/server";
import { sameOrigin, serviceClient } from "@/lib/superadmin-auth";
import { staffFromRequest } from "@/lib/staff-auth";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const bucket = "admin-avatars";
const maxBytes = 3 * 1024 * 1024;

function avatarPath(userId: string, value: unknown): value is string {
  return typeof value === "string" && new RegExp(`^${userId}/[0-9a-f-]{36}\\.(png|jpg|webp)$`).test(value);
}

function imageExtension(bytes: Buffer): "png" | "jpg" | "webp" | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export async function GET(request: Request) {
  const staff = await staffFromRequest(request);
  if (!staff) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  const { user, role } = staff;
  return NextResponse.json({
    name: typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim() ? user.user_metadata.full_name.trim().slice(0, 80) : role === "superadmin" ? "Set your name" : role === "admin" ? "Clinic administrator" : "Marketing",
    email: user.email,
    role,
    hasPhoto: avatarPath(user.id, user.app_metadata?.avatar_path),
  }, { headers });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const staff = await staffFromRequest(request);
  if (!staff || staff.role !== "superadmin") return NextResponse.json({ error: "Not allowed." }, { status: 403, headers });
  const { user } = staff;
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length") || 0) > 256) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  }
  let name: unknown;
  try {
    const body = await request.text();
    if (body.length > 256) throw new Error("Too large");
    name = (JSON.parse(body) as { name?: unknown }).name;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  const displayName = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  if (displayName.length < 2 || displayName.length > 80 || /[<>\u0000-\u001f\u007f]/.test(displayName)) {
    return NextResponse.json({ error: "Enter a name between 2 and 80 characters." }, { status: 400, headers });
  }
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Profile is unavailable." }, { status: 503, headers });
  const { error } = await db.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, full_name: displayName } });
  if (error) return NextResponse.json({ error: "Name could not be saved." }, { status: 503, headers });
  return NextResponse.json({ name: displayName }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const staff = await staffFromRequest(request);
  if (!staff) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  const { user } = staff;
  if (Number(request.headers.get("content-length") || 0) > maxBytes + 20000) return NextResponse.json({ error: "Choose an image under 3 MB." }, { status: 413, headers });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Photo storage is unavailable." }, { status: 503, headers });
  let file: FormDataEntryValue | null;
  try { file = (await request.formData()).get("photo"); }
  catch { return NextResponse.json({ error: "Invalid photo upload." }, { status: 400, headers }); }
  if (!(file instanceof File) || file.size < 1 || file.size > maxBytes || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return NextResponse.json({ error: "Choose a PNG, JPEG, or WebP image under 3 MB." }, { status: 400, headers });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = imageExtension(bytes);
  const expected = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
  if (!ext || expected[ext] !== file.type) return NextResponse.json({ error: "The image format is invalid." }, { status: 400, headers });
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await db.storage.from(bucket).upload(path, bytes, { contentType: file.type, upsert: false, cacheControl: "0" });
  if (uploadError) return NextResponse.json({ error: "Photo could not be uploaded." }, { status: 503, headers });
  const oldPath = avatarPath(user.id, user.app_metadata?.avatar_path) ? user.app_metadata.avatar_path as string : null;
  const { error: saveError } = await db.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, avatar_path: path } });
  if (saveError) {
    await db.storage.from(bucket).remove([path]);
    return NextResponse.json({ error: "Photo could not be saved." }, { status: 503, headers });
  }
  if (oldPath) await db.storage.from(bucket).remove([oldPath]);
  return NextResponse.json({ hasPhoto: true }, { headers });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request not allowed." }, { status: 403, headers });
  const staff = await staffFromRequest(request);
  if (!staff) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  const { user } = staff;
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Photo storage is unavailable." }, { status: 503, headers });
  const oldPath = avatarPath(user.id, user.app_metadata?.avatar_path) ? user.app_metadata.avatar_path as string : null;
  const { error } = await db.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, avatar_path: null } });
  if (error) return NextResponse.json({ error: "Photo could not be removed." }, { status: 503, headers });
  if (oldPath) await db.storage.from(bucket).remove([oldPath]);
  return NextResponse.json({ hasPhoto: false }, { headers });
}
