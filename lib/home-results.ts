import type { TreatmentResult } from "@/data/results";

export type HomeResult =
  | { id: string; title: string; kind: "combined"; combined: string }
  | { id: string; title: string; kind: "split"; before: string; after: string; layout?: "stacked" };

export function featuredHomeResults(results: TreatmentResult[]): HomeResult[] {
  return results.filter((result) => result.isPublished === true)
    .flatMap((result) => result.photos.map((photo, index) => ({ result, photo, index })))
    .filter(({ photo }) => photo.showOnHomepage === true)
    .sort((a, b) => compareHomepageOrder(a.photo, b.photo))
    .map(({ result, photo, index }): HomeResult => {
      const shared = { id: `${result.id}-${index}`, title: photo.homepageTitle?.trim() || result.title };
      const homepagePictures = Boolean(photo.homepageBefore && photo.homepageAfter);
      return photo.combined && !homepagePictures
        ? { ...shared, kind: "combined", combined: photo.before }
        : { ...shared, kind: "split", before: photo.homepageBefore || photo.before, after: photo.homepageAfter || photo.after, layout: homepagePictures ? undefined : photo.layout };
    });
}

export function compareHomepageOrder(a: { homepageOrder?: number }, b: { homepageOrder?: number }) {
  return (a.homepageOrder ?? Number.MAX_SAFE_INTEGER) - (b.homepageOrder ?? Number.MAX_SAFE_INTEGER);
}
