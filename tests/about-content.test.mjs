import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const seed = JSON.parse(readFileSync(new URL("../data/content-seed.json", import.meta.url), "utf8"));

function loadAboutPage(entries) {
  const source = ts.transpileModule(readFileSync(new URL("../app/about/page.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const imports = {
    react: React,
    "react/jsx-runtime": jsxRuntime,
    "next/image": { default: ({ src, alt }) => React.createElement("img", { src, alt }) },
    "next/link": { default: ({ children, href }) => React.createElement("a", { href }, children) },
    "@/components/Icons": { ChevronRightIcon: () => null },
    "@/components/PublicPageFallback": { default: () => null },
    "@/lib/site-content": {
      getContentEntries: async () => entries,
      publishedContent: (items, id) => {
        const entry = items.find((item) => item.id === id && item.status === "published");
        if (!entry) throw new Error(`Missing published entry: ${id}`);
        return entry;
      },
    },
    "@/lib/public-content": { getPublicClinicDetails: async () => ({ phoneHref: "tel:+639000000000" }) },
  };
  const shared = {};
  runInNewContext(ts.transpileModule(readFileSync(new URL("../components/AboutPageContent.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports: shared, require: (name) => imports[name] });
  imports["@/components/AboutPageContent"] = { default: shared.default };
  runInNewContext(source, {
    exports,
    require: (name) => {
      assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`);
      return imports[name];
    },
  });
  const render = async () => {
    const content = exports.default().props.children;
    return renderToStaticMarkup(await content.type(content.props));
  };
  render.metadata = exports.generateMetadata;
  return render;
}

test("all About page fields reflect edited content, links, photos and metadata", async () => {
  const entries = structuredClone(seed);
  const editable = entries.filter((entry) => entry.category === "About Us" && !entry.id.startsWith("about-home-"));
  for (const entry of editable) {
    entry.title = `Edited ${entry.id} title`;
    entry.body = entry.id.startsWith("about-image-") ? `/images/about/${entry.id}.png`
      : ["about-visit", "about-coverage", "about-verification"].includes(entry.id) ? `/contact?from=${entry.id}`
      : `Edited ${entry.id} body`;
  }
  const render = loadAboutPage(entries);
  const html = await render();
  for (const entry of editable.filter((item) => item.id !== "about-seo")) {
    assert.ok(html.includes(entry.body), `${entry.id} body is connected`);
    if (!["about-intro", "about-story-label", "about-philosophy-label", "about-quote", "about-credentials-label", "about-partners-label"].includes(entry.id)) {
      assert.ok(html.includes(entry.title), `${entry.id} title is connected`);
    }
  }
  const metadata = await render.metadata();
  assert.equal(metadata.title, "Edited about-seo title");
  assert.equal(metadata.description, "Edited about-seo body");
  assert.match(html, /italic text-\[#7A8560\]">Edited about-hero body/);
  assert.match(html, /italic text-\[#7A8560\]">Edited about-philosophy body/);
});

test("verification button follows clinic phone until a custom link is saved", async () => {
  const entries = structuredClone(seed);
  const render = loadAboutPage(entries);
  assert.match(await render(), /href="tel:\+639000000000"/);
  entries.find((entry) => entry.id === "about-verification").body = "https://example.com/contact";
  assert.match(await render(), /href="https:\/\/example.com\/contact"/);
});

for (const id of ["about-story", "about-mission", "about-vision"]) {
  test(`About page renders current published title and body for ${id} on refresh`, async () => {
    const entries = structuredClone(seed);
    const render = loadAboutPage(entries);
    const entry = entries.find((item) => item.id === id);
    const originalTitle = entry.title;
    const originalBody = entry.body;
    assert.ok((await render()).includes(originalTitle));

    entry.title = `Updated ${id} heading`;
    entry.body = `Updated ${id} first paragraph.\n\nUpdated ${id} second paragraph.`;
    const html = await render();
    assert.ok(html.includes(entry.title));
    for (const paragraph of entry.body.split("\n\n")) assert.ok(html.includes(paragraph));
    assert.ok(!html.includes(originalTitle));
    assert.ok(!html.includes(originalBody.split("\n\n")[0]));
  });
}
