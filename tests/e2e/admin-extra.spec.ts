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
    const photos = await db.from('patient_concern_photos').select('storage_path').in('patient_id', patientIds);
    if (photos.data?.length) expect((await db.storage.from('patient-concern-photos').remove(photos.data.map(p => p.storage_path))).error).toBeNull();
    expect((await db.from('patient_concern_photos').delete().in('patient_id', patientIds)).error).toBeNull();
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

async function patient(page: Page, label = 'Extra') {
  const response = await page.request.post('/api/admin/patients', { data: {
    name: `${token} ${label}`, phone: '+63 900 000 0000', email: `${token.toLowerCase()}@example.invalid`,
    birthday: null, status: 'New', source: 'UAT', notes: 'Disposable extra UAT record',
  } });
  expect(response.status()).toBe(201);
  const saved = (await response.json()).patient;
  patientIds.push(saved.id);
  return saved;
}
async function openPatient(page: Page) {
  await page.goto('/admin/patients');
  await page.getByRole('searchbox', { name: 'Search patients' }).fill(token);
  await page.getByRole('button').filter({ hasText: `${token} Extra` }).click();
}
async function png(page: Page) {
  return Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 16; return c.toDataURL('image/png').split(',')[1]; }), 'base64');
}
async function savedAppointment(page: Page, status: string) {
  const id = await booking(status);
  if (status === 'cancelled') {
    await confirm(page, id);
  } else {
    const date = '2026-11-02';
    const inserted = await db.from('appointments').insert({ booking_request_id: id, doctor_id: null,
      starts_at: `${date}T11:00:00+08:00`, ends_at: `${date}T11:30:00+08:00`, status: 'confirmed' });
    expect(inserted.error).toBeNull();
    expect((await db.from('booking_requests').update({ status: 'confirmed' }).eq('id', id)).error).toBeNull();
    await openBooking(page, id);
  }
  await page.getByText('Actions', { exact: true }).click();
  if (status === 'cancelled') {
    await page.getByRole('button', { name: 'Cancel appointment', exact: true }).click();
    await page.getByRole('button', { name: 'Yes, cancel', exact: true }).click();
  } else await page.getByRole('button', { name: status === 'completed' ? 'Mark completed' : 'Mark no-show', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Request status', exact: true })).toBeVisible();
  await page.reload();
  expect((await db.from('appointments').select('status').eq('booking_request_id', id).single()).data?.status).toBe(status);
  expect((await db.from('booking_requests').select('status').eq('id', id).single()).data?.status).toBe(status);
}

for (const [id, status, title] of [['AD-APT-005', 'cancelled', 'cancel a confirmed appointment'], ['AD-APT-006', 'completed', 'mark an appointment completed'], ['AD-APT-007', 'no-show', 'mark an appointment no-show']]) {
  test(`${id} ${title}`, async ({ page }) => { await savedAppointment(page, status); });
}

test('AD-PAT-003 add a patient and find the saved record', async ({ page }) => {
  await page.goto('/admin/patients');
  await page.getByRole('button', { name: 'Add patient', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('textbox', { name: 'Full name', exact: true }).fill(`${token} Extra`);
  await form.getByRole('textbox', { name: 'Email', exact: true }).fill(`${token.toLowerCase()}@example.invalid`);
  const reply = page.waitForResponse(r => r.url().endsWith('/api/admin/patients') && r.request().method() === 'POST');
  await form.getByRole('button', { name: 'Add patient', exact: true }).click();
  const response = await reply;
  if (response.ok()) patientIds.push((await response.json()).patient.id);
  expect(response.status()).toBe(201);
  await page.reload();
  await page.getByRole('searchbox', { name: 'Search patients' }).fill(token);
  await expect(page.getByRole('button').filter({ hasText: `${token} Extra` })).toBeVisible();
});
test('AD-PAT-004 archive a patient and keep the record', async ({ page }) => {
  const saved = await patient(page);
  await openPatient(page);
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm archive', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Archive', exact: true })).toHaveCount(0);
  await page.reload();
  expect((await db.from('patients').select('status').eq('id', saved.id).single()).data?.status).toBe('Inactive');
});
test('AD-PAT-005 empty patient name is refused', async ({ page }) => {
  await page.goto('/admin/patients');
  await page.getByRole('button', { name: 'Add patient', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'Add patient', exact: true }).click();
  expect(await form.getByRole('textbox', { name: 'Full name', exact: true }).evaluate((e: HTMLInputElement) => e.validity.valueMissing)).toBe(true);
  expect((await page.request.post('/api/admin/patients', { data: { name: '', phone: '', email: '', birthday: null, status: 'New', source: '', notes: '' } })).status()).toBe(400);
});
test('AD-PAT-006 link a booking to the right patient', async ({ page }) => {
  await patient(page);
  const id = await booking('Link');
  await openPatient(page);
  await page.getByRole('button', { name: 'history', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search unlinked bookings' }).fill(id);
  await page.getByRole('button', { name: 'Link booking', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unlink', exact: true })).toBeVisible();
  await page.reload();
  expect((await db.from('patient_booking_links').select('booking_request_id').eq('booking_request_id', id)).data).toHaveLength(1);
});
test('AD-PAT-007 unlink a booking without deleting it', async ({ page }) => {
  const saved = await patient(page);
  const id = await booking('Unlink');
  expect((await page.request.patch('/api/admin/patients', { data: { id: saved.id, action: 'link', bookingRequestId: id } })).status()).toBe(200);
  await openPatient(page);
  await page.getByRole('button', { name: 'history', exact: true }).click();
  await page.getByRole('button', { name: 'Unlink', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unlink', exact: true })).toHaveCount(0);
  expect((await db.from('booking_requests').select('id').eq('id', id)).data).toHaveLength(1);
  expect((await db.from('patient_booking_links').select('booking_request_id').eq('booking_request_id', id)).data).toHaveLength(0);
});
test('AD-PAT-008 upload view and remove a patient photo', async ({ page }) => {
  await patient(page);
  await openPatient(page);
  await page.getByRole('button', { name: 'photos', exact: true }).click();
  await page.getByLabel('Concern photo', { exact: true }).setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: await png(page) });
  await page.getByPlaceholder('Photo caption (optional)').fill('UAT plain image');
  await page.getByRole('button', { name: 'Upload privately', exact: true }).click();
  const image = page.getByRole('img', { name: 'UAT plain image', exact: true });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
  const url = await image.getAttribute('src');
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(image).toHaveCount(0);
  await page.reload();
  expect((await page.request.get(url!)).status()).toBe(404);
});
test('AD-PAT-009 discard a patient edit', async ({ page }) => {
  const saved = await patient(page);
  await openPatient(page);
  await page.getByRole('button', { name: 'Edit patient', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Clinic note', exact: true }).fill('Do not save this');
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await page.reload();
  expect((await db.from('patients').select('notes').eq('id', saved.id).single()).data?.notes).toBe('Disposable extra UAT record');
});
test('AD-PAT-010 failed save shows a message and keeps the old record', async ({ page }) => {
  const saved = await patient(page);
  await openPatient(page);
  await page.getByRole('button', { name: 'Edit patient', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Clinic note', exact: true }).fill('Failed save draft');
  await page.route('**/api/admin/patients', async route => route.request().method() === 'PATCH'
    ? route.fulfill({ status: 503, json: { error: 'Patient could not be saved. Please try again.' } }) : route.continue());
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Patient could not be saved.' })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect((await db.from('patients').select('notes').eq('id', saved.id).single()).data?.notes).toBe('Disposable extra UAT record');
});
test('AD-PAT-011 an older edit cannot overwrite a newer change', async ({ page }) => {
  const saved = await patient(page);
  await openPatient(page);
  await page.getByRole('button', { name: 'Edit patient', exact: true }).click();
  const { id, updatedAt, name, phone, email, birthday, status, source, notes } = saved;
  expect((await page.request.patch('/api/admin/patients', { data: { id, expectedUpdatedAt: updatedAt, patient: { name, phone, email, birthday, status, source, notes: `${notes} newer change` } } })).status()).toBe(200);
  await page.getByRole('dialog').getByRole('textbox', { name: 'Clinic note', exact: true }).fill('Older draft');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /Patient changed/ })).toBeVisible();
  expect((await db.from('patients').select('notes').eq('id', id).single()).data?.notes).toBe(`${notes} newer change`);
});
test('AD-PAT-012 invalid patient photo files are refused', async ({ page }) => {
  const saved = await patient(page);
  for (const image of [{ name: 'file.txt', mimeType: 'text/plain', buffer: Buffer.from('test') }, { name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) }]) {
    const response = await page.request.post('/api/admin/patients/photos', { multipart: { patientId: saved.id, caption: '', image } });
    expect([400, 413]).toContain(response.status());
  }
  expect((await db.from('patient_concern_photos').select('id').eq('patient_id', saved.id)).data).toHaveLength(0);
});
for (const [id, mimeType, size, title] of [['AD-PRF-003', 'text/plain', 4, 'unsupported photo type'], ['AD-PRF-004', 'image/png', 3 * 1024 * 1024 + 1, 'oversized photo']] as const) {
  test(`${id} refuse an ${title}`, async ({ page }) => {
    const original = await (await page.request.get('/api/staff/profile')).json();
    const loaded = page.waitForResponse(r => r.url().endsWith('/api/staff/profile') && r.request().method() === 'GET');
    await page.goto('/admin/profile');
    await loaded;
    await page.getByLabel('Choose profile photo').setInputFiles({ name: mimeType === 'image/png' ? 'large.png' : 'file.txt', mimeType, buffer: Buffer.alloc(size) });
    await expect(page.getByRole('status').filter({ hasText: 'Choose a PNG, JPEG, or WebP image under 3 MB.' })).toBeVisible();
    expect((await (await page.request.get('/api/staff/profile')).json()).hasPhoto).toBe(original.hasPhoto);
  });
}

for (const [caseId, leave] of [['AD-AVL-002', false], ['AD-AVL-003', true]] as const) {
  test(`${caseId} saved ${leave ? 'leave dates' : 'working hours'} block an unavailable booking`, async ({ page }) => {
    const { data: original, error } = await db.from('doctor_profiles').select('id,name,weekly_schedule,schedule_verified,leave_periods,updated_at').eq('id', doctorId).single();
    expect(error).toBeNull();
    const weekday = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    const changed = original!.weekly_schedule.map((s: { day: string; startTime: string }) => s.day === weekday ? { ...s, startTime: '12:00' } : s);
    let expectedUpdatedAt = original!.updated_at;
    try {
      const reply = await page.request.patch('/api/admin/doctor-availability', { headers: { origin: test.info().project.use.baseURL! }, data: { id: doctorId, expectedUpdatedAt, weeklySchedule: leave ? original!.weekly_schedule : changed, scheduleVerified: true, leavePeriods: leave ? [...original!.leave_periods, { startDate: day, endDate: day }] : original!.leave_periods } });
      expect(reply.status()).toBe(200);
      const saved = (await reply.json()).doctor;
      expectedUpdatedAt = saved.updatedAt;
      await page.goto('/admin/availability');
      await page.getByRole('region', { name: 'Doctors', exact: true }).getByRole('button').filter({ hasText: original!.name }).click();
      if (leave) await expect(page.getByRole('button', { name: `Remove leave ${day} to ${day}` })).toBeVisible();
      else await expect(page.getByLabel(`${weekday} start time`)).toHaveValue('12:00');
      const id = await booking('Unavailable');
      const blocked = await page.request.post('/api/admin/appointments', { data: { requestId: id, doctorId, date: day, startTime: '11:00', expectedStatus: 'pending', expectedUpdatedAt: null } });
      expect(blocked.status()).toBe(409);
      expect((await blocked.json()).error).toMatch(leave ? /leave/i : /hours/i);
    } finally {
      const restored = await page.request.patch('/api/admin/doctor-availability', { headers: { origin: test.info().project.use.baseURL! }, data: { id: doctorId, expectedUpdatedAt, weeklySchedule: original!.weekly_schedule, scheduleVerified: original!.schedule_verified, leavePeriods: original!.leave_periods } });
      expect(restored.status(), 'Original doctor availability is restored').toBe(200);
    }
  });
}
