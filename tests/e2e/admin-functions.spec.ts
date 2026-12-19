import { test, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

test.use({ screenshot: 'off', trace: 'off', video: 'off', actionTimeout: 15000 });
const enabled = process.env.ADMIN_FUNCTIONAL_TEST === '1' && Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY && process.env.ADMIN_E2E_PASSWORD);
test.skip(!enabled, 'Set ADMIN_FUNCTIONAL_TEST=1 and the local test credentials to allow disposable-record functional tests.');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://disabled.supabase.co', process.env.SUPABASE_SECRET_KEY || 'disabled', { auth: { persistSession: false } });
const bookingIds: string[] = [];
const patientIds: string[] = [];
const token = `UAT${randomUUID().slice(0, 6)}`;
const date = new Date(Date.now() + 28 * 86400000);
while (date.getUTCDay() === 3) date.setUTCDate(date.getUTCDate() + 1);
let day = date.toISOString().slice(0, 10);
let doctorId = '';

async function booking(label: string) {
  const id = randomUUID();
  bookingIds.push(id);
  const { error } = await db.from('booking_requests').insert({ id, first_name: token, last_name: label,
    email: `${token.toLowerCase()}@example.invalid`, phone: '+63 900 000 0000', preferred_date: day,
    preferred_time: '11:00 AM', appointment_type: 'consultation', consultation_type: 'in-clinic',
    notes: 'Disposable automated UAT record', privacy_accepted_at: new Date().toISOString(), status: 'pending' });
  expect(error, 'Test booking can be prepared').toBeNull();
  return id;
}
async function openBooking(page: Page, id: string) {
  await page.goto('/admin/appointments');
  await page.getByRole('searchbox', { name: 'Search booking requests' }).fill(token);
  // Open by fixture name after the live list has finished loading.
  const { data } = await db.from('booking_requests').select('last_name').eq('id', id).single();
  await page.getByRole('button').filter({ hasText: `${token} ${data!.last_name}` }).first().click();
  await expect(page.getByRole('heading', { name: `${token} ${data!.last_name}`, exact: true })).toBeVisible();
}
async function chooseDoctor(page: Page) {
  await page.getByRole('button', { name: 'Doctor (required)', exact: true }).click();
  const { data } = await db.from('doctor_profiles').select('name').eq('id', doctorId).single();
  await page.getByRole('option', { name: data!.name, exact: true }).click();
}
async function confirm(page: Page, id: string, time = '11:00') {
  await openBooking(page, id);
  await page.getByLabel('Date', { exact: true }).fill(day);
  await page.getByLabel('Start time', { exact: true }).fill(time);
  await chooseDoctor(page);
  const reply = page.waitForResponse(r => r.url().endsWith('/api/admin/appointments') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Confirm appointment', exact: true }).click();
  expect((await reply).status()).toBe(200);
  await expect(page.getByText('Appointment confirmed.', { exact: true })).toBeVisible();
}

test.beforeAll(async () => {
  const { data, error } = await db.from('doctor_profiles').select('id,schedule_verified,weekly_schedule,leave_periods').eq('is_published', true);
  expect(error).toBeNull();
  for (let offset = 0; offset < 21 && !doctorId; offset++) {
    const weekday = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    day = date.toISOString().slice(0, 10);
    if (date.getUTCDay() !== 3) doctorId = data!.find(d =>
      !d.leave_periods?.some((p: { startDate: string; endDate: string }) => p.startDate <= day && p.endDate >= day) &&
      (!d.schedule_verified || d.weekly_schedule?.some((s: { day: string; enabled: boolean; startTime: string; endTime: string }) => s.day === weekday && s.enabled && s.startTime <= '11:00' && s.endTime >= '12:30')))?.id ?? '';
    if (!doctorId) date.setUTCDate(date.getUTCDate() + 1);
  }
  expect(doctorId, 'An existing doctor has suitable working hours').toBeTruthy();
});
test.beforeEach(async ({ page }) => {
  const result = await page.request.post('/api/staff/session', { headers: { origin: test.info().project.use.baseURL! }, data: { role: 'admin', password: process.env.ADMIN_E2E_PASSWORD } });
  expect(result.status(), 'Admin test account signs in').toBe(200);
});
test.afterEach(async ({ page }) => {
  await page.close();
  if (patientIds.length) {
    expect((await db.from('patient_booking_links').delete().in('patient_id', patientIds)).error).toBeNull();
    expect((await db.from('patients').delete().in('id', patientIds)).error).toBeNull();
    patientIds.length = 0;
  }
  if (bookingIds.length) {
    expect((await db.from('appointments').delete().in('booking_request_id', bookingIds)).error).toBeNull();
    for (let attempt = 0; attempt < 3; attempt++) {
      expect((await db.from('admin_notification_reads').delete().in('booking_request_id', bookingIds)).error).toBeNull();
      const removed = await db.from('booking_requests').delete().in('id', bookingIds);
      if (!removed.error) break;
      if (attempt === 2 || removed.error.code !== '23503') expect(removed.error).toBeNull();
    }
    bookingIds.length = 0;
  }
});

test('AD-LOG-001 correct password opens the admin workspace', async ({ page }) => {
  await page.context().clearCookies();
  await page.goto('/admin/login');
  await page.getByLabel('Password', { exact: true }).fill(process.env.ADMIN_E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('link', { name: 'Open My Profile' })).toBeVisible();
});
test('AD-LOG-002 wrong password shows an error and keeps the user signed out', async ({ page }) => {
  await page.context().clearCookies();
  await page.goto('/admin/login');
  await page.getByLabel('Password', { exact: true }).fill(`Wrong-${randomUUID()}`);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: /.+/ })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await page.request.get('/api/admin/patients')).status()).toBe(401);
});
test('AD-APT-001 search finds the correct booking and shows its details', async ({ page }) => {
  const id = await booking('Request');
  await openBooking(page, id);
  await page.getByText('Information', { exact: true }).click();
  await expect(page.getByText(id, { exact: true })).toBeVisible();
  await expect(page.getByText(`${token.toLowerCase()}@example.invalid`, { exact: true })).toBeVisible();
  await expect(page.getByText('+63 900 000 0000', { exact: true })).toBeVisible();
});
test('AD-APT-002 confirming a request stays saved after refreshing', async ({ page }) => {
  const id = await booking('Confirm');
  await confirm(page, id);
  await page.reload();
  await openBooking(page, id);
  await expect(page.getByRole('heading', { name: 'Confirmed schedule', exact: true })).toBeVisible();
  const { data } = await db.from('appointments').select('status,booking_request_id').eq('booking_request_id', id).single();
  expect(data?.status).toBe('confirmed');
  expect((await db.from('booking_requests').select('status').eq('id', id).single()).data?.status).toBe('confirmed');
});
test('AD-APT-003 two bookings cannot use the same doctor and time', async ({ page }) => {
  const first = await booking('First');
  const second = await booking('Overlap');
  await confirm(page, first);
  const response = await page.request.post('/api/admin/appointments', { data: { requestId: second, doctorId, date: day, startTime: '11:00', expectedStatus: 'pending', expectedUpdatedAt: null } });
  expect(response.status()).toBe(409);
  expect((await response.json()).error).toMatch(/already has an appointment|conflict/i);
  expect((await db.from('appointments').select('id').eq('booking_request_id', second)).data).toHaveLength(0);
  expect((await db.from('booking_requests').select('status').eq('id', second).single()).data?.status).toBe('pending');
});
test('AD-CAL-002 changing the appointment time stays saved and frees the old time', async ({ page }) => {
  const id = await booking('Reschedule');
  await confirm(page, id);
  await page.getByText('Actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
  await page.getByLabel('Start time', { exact: true }).fill('12:00');
  const reply = page.waitForResponse(r => r.url().endsWith('/api/admin/appointments') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save new schedule', exact: true }).click();
  expect((await reply).status()).toBe(200);
  await page.reload();
  const { data } = await db.from('appointments').select('starts_at').eq('booking_request_id', id).single();
  expect(new Date(data!.starts_at).toISOString()).toBe(`${day}T04:00:00.000Z`);
  const replacement = await booking('FreedSlot');
  await confirm(page, replacement);
});
test('AD-APT-004 cancelling a pending request stays saved after refreshing', async ({ page }) => {
  const id = await booking('Cancel');
  await openBooking(page, id);
  await page.getByRole('button', { name: 'Cancel request', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, cancel', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Request status', exact: true })).toBeVisible();
  await page.reload();
  expect((await db.from('booking_requests').select('status').eq('id', id).single()).data?.status).toBe('cancelled');
});
test('AD-PAT-001 searching a patient shows the correct record and booking history', async ({ page }) => {
  const requestId = await booking('History');
  const id = `PAT-${randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase()}`;
  patientIds.push(id);
  expect((await db.from('patients').insert({ id, name: `${token} Patient`, email: `${token}@example.invalid`, phone: '+63 900 000 0000', status: 'New', source: 'UAT', notes: 'Disposable test record' })).error).toBeNull();
  expect((await page.request.patch('/api/admin/patients', { data: { id, action: 'link', bookingRequestId: requestId } })).status()).toBe(200);
  await page.goto('/admin/patients');
  await page.getByRole('searchbox', { name: 'Search patients' }).fill(token);
  await page.getByRole('button').filter({ hasText: `${token} Patient` }).click();
  await page.getByRole('button', { name: 'history', exact: true }).click();
  await expect(page.getByText(requestId, { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Scheduled bookings · 1/i })).toBeVisible();
});
test('AD-PAT-002 editing a patient saves the change without changing the other fields', async ({ page }) => {
  const id = `PAT-${randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase()}`;
  patientIds.push(id);
  expect((await db.from('patients').insert({ id, name: `${token} Edit`, email: `${token.toLowerCase()}@example.invalid`, phone: '+63 900 000 0000', status: 'New', source: 'UAT', notes: 'Original test note' })).error).toBeNull();
  await page.goto('/admin/patients');
  await page.getByRole('searchbox', { name: 'Search patients' }).fill(token);
  await page.getByRole('button').filter({ hasText: `${token} Edit` }).click();
  await page.getByRole('button', { name: 'Edit patient', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Clinic note', exact: true }).fill('Updated test note');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  const { data } = await db.from('patients').select('name,email,phone,status,source,notes').eq('id', id).single();
  expect(data).toEqual({ name: `${token} Edit`, email: `${token.toLowerCase()}@example.invalid`, phone: '+63 900 000 0000', status: 'New', source: 'UAT', notes: 'Updated test note' });
});
test('AD-PRF-001 admin can read the profile but cannot edit the display name', async ({ page }) => {
  await page.goto('/admin/profile');
  await expect(page.getByRole('heading', { name: 'Account details', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit profile', exact: true })).toHaveCount(0);
  const response = await page.request.patch('/api/staff/profile', { headers: { origin: test.info().project.use.baseURL! }, data: { name: 'UAT name' } });
  expect(response.status()).toBe(403);
});

test('AD-OVR-001 dashboard counts match the saved appointment records', async ({ page }) => {
  const requests = page.waitForResponse(r => r.url().endsWith('/api/admin/booking-requests') && r.request().method() === 'GET');
  const appointments = page.waitForResponse(r => r.url().endsWith('/api/admin/appointments') && r.request().method() === 'GET');
  await page.goto('/admin');
  const bookings: { requests: { status: string; preferred_date: string }[] } = await (await requests).json();
  const saved: { appointments: { starts_at: string; booking_request_id: string }[] } = await (await appointments).json();
  const localDate = (v: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(v));
  const today = localDate(new Date().toISOString());
  const todayCount = saved.appointments.filter(a => localDate(a.starts_at) === today).length + bookings.requests.filter(b => b.status === 'pending' && b.preferred_date === today).length;
  const monthCount = new Set(saved.appointments.filter(a => localDate(a.starts_at).startsWith(today.slice(0, 7))).map(a => a.booking_request_id)).size;
  const overview = page.getByRole('region', { name: 'Clinic overview', exact: true });
  await expect(overview.getByRole('link').filter({ hasText: 'Today’s schedule' }).locator('p').first()).toHaveText(String(todayCount));
  await expect(overview.getByRole('link').filter({ hasText: 'Booked patients this month' }).locator('p').first()).toHaveText(String(monthCount));
});

test('AD-CAL-001 calendar views show the saved appointment on the correct day', async ({ page }) => {
  const id = await booking('Calendar');
  await confirm(page, id);
  await page.goto('/admin/calendar');
  await page.getByRole('button', { name: 'month', exact: true }).click();
  const now = new Date();
  const moves = (date.getUTCFullYear() - now.getFullYear()) * 12 + date.getUTCMonth() - now.getMonth();
  for (let i = 0; i < moves; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  const dayButton = date.toLocaleDateString('en-PH', { dateStyle: 'full', timeZone: 'UTC' });
  await page.getByRole('button', { name: new RegExp(`^${dayButton},`) }).click();
  const card = page.getByRole('button').filter({ hasText: `${token} Calendar` });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByText(id, { exact: true })).toBeVisible();
  for (const view of ['week', 'year']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(page.getByRole('button', { name: view, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  }
});

test('AD-PWD-002 a password reset without a valid link is refused', async ({ page }) => {
  const response = await page.request.patch('/api/staff/reset', {
    headers: { origin: test.info().project.use.baseURL! }, data: { password: `UAT-only-${randomUUID()}!` },
  });
  expect(response.status()).toBe(401);
  expect((await response.json()).error).toBe('Reset link expired.');
});

test('AD-PRF-002 a new profile photo stays saved after refreshing', async ({ page }) => {
  const original = await (await page.request.get('/api/staff/profile')).json();
  const backup = original.hasPhoto ? await page.request.get('/api/staff/profile/photo') : null;
  const previous = backup ? { buffer: await backup.body(), mimeType: backup.headers()['content-type'].split(';')[0], name: 'restored-avatar.png' } : null;
  if (backup) expect(backup.status()).toBe(200);
  try {
    await page.goto('/admin/profile');
    const avatar = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#344b38';
      context.fillRect(0, 0, 32, 32);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.getByLabel('Choose profile photo').setInputFiles({ name: 'uat-avatar.png', mimeType: 'image/png',
      buffer: Buffer.from(avatar, 'base64') });
    await expect(page.getByText('Profile photo updated.', { exact: true })).toBeVisible();
    await page.reload();
    const image = page.getByRole('img', { name: /profile photo$/ });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect((await (await page.request.get('/api/staff/profile')).json()).hasPhoto).toBe(true);
  } finally {
    const origin = test.info().project.use.baseURL!;
    const restored = previous
      ? await page.request.post('/api/staff/profile', { headers: { origin }, multipart: { photo: previous } })
      : await page.request.delete('/api/staff/profile', { headers: { origin } });
    expect(restored.status(), 'Original profile photo is restored').toBe(200);
    expect((await (await page.request.get('/api/staff/profile')).json()).hasPhoto).toBe(original.hasPhoto);
    if (previous) expect((await (await page.request.get('/api/staff/profile/photo')).body()).equals(previous.buffer)).toBe(true);
  }
});
