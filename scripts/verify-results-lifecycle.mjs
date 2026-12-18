import { createClient } from "@supabase/supabase-js";

const origin = process.env.LOCAL_SITE_ORIGIN ?? "http://localhost:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Supabase configuration is missing.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let id;

async function request(method, body) {
  const response = await fetch(`${origin}/api/admin/results`, {
    method,
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${method} failed (${response.status}): ${result.error}`);
  return result;
}

try {
  const created = await request("POST", { entry: {
    title: "Ultraformer MPT",
    view: "Temporary verification comparison",
    before: "/images/results/photos/ultraformer-01-before.webp",
    after: "/images/results/photos/ultraformer-01-after.webp",
  } });
  id = created.result.id;
  if (created.result.photos.length !== 1) throw new Error("New result comparison is missing.");

  const removed = await request("DELETE", { groupId: id, photoIndex: 0 });
  if (removed.result !== null) throw new Error("Removing the last comparison did not remove its group from the workspace.");
  const { data, error } = await db.from("treatment_results").select("photos,is_published").eq("id", id).single();
  if (error || data?.is_published !== false || data.photos.length !== 0) throw new Error("Removed comparison is still saved or published.");
  console.log("Verified local add and removal; the saved comparison was removed and its group unpublished.");
} finally {
  if (id) {
    const { error } = await db.from("treatment_results").delete().eq("id", id);
    if (error) throw new Error(`Unable to remove verification row: ${error.message}`);
  }
  console.log("Temporary result removed.");
}
