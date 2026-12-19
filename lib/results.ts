import "server-only";

import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import type { ResultPhoto, TreatmentResult } from "@/data/results";
import { isResultAlignment } from "@/data/result-alignment";

type ResultRow = {
  id: string;
  title: string;
  photos: unknown;
  source_pages: number[];
  label_evidence: string;
};

function isResultPhoto(value: unknown): value is ResultPhoto {
  if (!value || typeof value !== "object") return false;
  const photo = value as Record<string, unknown>;
  return typeof photo.before === "string" && typeof photo.after === "string" &&
    typeof photo.view === "string" &&
    (photo.layout === undefined || photo.layout === "stacked") &&
    (photo.combined === undefined || typeof photo.combined === "boolean") &&
    (photo.showOnHomepage === undefined || typeof photo.showOnHomepage === "boolean") &&
    (photo.homepageOrder === undefined || (Number.isSafeInteger(photo.homepageOrder) && (photo.homepageOrder as number) > 0)) &&
    (photo.homepageTitle === undefined || (typeof photo.homepageTitle === "string" && photo.homepageTitle.length <= 180)) &&
    ((photo.homepageBefore === undefined && photo.homepageAfter === undefined) ||
      (typeof photo.homepageBefore === "string" && photo.homepageBefore.length > 0 && typeof photo.homepageAfter === "string" && photo.homepageAfter.length > 0)) &&
    (photo.alignment === undefined || isResultAlignment(photo.alignment));
}

export async function getTreatmentResults(includeDrafts = false): Promise<TreatmentResult[]> {
  await io();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase results configuration is missing.");

  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let query = db.from("treatment_results").select("id,title,photos,source_pages,label_evidence,is_published");
  if (!includeDrafts) query = query.eq("is_published", true);
  const { data, error } = await query
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(`Unable to load treatment results: ${error.code || error.message}`);

  return (data as ResultRow[]).map((row) => {
    if (!Array.isArray(row.photos) || !row.photos.every(isResultPhoto)) {
      throw new Error(`Invalid result photos for ${row.id}.`);
    }
    return {
      id: row.id,
      title: row.title,
      photos: row.photos,
      sourcePages: row.source_pages,
      labelEvidence: row.label_evidence,
      isPublished: (row as ResultRow & { is_published: boolean }).is_published,
    };
  });
}
