import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { treatmentCategories, type Treatment, type TreatmentCategory } from "@/data/treatments";
import type { ManagedTreatment } from "@/types/managed-treatment";

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase treatments configuration is missing.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function getManagedTreatments(): Promise<ManagedTreatment[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("treatments");
  const { data, error } = await database().from("treatments")
    .select("id,content,is_available,sort_order,created_at,updated_at")
    .eq("is_deleted", false)
    .order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (error) throw new Error(`Unable to load treatments: ${error.code || error.message}`);
  return data.map((row) => ({
    ...(row.content as Omit<ManagedTreatment, "id" | "isAvailable" | "sortOrder" | "createdAt" | "updatedAt">),
    id: row.id,
    isAvailable: row.is_available,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function getTreatmentCategories(): Promise<TreatmentCategory[]> {
  const items = await getManagedTreatments();
  return treatmentCategories.map((category) => ({
    ...category,
    groups: category.groups.map((group) => ({
      ...group,
      treatments: items
        .filter((item) => item.isAvailable && item.categorySlug === category.slug && item.groupSlug === group.slug)
        .map((item): Treatment => ({
          slug: item.slug, name: item.name, cardDescription: item.cardDescription,
          description: item.description, price: item.price, packagePrice: item.packagePrice,
          priceNote: item.priceNote, priceLabel: item.priceLabel, image: item.image,
          imageAvailable: item.imageAvailable, benefits: item.benefits,
          duration: item.duration, sessions: item.sessions, downtime: item.downtime,
          collection: item.collection,
        })),
    })).filter((group) => group.treatments.length > 0),
  })).filter((category) => category.groups.length > 0);
}
