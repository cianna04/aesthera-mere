import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "@playwright/test";

// Run against an isolated preview with seeded content, never the live admin database.
const previewUrl = process.env.ABOUT_VISUAL_URL;
test("visual editor supports direct typing, discard, publishing and safe asset editing", { skip: !previewUrl }, async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: "reduce" });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(previewUrl);
      const heading = page.getByRole("textbox", { name: "Main heading — Hero heading", exact: true });
      const italic = page.getByRole("textbox", { name: "Italic heading — Hero heading", exact: true });
      await expect(heading).toHaveText("Care with");
      await heading.fill("Care shaped around you");
      await heading.press("End");
      await heading.pressSequentially(" today");
      await expect(heading).toHaveText("Care shaped around you today");
      await italic.fill("Meaningful confidence.");
      await page.getByRole("button", { name: "Discard changes", exact: true }).click();
      await expect(heading).toHaveText("Care with");
      await expect(italic).toHaveText("lasting meaning.");

      let submitted;
      let submittedImages;
      await page.route("**/api/admin/about", async (route) => {
        submitted = route.request().postDataJSON().entries;
        submittedImages = route.request().postDataJSON().images;
        await route.fulfill({ json: { content: submitted.map((entry) => ({ ...entry, body: submittedImages?.[entry.id] ? "/images/about/uploaded.png" : entry.body, updatedAt: "Now" })) } });
      });
      await heading.fill("Published hero heading");
      const philosophy = page.getByRole("textbox", { name: "Main heading — Philosophy heading", exact: true });
      await philosophy.fill("Our philosophy, refined.");
      await page.getByRole("button", { name: "Save & publish", exact: true }).click();
      await expect(page.getByText("Changes saved and published. Refresh the public page to see them.", { exact: true })).toBeVisible();
      assert.deepEqual(submitted.map((entry) => entry.id).sort(), ["about-hero", "about-philosophy"]);
      await expect(page.getByRole("button", { name: "Save & publish", exact: true })).toBeDisabled();

      await page.getByRole("button", { name: "Edit clinic photo 1", exact: true }).click();
      const modal = page.getByRole("dialog", { name: "Edit photo", exact: true });
      await expect(modal).toBeVisible();
      await expect(modal).toHaveAttribute("aria-modal", "true");
      const bounds = await modal.boundingBox();
      assert.ok(Math.abs(bounds.x + bounds.width / 2 - width / 2) < 2, "Photo editor is centered");
      await expect(page.getByLabel("Image URL", { exact: true })).toHaveCount(0);
      await page.getByLabel("Upload image", { exact: true }).setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
      await expect(modal.getByRole("alert")).toContainText("JPG, PNG, or WebP");
      const dataUrl = await page.evaluate(() => { const canvas = document.createElement("canvas"); canvas.width = canvas.height = 16; const context = canvas.getContext("2d"); context.fillStyle = "#4C5534"; context.fillRect(0, 0, 16, 16); return canvas.toDataURL("image/png"); });
      const photo = { name: "clinic.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") };
      await page.getByLabel("Upload image", { exact: true }).setInputFiles(photo);
      await expect(modal.getByText("Selected: clinic.png", { exact: true })).toBeVisible();
      await modal.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(page.getByRole("button", { name: "Save & publish", exact: true })).toBeDisabled();

      await page.getByRole("button", { name: "Edit clinic photo 1", exact: true }).click();
      await page.getByLabel("Upload image", { exact: true }).setInputFiles(photo);
      await expect(modal.getByText("Selected: clinic.png", { exact: true })).toBeVisible();
      await modal.getByRole("button", { name: "Apply photo", exact: true }).click();
      await expect(modal).toHaveCount(0);
      const previewPhoto = page.getByLabel("Editable About Us page", { exact: true }).getByRole("img", { name: "Aesthera Mère clinic reception", exact: true });
      await expect(previewPhoto).toHaveAttribute("src", /^data:image\/png;base64,/);
      await page.getByRole("button", { name: "Discard changes", exact: true }).click();
      await expect(previewPhoto).not.toHaveAttribute("src", /^data:/);
      await page.getByRole("button", { name: "Edit clinic photo 1", exact: true }).click();
      await page.getByLabel("Upload image", { exact: true }).setInputFiles(photo);
      await expect(modal.getByText("Selected: clinic.png", { exact: true })).toBeVisible();
      await modal.getByRole("button", { name: "Apply photo", exact: true }).click();
      await page.getByRole("button", { name: "Save & publish", exact: true }).click();
      await expect(page.getByRole("button", { name: "Save & publish", exact: true })).toBeDisabled();
      assert.equal(submittedImages["about-image-1"], dataUrl);

      await page.getByRole("button", { name: "Edit Request Verification button", exact: true }).click();
      await expect(page.getByLabel("Call the current clinic phone number")).toBeChecked();
      await page.getByLabel("Button text", { exact: true }).fill("Ask our team");
      await page.getByRole("button", { name: "Done editing", exact: true }).click();
      await expect(page.getByRole("button", { name: "Edit Ask our team button", exact: true })).toBeVisible();

      await page.unroute("**/api/admin/about");
      await page.route("**/api/admin/about", (route) => route.fulfill({ status: 503, json: { error: "Temporary save failure" } }));
      await page.getByRole("button", { name: "Save & publish", exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: "Temporary save failure" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Edit Ask our team button", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Discard changes", exact: true }).click();
      await expect(page.getByRole("button", { name: "Edit Request Verification button", exact: true })).toBeVisible();

      const story = page.getByRole("textbox", { name: "Story paragraphs — Clinic story", exact: true });
      await story.fill("First edited paragraph.\n\nSecond edited paragraph.");
      await expect(story).toContainText("Second edited paragraph.");
      await page.getByRole("button", { name: "Discard changes", exact: true }).click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `tmp/about-visual-preview-${width}.png`, fullPage: true });
      assert.deepEqual(errors, [], `No browser runtime errors at ${width}px`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "No horizontal overflow");
      await page.close();
    }
  } finally { await browser.close(); }
});
