import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/superadmin-auth";
import { staffFromRequest } from "@/lib/staff-auth";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const staff = await staffFromRequest(request);
  if (!staff) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers });
  const { user } = staff;
  const path: unknown = user.app_metadata?.avatar_path;
  if (typeof path !== "string" || !new RegExp(`^${user.id}/[0-9a-f-]{36}\\.(png|jpg|webp)$`).test(path)) {
    return NextResponse.json({ error: "No profile photo." }, { status: 404, headers });
  }
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Photo storage is unavailable." }, { status: 503, headers });
  const { data, error } = await db.storage.from("admin-avatars").download(path);
  if (error || !data) return NextResponse.json({ error: "Photo is unavailable." }, { status: 404, headers });
  const contentType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new Response(await data.arrayBuffer(), { headers: { ...headers, "Content-Type": contentType } });
}
