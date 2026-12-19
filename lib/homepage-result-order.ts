import type { TreatmentResult } from "@/data/results";

export type HomepageComparisonRef = { groupId: string; photoIndex: number; before: string; after: string };

export function homepageOrderReferences(results: TreatmentResult[], includeDrafts = false): HomepageComparisonRef[] {
  return results.filter((result) => includeDrafts || result.isPublished === true)
    .flatMap((result) => result.photos.map((photo, photoIndex) => ({ result, photo, photoIndex })))
    .filter(({ photo }) => photo.showOnHomepage === true)
    .sort((a, b) => (a.photo.homepageOrder ?? Number.MAX_SAFE_INTEGER) - (b.photo.homepageOrder ?? Number.MAX_SAFE_INTEGER))
    .map(({ result, photo, photoIndex }) => ({ groupId: result.id, photoIndex, before: photo.before, after: photo.after }));
}

export function isHomepageOrder(value: unknown): value is HomepageComparisonRef[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 200) return false;
  const keys = new Set<string>();
  return value.every((item) => {
    if (!item || typeof item !== "object" || typeof item.groupId !== "string" ||
        !/^[a-z0-9][a-z0-9-]{1,99}$/.test(item.groupId) || !Number.isSafeInteger(item.photoIndex) || item.photoIndex < 0 ||
        typeof item.before !== "string" || item.before.length === 0 || item.before.length > 2048 ||
        typeof item.after !== "string" || item.after.length === 0 || item.after.length > 2048) return false;
    const key = `${item.groupId}:${item.photoIndex}`;
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

export function sameHomepageOrder(a: HomepageComparisonRef[], b: HomepageComparisonRef[]) {
  return a.length === b.length && a.every((item, index) => {
    const other = b[index];
    return item.groupId === other.groupId && item.photoIndex === other.photoIndex && item.before === other.before && item.after === other.after;
  });
}

export function sameHomepageComparisons(a: HomepageComparisonRef[], b: HomepageComparisonRef[]) {
  const byKey = (items: HomepageComparisonRef[]) => [...items].sort((x, y) =>
    x.groupId.localeCompare(y.groupId) || x.photoIndex - y.photoIndex);
  return sameHomepageOrder(byKey(a), byKey(b));
}
