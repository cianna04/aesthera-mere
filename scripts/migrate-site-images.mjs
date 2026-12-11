import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Supabase configuration is missing.");

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const bucket = "site-images";
const root = fileURLToPath(new URL("../public/images/", import.meta.url));
const imageTypes = new Map([
  [".png", "image/png"], [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"],
  [".webp", "image/webp"], [".gif", "image/gif"], [".avif", "image/avif"],
]);

async function imageFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? imageFiles(path) : imageTypes.has(extname(path).toLowerCase()) ? [path] : [];
  }));
  return nested.flat();
}

const { data: existingBucket, error: bucketError } = await db.storage.getBucket(bucket);
if (bucketError && !/not found/i.test(bucketError.message)) throw bucketError;
if (existingBucket && !existingBucket.public) throw new Error(`${bucket} must be public.`);
if (!existingBucket) {
  const { error } = await db.storage.createBucket(bucket, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: [...new Set(imageTypes.values())],
  });
  if (error) throw error;
}

const icon = fileURLToPath(new URL("../app/icon.png", import.meta.url));
const files = process.argv.includes("--icon-only")
  ? [{ file: icon, path: "icon.png" }]
  : [
      ...(await imageFiles(root)).sort().map((file) => ({ file, path: relative(root, file).split(sep).join("/") })),
      { file: icon, path: "icon.png" },
    ];
let uploaded = 0;
for (const { file, path } of files) {
  const bytes = await readFile(file);
  const { error } = await db.storage.from(bucket).upload(path, bytes, {
    contentType: imageTypes.get(extname(file).toLowerCase()),
    upsert: false,
  });
  if (error && !/already exists|duplicate|conflict/i.test(error.message)) throw new Error(`${path}: ${error.message}`);
  if (!error) uploaded++;

  const { data, error: downloadError } = await db.storage.from(bucket).download(path);
  if (downloadError || !data) throw new Error(`${path}: upload verification failed: ${downloadError?.message}`);
  const remote = Buffer.from(await data.arrayBuffer());
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  if (hash(remote) !== hash(bytes)) throw new Error(`${path}: remote file differs from project file.`);
  console.log(`Verified ${path}`);
}

console.log(`Verified ${files.length} images in ${bucket}; uploaded ${uploaded}.`);
