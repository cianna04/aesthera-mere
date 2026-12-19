import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

// Read-only verification of the photos saved through the superadmin editor.
const root = path.resolve(import.meta.dirname, "..");
const selection = JSON.parse(await fs.readFile(path.join(import.meta.dirname, "treatment-photo-selection.json"), "utf8"));
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Supabase configuration is missing.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const { data: rows, error } = await db.from("treatments").select("id,content,is_available").eq("is_deleted", false);
if (error) throw error;
const categoryModels = new Set();
const photos = new Map();
for (const [slug, name] of Object.entries(selection.assignments)) {
  const matches = rows.filter((row) => row.content.slug === slug);
  if (matches.length !== 1) throw new Error(`Expected one record for ${slug}`);
  const row = matches[0];
  const modelKey = `${row.content.categorySlug}/${selection.models[name]}`;
  if (categoryModels.has(modelKey)) throw new Error(`Repeated model within category: ${slug}`);
  categoryModels.add(modelKey);
  if (!photos.has(name)) {
    const bytes = await fs.readFile(path.join(root, selection.directory, `${name}.webp`));
    const metadata = await sharp(bytes).metadata();
    if (metadata.width !== selection.width || metadata.height !== selection.height || metadata.format !== "webp") {
      throw new Error(`Invalid size or format: ${name}`);
    }
    photos.set(name, hash(bytes));
  }
  if (row.content.imageAvailable !== true) throw new Error(`Photo not enabled: ${slug}`);
  const response = await fetch(row.content.image);
  if (!response.ok) throw new Error(`Public image does not load: ${slug}`);
  if (hash(Buffer.from(await response.arrayBuffer())) !== photos.get(name)) throw new Error(`Uploaded photo does not match selection: ${slug}`);
  console.log(`Verified: ${slug}`);
}
console.log(`${Object.keys(selection.assignments).length} public photos match the selected files; ${photos.size} 1200×900 WebP assets; no repeated new model within a category.`);
