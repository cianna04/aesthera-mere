import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

async function open(page: Page, path: string) {
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator('main h1')).toBeVisible();
}

test.afterEach(async ({ page }, info) => {
  await mkdir('test-results/evidence', { recursive: true });
  await page.screenshot({ path: `test-results/evidence/${info.title.split(' ')[0]}-${info.project.name}.png` });
});

test('CL-DOC-001 Doctor profiles and booking', async ({ page }) => {
  await open(page, '/doctors');
  const profiles = page.locator('main section[id]').filter({ has: page.getByRole('button', { name: 'Book an Appointment' }) });
  await expect(profiles.first()).toBeVisible();
  expect(await profiles.count()).toBeGreaterThan(0);
  for (const profile of await profiles.all()) {
    await profile.scrollIntoViewIfNeeded();
    await expect(profile.locator('h2').first()).toBeVisible();
    await expect(profile.getByRole('heading', { name: 'Education & Credentials' })).toBeVisible();
    await profile.getByRole('button', { name: 'Book an Appointment' }).click();
    await expect(page.locator('#booking-doctor')).not.toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(page.locator('#booking-doctor')).toBeHidden();
  }
  await profiles.first().scrollIntoViewIfNeeded();
});

test('CL-RES-001 Results treatment filter', async ({ page }) => {
  page.setDefaultTimeout(10000);
  await open(page, '/results');
  const filter = page.getByRole('button', { name: /^Filter results by treatment:/ });
  await filter.click();
  const options = await page.locator('#results-filter-options button').allTextContents();
  expect(options.length).toBeGreaterThan(1);
  for (const name of options.slice(1)) {
    await page.locator('#results-filter-options').getByRole('button', { name, exact: true }).click();
    await expect(filter).toHaveAccessibleName(`Filter results by treatment: ${name}`);
    const cards = page.getByRole('button', { name: /^View .*:/ });
    await expect(cards.first()).toBeVisible();
    for (const label of await cards.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))) expect(label).toContain(`View ${name}:`);
    await filter.click();
  }
  await page.locator('#results-filter-options').getByRole('button', { name: 'All treatments', exact: true }).click();
});

test('CL-RES-003 Photo slider keyboard controls', async ({ page }) => {
  await open(page, '/results');
  await page.getByRole('button', { name: /^View .*:/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('img', { name: /^After / })).toBeVisible();
  const slider = dialog.getByRole('slider');
  await slider.focus();
  await slider.press('Home');
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', '1% before photo visible');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('CL-RES-004 Photo slider pointer controls and closing', async ({ page }) => {
  await open(page, '/results');
  await page.getByRole('button', { name: /^View .*:/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const slider = dialog.getByRole('slider');
  const box = await slider.boundingBox();
  expect(box).not.toBeNull();
  await slider.click({ position: { x: box!.width * 0.75, y: box!.height / 2 } });
  expect(Number(await slider.inputValue())).toBeGreaterThan(65);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('CL-PRO-001 Promo details and booking', async ({ page }) => {
  await open(page, '/promos');
  const card = page.getByRole('button', { name: /^View .* details$/ }).first();
  await expect(card).toBeVisible();
  const title = (await card.getAttribute('aria-label'))!.replace(/^View /, '').replace(/ details$/, '');
  await card.click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#promo-detail-title') });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('#promo-detail-title')).toHaveText(title);
  await expect(dialog.getByRole('region', { name: 'Promotion pricing' })).toContainText('₱');
  await dialog.getByRole('button', { name: 'Avail This Promo' }).click();
  await expect(page.locator('#booking-treatment')).toHaveValue(title);
  await page.keyboard.press('Escape');
  await expect(page.locator('#booking-treatment')).toBeHidden();
  await page.getByRole('button', { name: 'Close promo details' }).click();
  await expect(dialog).toBeHidden();
});

test('CL-PRO-002 Promo categories and package lists', async ({ page }) => {
  await open(page, '/promos');
  for (const name of ['Facials & Skin', 'Laser Treatments', 'Injectables', 'Lifting & Contouring', 'Wellness', 'All Promos & Deals']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: /^Active Offers/ })).toBeVisible();
    const heading = await page.getByRole('heading', { name: /^Active Offers/ }).innerText();
    if (heading.includes('(0)')) await expect(page.getByText('No active promos in this category', { exact: true })).toBeVisible();
    else await expect(page.getByRole('button', { name: /^View .* details$/ }).first()).toBeVisible();
  }
  const tabs = page.getByRole('tablist', { name: 'Package categories' }).getByRole('tab');
  expect(await tabs.count()).toBeGreaterThan(0);
  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#package-category-panel')).toBeVisible();
    await expect(page.locator('#package-category-panel')).toContainText('₱');
  }
});

test('CL-TES-001 Client reviews and next review button', async ({ page }) => {
  await open(page, '/');
  const reviews = page.locator('#testimonials');
  await reviews.scrollIntoViewIfNeeded();
  const active = reviews.locator('[aria-live="polite"] > [aria-hidden="false"]');
  await expect(active.locator('blockquote')).toBeVisible();
  await expect(active.locator('p').first()).not.toBeEmpty();
  const rating = active.locator('[aria-label$="out of 5 stars"]');
  if (await rating.count()) await expect(rating).toHaveAttribute('aria-label', /^[1-5] out of 5 stars$/);
  const next = reviews.getByRole('button', { name: 'Next featured testimonial' });
  if (await next.count()) {
    const before = await active.locator('blockquote').innerText();
    await next.click();
    await expect(active.locator('blockquote')).not.toHaveText(before);
  }
});

test('CL-ABT-001 Clinic information and contact link', async ({ page }) => {
  await open(page, '/about');
  for (const id of ['story-title', 'philosophy-title', 'facility-title', 'credentials-title']) {
    const heading = page.locator(`#${id}`);
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
    const section = heading.locator('xpath=ancestor::section[1]');
    expect((await section.innerText()).trim().length).toBeGreaterThan((await heading.innerText()).trim().length);
  }
  const contact = page.locator('main a[href="/contact"]:visible').first();
  await contact.click();
  await page.waitForURL('**/contact');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await open(page, '/about');
});

for (const [id, path] of [['CL-DOC-002', '/doctors'], ['CL-RES-002', '/results'], ['CL-PRO-003', '/promos'], ['CL-ABT-002', '/about']]) {
  test(`${id} Page layout and pictures ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await open(page, path);
    const images = page.locator('main img');
    for (const image of await images.all()) {
      await image.scrollIntoViewIfNeeded();
      await expect(image).toHaveJSProperty('complete', true);
      expect(await image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
    await page.locator('main h1').scrollIntoViewIfNeeded();
  });
}
