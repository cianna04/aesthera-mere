import { createClient } from "@supabase/supabase-js";
import { treatmentCategories } from "../data/treatments.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Supabase configuration is missing.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: rows, error } = await db.from("treatments").select("id,content,is_available,is_deleted,sort_order").order("sort_order").limit(2000);
if (error) throw error;
const active = rows.filter((row) => !row.is_deleted);
const categories = new Map(treatmentCategories.map((category) => [category.slug, category]));
const paths = new Map();
const problems = [];
for (const row of active) {
  const item = row.content;
  const category = categories.get(item?.categorySlug);
  const group = category?.groups.find((entry) => entry.slug === item?.groupSlug);
  if (!category || !group || item.categoryName !== category.name || item.groupName !== group.title) problems.push(`${row.id}: invalid category or collection`);
  if (!item?.name || !item?.description || !item?.priceLabel) problems.push(`${row.id}: missing name, description, or price label`);
  if (row.is_available && !item?.price) problems.push(`${row.id}: published without price`);
  if (!Number.isInteger(row.sort_order) || row.sort_order < 0) problems.push(`${row.id}: invalid sort order`);
  const path = `${item?.categorySlug}/${item?.groupSlug}/${item?.slug}`;
  if (paths.has(path)) problems.push(`${row.id}: public path collides with ${paths.get(path)}`);
  paths.set(path, row.id);
}
const { data: packages, error: packageError } = await db.from("promotion_packages").select("id,menu").eq("id", "main").maybeSingle();
const packageCategories = Array.isArray(packages?.menu) ? packages.menu : [];
const packageCollections = packageCategories.flatMap((category) => Array.isArray(category.collections) ? category.collections : []);
const packageRows = packageCollections.flatMap((collection) => Array.isArray(collection.rows) ? collection.rows : []);
for (const row of packageRows) {
  if (!row.name || !Number.isFinite(row.singlePrice) || row.singlePrice <= 0 ||
    !Number.isFinite(row.offerPrice) || row.offerPrice <= 0 ||
    !Number.isInteger(row.includedSessions) || row.includedSessions < 1) problems.push(`package row: invalid name, price, or session count`);
}
const summary = {
  treatmentRows: rows.length, active: active.length, available: active.filter((row) => row.is_available).length,
  unavailable: active.filter((row) => !row.is_available).length, deleted: rows.length - active.length,
  categories: [...new Set(active.map((row) => row.content?.categorySlug))],
  withPackagePrice: active.filter((row) => row.content?.packagePrice).length,
  duplicateSortOrders: active.length - new Set(active.map((row) => row.sort_order)).size,
  promotionPackages: packageError ? `unavailable: ${packageError.code || packageError.message}` : packages ? "configured" : "missing",
  packageCategories: packageCategories.length, packageCollections: packageCollections.length, packageRows: packageRows.length,
  problems: problems.slice(0, 100), totalProblems: problems.length,
};
console.log(JSON.stringify(summary, null, 2));
