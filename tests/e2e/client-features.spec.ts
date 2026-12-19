import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

async function open(page: Page, path: string) {
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator('main h1')).toBeVisible();
  const reject = page.getByRole('button', { name: 'Reject Optional Cookies', exact: true });
  if (await reject.isVisible()) await reject.click();
}
test.afterEach(async ({ page }, info) => {
  await mkdir('test-results/evidence', { recursive: true });
  await page.screenshot({ path: `test-results/evidence/${info.title.split(' ')[0]}-${info.project.name}.png` });
});

test('CL-FAQ-001 FAQ answers open and close', async ({ page }) => {
  await open(page, '/faq');
  const questions = page.locator('main button[aria-controls^="faq-answer-"]');
  await expect(questions.first()).toBeVisible();
  for (const question of await questions.all()) {
    await question.focus();
    await question.press('Enter');
    await expect(question).toHaveAttribute('aria-expanded', 'true');
    const answer = page.locator(`[id="${await question.getAttribute('aria-controls')}"]`);
    await expect(answer).toBeVisible();
    expect((await answer.innerText()).trim().length).toBeGreaterThan(0);
    await question.press('Enter');
    await expect(question).toHaveAttribute('aria-expanded', 'false');
  }
});

test('CL-FAQ-002 FAQ search and categories', async ({ page }) => {
  await open(page, '/faq');
  const categories = page.getByRole('navigation', { name: 'FAQ categories' }).getByRole('button');
  for (const category of await categories.all()) {
    await category.click();
    await expect(category).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByRole('button', { name: 'All questions', exact: true }).click();
  const search = page.getByRole('searchbox');
  const questionLabel = await page.locator('button[aria-controls^="faq-answer-"]').first().innerText();
  const firstQuestion = questionLabel.split('\n').find(line => line.includes('?'))!;
  await search.fill(firstQuestion.trim());
  await expect(page.locator('button[aria-controls^="faq-answer-"]').first()).toContainText(firstQuestion.trim());
  await search.fill('zzzz-no-matching-question-1234');
  await expect(page.locator('button[aria-controls^="faq-answer-"]')).toHaveCount(0);
  await search.fill('');
  await expect(page.locator('button[aria-controls^="faq-answer-"]').first()).toBeVisible();
});

test('CL-CON-001 Contact links and optional map', async ({ page }) => {
  await open(page, '/contact');
  for (const phone of await page.locator('main a[href^="tel:"]').all()) await expect(phone).toHaveAttribute('href', /^tel:\+\d+/);
  await expect(page.getByRole('link', { name: 'Open in Google Maps', exact: true })).toHaveAttribute('href', /^https:\/\/www.google.com\/maps/);
  expect(await page.locator('main a[target="_blank"]').count()).toBeGreaterThan(1);
  await expect(page.locator('main iframe')).toHaveCount(0);
  await page.getByRole('button', { name: 'Load Google Map once' }).click();
  await expect(page.locator('main iframe')).toHaveAttribute('src', /^https:\/\//);
});

async function booking(page: Page) {
  await open(page, '/');
  await page.locator('main').getByRole('button', { name: 'Book an Appointment' }).first().click();
  await expect(page.locator('#booking-form')).toBeVisible();
}
async function details(page: Page) {
  const dates = page.locator('#booking-form button[aria-label][aria-pressed]:enabled').filter({ hasText: /^\d+$/ });
  await expect(dates.first()).toBeEnabled();
  await dates.first().click();
  const slots = page.locator('#booking-form button[aria-label$="AM"]:enabled, #booking-form button[aria-label$="PM"]:enabled');
  await expect(slots.first()).toBeEnabled();
  await slots.first().click();
  await page.locator('#booking-first-name').fill('Test');
  await page.locator('#booking-last-name').fill('Visitor');
  await page.locator('#booking-phone').fill('09170000000');
  await page.locator('#booking-email').fill('test@example.com');
}

test('CL-BKG-001 Empty booking is blocked', async ({ page }) => {
  await booking(page);
  await expect(page.getByRole('button', { name: 'Preview Appointment Request' })).toBeDisabled();
  await expect(page.locator('#booking-readiness')).toContainText('Choose a preferred date');
});

test('CL-BKG-004 Privacy consent is required', async ({ page }) => {
  await booking(page);
  await details(page);
  await expect(page.getByRole('button', { name: 'Preview Appointment Request' })).toBeDisabled();
  await page.locator('#booking-form input[type="checkbox"]').check();
  await expect(page.getByRole('button', { name: 'Preview Appointment Request' })).toBeEnabled();
});

test('CL-BKG-006 Booking preview and available doctors', async ({ page }) => {
  await booking(page);
  await details(page);
  await expect(page.getByText(/^Available doctors:/).first()).toBeVisible();
  await page.locator('#booking-form input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Preview Appointment Request' }).click();
  await expect(page.getByRole('heading', { name: 'Appointment Preview' })).toBeVisible();
  await expect(page.getByText('test@example.com', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Booking' }).click();
  await expect(page.locator('#booking-first-name')).toHaveValue('Test');
});

test('CL-BKG-005 Booking service failure shows an error', async ({ page }) => {
  await booking(page);
  await details(page);
  await page.locator('#booking-form input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Preview Appointment Request' }).click();
  await page.route('**/api/booking-requests', async route => {
    if (route.request().method() === 'POST') await route.fulfill({ status: 503, json: { error: 'Booking is temporarily unavailable. Please try again.' } });
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Send Appointment Request' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'confirm receipt' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your appointment request was sent.' })).toHaveCount(0);
});

test('CL-BKG-002 Booking confirmation with a simulated server reply', async ({ page }) => {
  await booking(page);
  await details(page);
  await page.locator('#booking-form input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Preview Appointment Request' }).click();
  await page.route('**/api/booking-requests', async route => {
    if (route.request().method() === 'POST') await route.fulfill({ status: 201, json: { id: route.request().headers()['idempotency-key'] } });
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Send Appointment Request' }).click();
  await expect(page.getByRole('heading', { name: 'Your appointment request was sent.' })).toBeVisible();
});

test('CL-BKG-003 Unavailable doctor times with a simulated server reply', async ({ page }) => {
  await booking(page);
  await page.route('**/api/booking-requests?doctorId=**', route => route.fulfill({ json: { slots: [] } }));
  await page.locator('#booking-doctor').selectOption({ index: 1 });
  const dates = page.locator('#booking-form button[aria-label][aria-pressed]:enabled').filter({ hasText: /^\d+$/ });
  await expect(dates.first()).toBeEnabled();
  await dates.first().click();
  await expect(page.locator('#booking-readiness')).toContainText('fully booked');
  await expect(page.locator('#booking-form button[aria-label$="AM"]:enabled, #booking-form button[aria-label$="PM"]:enabled')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Preview Appointment Request' })).toBeDisabled();
});

async function assistant(page: Page) {
  await open(page, '/');
  await page.getByRole('button', { name: 'Open website assistant' }).click();
  const panel = page.getByRole('dialog', { name: 'Aesthera Mère website assistant' });
  await panel.getByRole('button', { name: 'Continue', exact: true }).click();
  await panel.getByRole('button', { name: /Skip/i }).click();
  return panel;
}

test('CL-AST-001 Assistant clinic question and booking help', async ({ page }) => {
  const panel = await assistant(page);
  await panel.getByRole('button', { name: 'Book a consultation', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Book Now', exact: true })).toBeVisible({ timeout: 30000 });
  await panel.getByRole('button', { name: 'Book Now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Book Your Appointment' })).toBeVisible();
});

test('CL-AST-002 Assistant does not invent an unknown clinic detail', async ({ page }) => {
  const panel = await assistant(page);
  await panel.getByRole('textbox', { name: 'Your question' }).fill('What is the clinic owner\'s favorite movie?');
  await panel.getByRole('button', { name: 'Send question' }).click();
  await expect(panel.locator('.assistant-message')).toHaveCount(3, { timeout: 30000 });
  await expect(panel.locator('.assistant-message').last()).toContainText(/cannot|can't|don.t|not|clinic team|contact/i);
});

test('CL-LEG-001 Privacy and terms links open the correct pages', async ({ page }) => {
  await open(page, '/');
  for (const href of ['/privacy-policy', '/terms']) {
    await expect(page.locator(`footer a[href="${href}"]`)).toHaveCount(1);
    await open(page, href);
    expect((await page.locator('main').innerText()).trim().length).toBeGreaterThan(200);
    if (href === '/privacy-policy') await open(page, '/');
  }
});

test('CL-RES-005 Results slider supports dragging', async ({ page }) => {
  await open(page, '/results');
  await page.getByRole('button', { name: /^View .*:/ }).first().click();
  const slider = page.getByRole('dialog').getByRole('slider');
  const box = await slider.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + box!.height / 2, { steps: 12 });
  await page.mouse.up();
  expect(Number(await slider.inputValue())).toBeGreaterThan(65);
});

test('CL-RSP-001 Remaining public pages fit the screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const path of ['/faq', '/contact', '/privacy-policy', '/terms']) {
    await open(page, path);
    await page.locator('footer:not([aria-label="Loading footer"])').scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path).toBe(true);
  }
  expect(errors).toEqual([]);
});
