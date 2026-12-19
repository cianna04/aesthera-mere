import { createClient } from "@supabase/supabase-js";
import type { ResultPhoto, TreatmentResult } from "@/data/results";
import { isAdminEditorRequest } from "@/lib/admin-editor-origin";
import { recordServerAudit } from "@/lib/server-audit";
import { saveHomepageResultOrder } from "@/lib/save-homepage-result-order";

const bucket = "result-images";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers });

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type ResultEntry = {
  title: string;
  view: string;
  before: string;
  after: string;
  homepageTitle?: string;
  homepageBefore?: string;
  homepageAfter?: string;
};

function validEntry(value: unknown): value is ResultEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.title === "string" && item.title.trim().length > 0 && item.title.length <= 180 &&
    typeof item.view === "string" && item.view.trim().length > 0 && item.view.length <= 120 &&
    typeof item.before === "string" && item.before.length > 0 &&
    typeof item.after === "string" && item.after.length > 0 &&
    (item.homepageTitle === undefined || (typeof item.homepageTitle === "string" && item.homepageTitle.length <= 180)) &&
    ((item.homepageBefore === undefined && item.homepageAfter === undefined) ||
      (typeof item.homepageBefore === "string" && typeof item.homepageAfter === "string" && Boolean(item.homepageBefore) === Boolean(item.homepageAfter)));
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

function asResult(row: Record<string, unknown>): TreatmentResult {
  return {
    id: row.id as string,
    title: row.title as string,
    photos: row.photos as ResultPhoto[],
    sourcePages: row.source_pages as number[],
    labelEvidence: row.label_evidence as string,
    isPublished: row.is_published as boolean,
  };
}

export async function POST(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Result editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(request.headers.get("content-length") || 0) > 15 * 1024 * 1024) return fail("Result is too large.", 413);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  const client = db;
  const uploaded: string[] = [];
  try {
    const body = await request.text();
    if (body.length > 15 * 1024 * 1024) return fail("Result is too large.", 413);
    const { groupId, photoIndex, entry }: { groupId?: unknown; photoIndex?: unknown; entry: unknown } = JSON.parse(body);
    if (!validEntry(entry)) return fail("Invalid result details.", 400);
    const editing = groupId !== undefined;
    if (editing && (typeof groupId !== "string" || !/^[a-z0-9][a-z0-9-]{1,99}$/.test(groupId) || !Number.isInteger(photoIndex) || (photoIndex as number) < 0)) {
      return fail("Invalid result selection.", 400);
    }
    const id = editing ? groupId as string : `admin-${crypto.randomUUID()}`;
    let previous: Record<string, unknown> | null = null;
    if (editing) {
      const { data, error } = await db.from("treatment_results")
        .select("id,title,photos,source_pages,label_evidence,is_published")
        .eq("id", id).maybeSingle();
      if (error) return fail("Unable to load the result.", 503);
      if (!data || !Array.isArray(data.photos) || (photoIndex as number) >= data.photos.length) return fail("Result no longer exists.", 404);
      previous = data;
    }

    const imageBase = "/api/results/images/";
    async function photoUrl(value: string, side: "before" | "after") {
      if (!value.startsWith("data:")) {
        if (value.startsWith("/images/results/photos/") || value.startsWith(imageBase)) return value;
        throw new Error("Invalid result image path.");
      }
      const image = decodeImage(value);
      if (!image) throw new Error("Choose a JPG, PNG, or WebP image under 5 MB.");
      const path = `${id}/${crypto.randomUUID()}-${side}.${image.extension}`;
      const { error } = await client.storage.from(bucket).upload(path, image.bytes, { contentType: image.mime, upsert: false });
      if (error) throw new Error("Unable to upload the result image.");
      uploaded.push(path);
      return `${imageBase}${path}`;
    }

    const previousPhoto = editing ? (previous?.photos as ResultPhoto[])[photoIndex as number] : undefined;
    const photo: ResultPhoto = {
      ...previousPhoto,
      before: await photoUrl(entry.before, "before"),
      after: await photoUrl(entry.after, "after"),
      view: entry.view.trim(),
    };
    if (previousPhoto?.before !== photo.before || previousPhoto?.after !== photo.after) {
      delete photo.alignment;
      delete photo.combined;
    }
    if (entry.homepageTitle !== undefined) {
      if (entry.homepageTitle.trim()) photo.homepageTitle = entry.homepageTitle.trim();
      else delete photo.homepageTitle;
    }
    if (entry.homepageBefore !== undefined && entry.homepageAfter !== undefined) {
      if (entry.homepageBefore && entry.homepageAfter) {
        photo.homepageBefore = await photoUrl(entry.homepageBefore, "before");
        photo.homepageAfter = await photoUrl(entry.homepageAfter, "after");
      } else { delete photo.homepageBefore; delete photo.homepageAfter; }
    }
    const comparisonUnchanged = previousPhoto?.before === photo.before &&
      previousPhoto.after === photo.after && previousPhoto.view === photo.view &&
      previousPhoto.homepageBefore === photo.homepageBefore && previousPhoto.homepageAfter === photo.homepageAfter;
    const photos = editing ? [...(previous?.photos as ResultPhoto[])] : [];
    if (editing) {
      photos[photoIndex as number] = photo;
    } else {
      photos.push(photo);
    }
    const values = {
      title: entry.title.trim(),
      photos,
      is_published: comparisonUnchanged && previous?.is_published === true,
      updated_at: new Date().toISOString(),
    };
    let saved: Record<string, unknown> | null = null;
    if (editing) {
      const { data, error } = await db.from("treatment_results").update(values)
        .eq("id", id)
        .select("id,title,photos,source_pages,label_evidence,is_published").single();
      if (error) throw new Error("Unable to save the result.");
      saved = data;
    } else {
      const { data: last, error: orderError } = await db.from("treatment_results")
        .select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
      if (orderError) throw new Error("Unable to save the result.");
      const { data, error } = await db.from("treatment_results")
        .insert({ id, ...values, sort_order: (last?.sort_order ?? 0) + 1 })
        .select("id,title,photos,source_pages,label_evidence,is_published").single();
      if (error) throw new Error("Unable to save the result.");
      saved = data;
    }
    await recordServerAudit(request, db, editing ? "result.updated" : "result.created", "result", id);
    return Response.json({ result: asResult(saved as Record<string, unknown>) }, { headers });
  } catch (error) {
    if (uploaded.length) await db.storage.from(bucket).remove(uploaded);
    return fail(error instanceof Error ? error.message : "Unable to save the result.", 503);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Result editing is not allowed from this origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Expected JSON.", 415);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const { groupId, photoIndex }: { groupId: unknown; photoIndex: unknown } = await request.json();
    if (typeof groupId !== "string" || !/^[a-z0-9][a-z0-9-]{1,99}$/.test(groupId) || !Number.isInteger(photoIndex) || (photoIndex as number) < 0) {
      return fail("Invalid result selection.", 400);
    }
    const { data: row, error: readError } = await db.from("treatment_results")
      .select("id,title,photos,source_pages,label_evidence,is_published")
      .eq("id", groupId).maybeSingle();
    if (readError) return fail("Unable to load the result.", 503);
    if (!row || !Array.isArray(row.photos) || (photoIndex as number) >= row.photos.length) return fail("Result no longer exists.", 404);
    const photos = [...row.photos];
    photos.splice(photoIndex as number, 1);
    if (!photos.length) {
      // Preserve group references in archived records while removing its final comparison.
      const { error } = await db.from("treatment_results").update({ photos, is_published: false, updated_at: new Date().toISOString() }).eq("id", groupId);
      if (error) return fail("Unable to remove the result.", 503);
      await recordServerAudit(request, db, "result.removed", "result", groupId);
      return Response.json({ result: null, removedGroupId: groupId }, { headers });
    }
    const { data, error } = await db.from("treatment_results")
      .update({ photos, is_published: false, updated_at: new Date().toISOString() })
      .eq("id", groupId)
      .select("id,title,photos,source_pages,label_evidence,is_published").single();
    if (error) return fail("Unable to remove the comparison.", 503);
    await recordServerAudit(request, db, "result.updated", "result", groupId);
    return Response.json({ result: asResult(data as Record<string, unknown>), removedGroupId: groupId }, { headers });
  } catch {
    return fail("Unable to remove the result.", 503);
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdminEditorRequest(request))) return fail("Result editing is not allowed.", 403);
  const db = database();
  if (!db) return fail("Supabase is not configured.", 503);
  try {
    const body = await request.json() as { action?: unknown; order?: unknown; previousOrder?: unknown; id?: unknown; publish?: unknown; photoIndex?: unknown; showOnHomepage?: unknown; homepageOrder?: unknown };
    if (body.action === "reorder-homepage") {
      if (body.id !== undefined || body.publish !== undefined || body.photoIndex !== undefined || body.showOnHomepage !== undefined || body.homepageOrder !== undefined)
        return fail("Invalid homepage order.", 400);
      const result = await saveHomepageResultOrder(db, body.order, body.previousOrder);
      if (result.error) return fail(result.error, result.status);
      await recordServerAudit(request, db, "result.homepage_reordered", "result", "homepage");
      return Response.json({ results: result.results }, { headers });
    }
    if (body.action !== undefined) return fail("Invalid result action.", 400);
    if (typeof body.id !== "string" || !/^[a-z0-9][a-z0-9-]{1,99}$/.test(body.id))
      return fail("Invalid result status.", 400);
    if (body.showOnHomepage !== undefined || body.homepageOrder !== undefined) {
      const changingOrder = body.homepageOrder !== undefined;
      if (!Number.isInteger(body.photoIndex) || (body.photoIndex as number) < 0 || body.publish !== undefined ||
          (changingOrder
            ? body.showOnHomepage !== undefined || !Number.isSafeInteger(body.homepageOrder) || (body.homepageOrder as number) < 1
            : typeof body.showOnHomepage !== "boolean"))
        return fail("Invalid homepage selection.", 400);
      const { data: row, error: readError } = await db.from("treatment_results")
        .select("photos").eq("id", body.id).maybeSingle();
      if (readError) return fail("Unable to load result.", 503);
      if (!row || !Array.isArray(row.photos) || (body.photoIndex as number) >= row.photos.length)
        return fail("Comparison not found.", 404);
      const photos: ResultPhoto[] = [...row.photos];
      const selected = photos[body.photoIndex as number];
      if (changingOrder) {
        if (!selected.showOnHomepage) return fail("Select this comparison for the homepage before arranging it.", 409);
        photos[body.photoIndex as number] = { ...selected, homepageOrder: body.homepageOrder as number };
      } else {
        const photo = { ...selected, showOnHomepage: body.showOnHomepage as boolean };
        if (body.showOnHomepage && photo.homepageOrder === undefined) {
          const { data: rows, error: orderError } = await db.from("treatment_results").select("photos");
          if (orderError) return fail("Unable to load homepage order.", 503);
          const lastOrder = (rows ?? []).reduce((highest, row) => Array.isArray(row.photos)
            ? row.photos.reduce((last: number, item: ResultPhoto) => item.showOnHomepage && Number.isSafeInteger(item.homepageOrder)
              ? Math.max(last, item.homepageOrder!) : last, highest) : highest, 0);
          if (lastOrder >= Number.MAX_SAFE_INTEGER) return fail("Lower the highest homepage order before adding another comparison.", 409);
          photo.homepageOrder = lastOrder + 1;
        }
        photos[body.photoIndex as number] = photo;
      }
      const { data, error } = await db.from("treatment_results")
        .update({ photos, updated_at: new Date().toISOString() })
        .eq("id", body.id).eq("photos", JSON.stringify(row.photos))
        .select("id,title,photos,source_pages,label_evidence,is_published").maybeSingle();
      if (error) return fail("Unable to save homepage selection.", 503);
      if (!data) return fail("This result changed. Refresh and try again.", 409);
      await recordServerAudit(request, db, changingOrder ? "result.homepage_reordered" : body.showOnHomepage ? "result.homepage_added" : "result.homepage_removed", "result", body.id);
      return Response.json({ result: asResult(data) }, { headers });
    }
    if (typeof body.publish !== "boolean" || body.photoIndex !== undefined)
      return fail("Invalid result status.", 400);
    const { data, error } = await db.from("treatment_results").update({ is_published: body.publish, updated_at: new Date().toISOString() })
      .eq("id", body.id).select("id,title,photos,source_pages,label_evidence,is_published").maybeSingle();
    if (error) return fail("Unable to update result.", 503);
    if (!data) return fail("Result not found.", 404);
    await recordServerAudit(request, db, body.publish ? "result.published" : "result.unpublished", "result", body.id);
    return Response.json({ result: asResult(data) }, { headers });
  } catch { return fail("Invalid result status.", 400); }
}
