import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { randomUUID } from "node:crypto";

const seed = JSON.parse(readFileSync(new URL("../data/content-seed.json", import.meta.url), "utf8"));
function load(path, imports, globals = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  runInNewContext(source, { exports, URL, Response, Buffer, crypto: { randomUUID }, ...globals, require(name) {
    assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`);
    return imports[name];
  } });
  return exports;
}
const about = load("../lib/about-content.ts", { "@/data/content-seed.json": { default: seed } });
const supabaseUrl = "https://storage.example.test";
const entry = (id, body = "New body") => ({ id, title: "New title", body });

test("editor covers every About default exactly once and keeps saved text", () => {
  const ids = about.aboutSections.flatMap((section) => section.fields.map((field) => field.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), seed.filter((item) => item.category === "About Us").map((item) => item.id).sort());
  const saved = { ...seed[0], title: "Previously saved story" };
  const result = about.withAboutDefaults([saved]);
  assert.equal(result.find((item) => item.id === saved.id).title, saved.title);
  assert.equal(result.length, ids.length);
});

test("About validation rejects unknown IDs, duplicates, empty fields and unsafe URLs", () => {
  for (const changes of [[], [entry("faq-test")], [entry("about-hero"), entry("about-hero")],
    [entry("about-story", " ")], [{ ...entry("about-hero"), title: "" }],
    [entry("about-visit", "javascript:alert(1)")], [entry("about-coverage", "//example.com")],
    [entry("about-image-1", "https://other.example.test/photo.png")]]) {
    assert.equal(about.parseAboutChanges(changes, supabaseUrl), null);
  }
  for (const [id, body] of [["about-image-1", "/images/about/photo.png"],
    ["about-image-2", `${supabaseUrl}/storage/v1/object/public/site-images/photo.png`],
    ["about-verification", "clinic-phone"], ["about-verification", "tel:+639000000000"],
    ["about-visit", "/contact"], ["about-coverage", "https://example.com/contact"]]) {
    assert.ok(about.parseAboutChanges([entry(id, body)], supabaseUrl));
  }
});

function fixture() {
  let rows = [];
  let authorized = true;
  let storageError = false;
  const calls = [];
  const uploads = [], removed = [];
  let failUploadAt = 0;
  const db = { storage: { from: (bucket) => {
    assert.equal(bucket, "site-images");
    return {
      upload: async (path, bytes, options) => {
        uploads.push({ path, bytes, options });
        return { error: uploads.length === failUploadAt ? { message: "fixture" } : null };
      },
      getPublicUrl: (path) => ({ data: { publicUrl: `${supabaseUrl}/storage/v1/object/public/site-images/${path}` } }),
      remove: async (paths) => { removed.push(...paths); return { error: null }; },
    };
  } }, from: () => ({
    upsert(updates) {
      return { select: async () => {
        calls.push(updates);
        if (storageError) return { data: null, error: { code: "fixture" } };
        rows = [...rows.filter((row) => !updates.some((update) => update.id === row.id)), ...structuredClone(updates)];
        return { data: updates, error: null };
      } };
    },
    select() {
      const query = { eq: () => query, order: () => query,
        then: (resolve) => resolve({ data: structuredClone(rows), error: null }) };
      return query;
    },
  }) };
  const site = load("../lib/site-content.ts", {
    "server-only": {}, "next/cache": { io: async () => {} },
    "@supabase/supabase-js": { createClient: () => db }, "@/lib/about-content": about,
  }, { process: { env: { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl, SUPABASE_SECRET_KEY: "fixture" } } });
  const route = load("../app/api/admin/about/route.ts", {
    "@supabase/supabase-js": { createClient: () => db },
    "@/lib/admin-editor-origin": { isAdminEditorRequest: async () => authorized },
    "@/lib/about-content": about, "@/lib/site-content": site,
    "@/lib/server-audit": { recordServerAudit: async () => {} },
  }, { process: { env: { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl, SUPABASE_SECRET_KEY: "fixture" } } });
  const save = (entries, images) => route.PUT(new Request("https://clinic.test/api/admin/about", {
    method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ entries, images }),
  }));
  return { site, save, calls, uploads, removed, failUpload: (number) => { failUploadAt = number; }, deny: () => { authorized = false; }, fail: () => { storageError = true; } };
}

test("saving a section persists all its fields and refresh reads saved values", async () => {
  const { site, save, calls } = fixture();
  assert.equal((await site.getContentEntries()).find((item) => item.id === "about-hero").title, "Care with");
  const response = await save([entry("about-hero", "Updated italic heading"), entry("about-intro", "Updated introduction")]);
  assert.equal(response.status, 200);
  assert.equal(calls.length, 1, "One atomic database write per section");
  const refreshed = await site.getContentEntries();
  assert.equal(refreshed.find((item) => item.id === "about-hero").title, "New title");
  assert.equal(refreshed.find((item) => item.id === "about-hero").body, "Updated italic heading");
  assert.equal(refreshed.find((item) => item.id === "about-intro").body, "Updated introduction");
  assert.equal(refreshed.find((item) => item.id === "about-story").body, seed[0].body);
});

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
const photo = (number) => entry(`about-image-${number}`, `/images/about/about${number}.png`);

test("photo uploads are stored with unique paths and the saved URL is read on refresh", async () => {
  const fixtureData = fixture();
  const response = await fixtureData.save([photo(1), photo(2)], { "about-image-1": png, "about-image-2": png });
  assert.equal(response.status, 200);
  assert.equal(fixtureData.uploads.length, 2);
  assert.notEqual(fixtureData.uploads[0].path, fixtureData.uploads[1].path);
  assert.equal(fixtureData.uploads[0].options.contentType, "image/png");
  const refreshed = await fixtureData.site.getContentEntries();
  assert.equal(refreshed.find((item) => item.id === "about-image-1").body, `${supabaseUrl}/storage/v1/object/public/site-images/${fixtureData.uploads[0].path}`);
  assert.equal(fixtureData.removed.length, 0);
});

test("invalid, oversized and unauthorized uploads never reach storage", async () => {
  for (const images of [{ "about-hero": png }, { "about-image-2": png },
    { "about-image-1": "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" },
    { "about-image-1": "data:image/png;base64,ZmFrZQ==" },
    { "about-image-1": `data:image/png;base64,${Buffer.alloc(about.aboutImageMaxBytes + 1).toString("base64")}` }]) {
    const fixtureData = fixture();
    assert.equal((await fixtureData.save([photo(1)], images)).status, 400);
    assert.equal(fixtureData.uploads.length, 0);
    assert.equal(fixtureData.calls.length, 0);
  }
  const denied = fixture(); denied.deny();
  assert.equal((await denied.save([photo(1)], { "about-image-1": png })).status, 403);
  assert.equal(denied.uploads.length, 0);
});

test("failed database saves and partial upload failures remove only newly uploaded files", async () => {
  const failed = fixture(); failed.fail();
  assert.equal((await failed.save([photo(1)], { "about-image-1": png })).status, 503);
  assert.deepEqual(failed.removed, failed.uploads.map((item) => item.path));
  const partial = fixture(); partial.failUpload(2);
  assert.equal((await partial.save([photo(1), photo(2)], { "about-image-1": png, "about-image-2": png })).status, 503);
  assert.deepEqual(partial.removed, [partial.uploads[0].path]);
  assert.equal(partial.calls.length, 0);
});

test("unauthorized and invalid saves never write, and storage errors are reported", async () => {
  const denied = fixture(); denied.deny();
  assert.equal((await denied.save([entry("about-hero")])).status, 403);
  assert.equal(denied.calls.length, 0);
  const invalid = fixture();
  assert.equal((await invalid.save([entry("about-visit", "javascript:alert(1)")])).status, 400);
  assert.equal(invalid.calls.length, 0);
  const failed = fixture(); failed.fail();
  assert.equal((await failed.save([entry("about-hero")])).status, 503);
  assert.equal((await failed.site.getContentEntries()).find((item) => item.id === "about-hero").title, "Care with");
});
