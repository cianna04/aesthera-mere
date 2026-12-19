import { test, expect, type Page } from '@playwright/test';

async function load(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page.locator('main h1')).toBeVisible();
}

test('CL-HOM-001 Homepage hero and navigation', async ({ page, isMobile }) => {
  await load(page, '/');
  await expect(page.locator('main h1')).toContainText('Made Accessible');
  if (isMobile) {
    await page.getByRole('button', { name: 'Open menu', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
  }
  const links = await page.getByRole('navigation', { name: 'Main navigation', exact: true }).locator('a[href^="/"]').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('href')!).filter(href => !href.includes('#')))]);
  expect(links.length).toBeGreaterThan(0);
  for (const href of links) expect((await page.request.get(href)).status(), href).toBe(200);
});

test('CL-HOM-002 Homepage featured content', async ({ page }, testInfo) => {
  await load(page, '/');
  for (const section of ['#our-doctors', '#treatments', '#results', '#testimonials', '#promos']) {
    const target = page.locator(section);
    await expect(target).toBeAttached();
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeVisible();
    expect((await target.innerText()).trim().length).toBeGreaterThan(30);
    await testInfo.attach(section.slice(1), { body: await target.screenshot(), contentType: 'image/png' });
  }
  const broken = await page.locator('main img').evaluateAll(nodes => nodes.filter(img => img instanceof HTMLImageElement && img.complete && img.naturalWidth === 0).map(img => img.getAttribute('alt')));
  expect(broken).toEqual([]);
});

test('CL-TRT-001 Browse treatment categories and collections', async ({ page }) => {
  await load(page, '/treatments');
  const filters = page.locator('[aria-label="Treatment category filters"]');
  const hrefs = await filters.locator('a[href*="?category="]').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')!));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    await page.goto(href);
    await expect(filters.locator('a[aria-current="page"]')).toHaveAttribute('href', href);
    const cards = page.locator('main a[data-motion="card"]');
    await expect(cards.first()).toBeVisible();
    const category = new URL(href, 'http://local').searchParams.get('category');
    for (const link of await cards.evaluateAll(nodes => nodes.map(node => node.getAttribute('href')))) expect(link).toContain(`/treatments/${category}/`);
  }
  await filters.getByRole('link', { name: 'All Treatments', exact: true }).click();
  await expect(page.locator('main a[data-motion="card"]').first()).toBeVisible();
});

test('CL-TRT-002 Treatment details and booking handoff', async ({ page }, testInfo) => {
  await load(page, '/treatments');
  await page.locator('main a[data-motion="card"]').first().click();
  const card = page.locator('main article').first();
  await expect(card).toBeVisible();
  const name = await card.getByRole('heading').first().innerText();
  const details = card.getByRole('link', { name: 'View Details' });
  const href = await details.getAttribute('href');
  await details.click();
  await page.waitForURL(`**${href}`);
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'At a Glance' })).toBeVisible();
  const detail = page.locator('article').filter({ has: page.getByRole('heading', { name, exact: true, level: 1 }) });
  expect(await detail.innerText()).toContain('₱');
  await testInfo.attach('treatment-detail', { body: await detail.screenshot(), contentType: 'image/png' });
  await detail.getByRole('button', { name: 'Book an Appointment' }).click();
  await expect(page.getByRole('heading', { name: 'Book Your Appointment' })).toBeVisible();
  await expect(page.locator('#booking-treatment')).toHaveValue(name);
});

test('CL-HOM-003 Homepage booking modal opens and closes', async ({ page }) => {
  await load(page, '/');
  await page.locator('main').getByRole('button', { name: 'Book an Appointment' }).first().click();
  await expect(page.getByRole('heading', { name: 'Book Your Appointment' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Book Your Appointment' })).toBeHidden();
});

for (const path of ['/', '/treatments']) {
  test(`Responsive layout and runtime errors ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await load(page, path);
    await page.locator('footer').scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}
