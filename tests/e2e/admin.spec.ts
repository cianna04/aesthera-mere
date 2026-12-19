import { test, expect } from '@playwright/test';

// Keep credentials and patient data out of screenshots and Playwright traces.
test.use({ screenshot: 'off', trace: 'off', video: 'off' });
const password = process.env.ADMIN_E2E_PASSWORD;
const pages = [
  ['/admin', /Clinic overview/i],
  ['/admin/appointments', /Appointments/i],
  ['/admin/calendar', /Calendar/i],
  ['/admin/availability', /Doctor availability/i],
  ['/admin/patients', /Patients/i],
  ['/admin/profile', /My Profile/i],
] as const;

test('AD-LOG-004 empty login and password visibility', async ({ page }) => {
  await page.goto('/admin/login');
  const input = page.getByLabel('Password', { exact: true });
  await expect(input).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  expect(await input.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);
  await page.getByRole('button', { name: 'Show password', exact: true }).click();
  await expect(input).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password', exact: true }).click();
  await expect(input).toHaveAttribute('type', 'password');
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test('AD-ACC-003 signed-out workspace pages redirect to login', async ({ page }) => {
  for (const [path] of pages) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  }
});

test('AD-ACC-002 protected APIs deny unauthenticated reads', async ({ request }) => {
  for (const path of ['booking-requests', 'appointments', 'patients']) {
    const response = await request.get(`/api/admin/${path}`);
    expect([401, 403], path).toContain(response.status());
    const body = await response.json();
    expect(body.error, path).toBeTruthy();
    expect(body.patients).toBeUndefined();
    expect(body.appointments).toBeUndefined();
  }
  const availability = await request.patch('/api/admin/doctor-availability', {
    headers: { origin: new URL(test.info().project.use.baseURL!).origin }, data: {},
  });
  expect([401, 403]).toContain(availability.status());
});

test.describe('Authenticated admin', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!password, 'Set ADMIN_E2E_PASSWORD to run authenticated admin cases.');
    await page.goto('/admin/login');
    await page.getByLabel('Password', { exact: true }).fill(password!);
    const reply = page.waitForResponse(r => r.url().endsWith('/api/staff/session') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    expect((await reply).status(), 'Admin sign-in succeeds').toBe(200);
    await expect(page).toHaveURL(/\/admin$/);
  });

  for (const [path, heading] of pages) {
    test(`AD-SMK ${path} loads live content without runtime or API errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => {
        if (new URL(r.url()).pathname.startsWith('/api/') && r.status() >= 400) {
          errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
        }
      });
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Open My Profile' })).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal page overflow').toBe(true);
      expect(errors).toEqual([]);
    });
  }

  test('AD-ACC-001 restricted modules and staff management stay inaccessible', async ({ page }) => {
    for (const path of ['users', 'settings', 'reports', 'treatments', 'promotions']) {
      const response = await page.goto(`/admin/${path}`);
      expect(response?.status(), path).toBe(404);
    }
    const response = await page.request.get('/api/superadmin/staff');
    expect([401, 403]).toContain(response.status());
  });

  test('AD-LOG-003 session survives reload and logout protects pages', async ({ page }) => {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Clinic overview', exact: true })).toBeVisible();
    const menu = page.getByRole('button', { name: 'Open admin navigation', exact: true });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('button', { name: 'Log out', exact: true }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto('/admin/patients');
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect([401, 403]).toContain((await page.request.get('/api/admin/patients')).status());
  });
});
