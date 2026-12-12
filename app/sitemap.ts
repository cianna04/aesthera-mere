import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site-origin";
import { getTreatmentCategories } from "@/lib/treatments";

const publicPages = [
  "/",
  "/about",
  "/contact",
  "/doctors",
  "/faq",
  "/privacy-policy",
  "/promos",
  "/results",
  "/terms",
  "/treatments",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = new Set(publicPages);

  for (const category of await getTreatmentCategories()) {
    const categoryPath = `/treatments/${encodeURIComponent(category.slug)}`;
    paths.add(categoryPath);

    for (const group of category.groups) {
      const groupPath = `${categoryPath}/${encodeURIComponent(group.slug)}`;
      paths.add(groupPath);

      for (const treatment of group.treatments) {
        paths.add(`${groupPath}/${encodeURIComponent(treatment.slug)}`);
      }
    }
  }

  return Array.from(paths, (path) => ({ url: new URL(path, SITE_ORIGIN).href }));
}
