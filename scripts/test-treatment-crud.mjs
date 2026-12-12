import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (process.env.TREATMENT_CRUD_TEST !== "1") throw new Error("Set TREATMENT_CRUD_TEST=1 to run the temporary Supabase CRUD test.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Supabase configuration is missing.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const suffix = randomUUID().slice(0, 8);
const id = `codex-treatment-check-${suffix}`;
const content = { slug: id, name: `Temporary Treatment Check ${suffix}`, categorySlug: "skin-enhancements",
  categoryName: "Skin Enhancements", groupSlug: "premium-elite-facials", groupName: "Premium & Elite Facials",
  description: "Temporary integration test. Not a clinic service.", cardDescription: "Temporary integration test.",
  price: "₱1", priceLabel: "Price", packagePrice: "", priceNote: "", image: "", imageAvailable: false,
  benefits: [], duration: "", sessions: "", downtime: "" };
const result = { added: false, edited: false, published: false, deleted: false, cleaned: false };
try {
  const added = await db.from("treatments").insert({ id, content, is_available: false, sort_order: 99999 }).select("id,content,is_available,sort_order").single();
  if (added.error) throw added.error;
  assert.equal(added.data.id, id);
  assert.equal(added.data.is_available, false);
  result.added = true;

  const edited = await db.from("treatments").update({ content: { ...content, description: "Edited temporary integration test.", price: "₱2", packagePrice: "2 sessions: ₱3" }, sort_order: 99998 })
    .eq("id", id).select("content,sort_order").single();
  if (edited.error) throw edited.error;
  assert.equal(edited.data.content.price, "₱2");
  assert.equal(edited.data.content.packagePrice, "2 sessions: ₱3");
  assert.equal(edited.data.sort_order, 99998);
  result.edited = true;

  const published = await db.from("treatments").update({ is_available: true }).eq("id", id).select("is_available").single();
  if (published.error) throw published.error;
  const visible = await db.from("treatments").select("id").eq("id", id).eq("is_available", true).eq("is_deleted", false).single();
  if (visible.error || !visible.data) throw visible.error ?? new Error("Published treatment was not visible.");
  result.published = true;

  const deleted = await db.from("treatments").update({ is_deleted: true, is_available: false }).eq("id", id).select("is_deleted").single();
  if (deleted.error) throw deleted.error;
  const hidden = await db.from("treatments").select("id").eq("id", id).eq("is_available", true).eq("is_deleted", false).maybeSingle();
  if (hidden.error) throw hidden.error;
  assert.equal(hidden.data, null);
  result.deleted = true;
} finally {
  const cleanup = await db.from("treatments").delete().eq("id", id).select("id");
  if (cleanup.error) throw cleanup.error;
  result.cleaned = true;
}
console.log(JSON.stringify(result));
