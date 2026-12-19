import { createClient } from "@supabase/supabase-js";
import { authorizeStaff } from "@/lib/staff-auth";

type Params = { params: Promise<{ groupId: string; file: string }> };

export async function GET(request: Request, { params }: Params) {
  const { groupId, file } = await params;
  if (!/^[a-z0-9][a-z0-9-]{1,99}$/.test(groupId) || !/^[a-zA-Z0-9-]+\.(?:jpg|png|webp)$/.test(file)) {
    return new Response(null, { status: 404 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return new Response(null, { status: 503 });

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: row, error } = await db.from("treatment_results")
    .select("photos,is_published").eq("id", groupId).maybeSingle();
  if (error) return new Response(null, { status: 503 });
  const imagePath = `/api/results/images/${groupId}/${file}`;
  if (!Array.isArray(row?.photos) || !row.photos.some((photo: Record<string, unknown>) =>
    photo.before === imagePath || photo.after === imagePath || photo.homepageBefore === imagePath || photo.homepageAfter === imagePath)) {
    return new Response(null, { status: 404 });
  }
  // Draft media stays private, but the editors who manage it must be able to preview it.
  if (!row.is_published && !(await authorizeStaff(request, ["superadmin", "marketing"]))) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const { data: image, error: imageError } = await db.storage.from("result-images").download(`${groupId}/${file}`);
  if (imageError || !image) return new Response(null, { status: 404 });
  const extension = file.slice(file.lastIndexOf(".") + 1);
  const type = extension === "jpg" ? "image/jpeg" : extension === "png" ? "image/png" : "image/webp";
  return new Response(image.stream(), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
