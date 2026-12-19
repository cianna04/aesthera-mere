import type { SupabaseClient } from "@supabase/supabase-js";
import type { TreatmentResult } from "@/data/results";
import { homepageOrderReferences, isHomepageOrder, sameHomepageComparisons, sameHomepageOrder } from "@/lib/homepage-result-order";

const columns = "id,title,photos,source_pages,label_evidence,is_published";
type SavedRow = { id: string; title: string; photos: TreatmentResult["photos"]; source_pages: number[]; label_evidence: string; is_published: boolean };
const asResult = (row: SavedRow): TreatmentResult => ({ id: row.id, title: row.title, photos: row.photos, sourcePages: row.source_pages, labelEvidence: row.label_evidence, isPublished: row.is_published });

export async function saveHomepageResultOrder(db: SupabaseClient, order: unknown, previousOrder: unknown) {
  if (!isHomepageOrder(order) || !isHomepageOrder(previousOrder) || !sameHomepageComparisons(order, previousOrder))
    return { status: 400, error: "Invalid homepage order." };
  const { data, error } = await db.from("treatment_results").select(columns).order("sort_order").order("id");
  if (error) return { status: 503, error: "Unable to load homepage comparisons." };
  const rows = data as SavedRow[];
  const current = homepageOrderReferences(rows.map(asResult), true);
  if (!sameHomepageOrder(previousOrder, current))
    return { status: 409, error: "Homepage comparisons changed. Close this preview and refresh before arranging again." };

  const changed: { original: SavedRow; saved: SavedRow }[] = [];
  try {
    for (const row of rows) {
      const photos = row.photos.map((photo, photoIndex) => {
        const index = order.findIndex((item) => item.groupId === row.id && item.photoIndex === photoIndex);
        return index < 0 ? photo : { ...photo, homepageOrder: index + 1 };
      });
      if (JSON.stringify(photos) === JSON.stringify(row.photos)) continue;
      const { data: saved, error: updateError } = await db.from("treatment_results")
        .update({ photos, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("photos", JSON.stringify(row.photos)).eq("is_published", row.is_published)
        .select(columns).maybeSingle();
      if (updateError || !saved) throw new Error(updateError ? "save" : "conflict");
      changed.push({ original: row, saved: saved as SavedRow });
    }
    const { data: verified, error: verifyError } = await db.from("treatment_results").select(columns).order("sort_order").order("id");
    if (verifyError || !sameHomepageOrder(homepageOrderReferences((verified as SavedRow[]).map(asResult), true), order))
      throw new Error("conflict");
    return { status: 200, results: (verified as SavedRow[]).map(asResult) };
  } catch {
    // Restore only our writes, without overwriting a later edit by another editor.
    let restored = true;
    for (const change of changed.reverse()) {
      const { data: reset, error: resetError } = await db.from("treatment_results")
        .update({ photos: change.original.photos, updated_at: new Date().toISOString() })
        .eq("id", change.original.id).eq("photos", JSON.stringify(change.saved.photos)).select("id").maybeSingle();
      if (resetError || !reset) restored = false;
    }
    return { status: 409, error: restored
      ? "Order was not saved. Refresh and try again."
      : "Another editor changed these comparisons while saving. Refresh to review the current homepage order." };
  }
}
