import { test, expect, request as pwRequest } from '@playwright/test';

/**
 * Member 1 end-to-end flow: a volunteer reports through their personal link, then the
 * coordinator sees the report and fixes one the parser could not read.
 */
const API = 'http://localhost:3100';

async function coordinatorApi() {
  const ctx = await pwRequest.newContext({ baseURL: API });
  const login = await ctx.post('/api/auth/login', { data: { email: 'shahana@example.org', password: 'monsoon123' } });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  return { ctx, headers: { Authorization: `Bearer ${token}` } };
}

async function newVolunteer(name: string) {
  const { ctx, headers } = await coordinatorApi();
  const res = await ctx.post('/api/volunteers', { headers, data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()).volunteer as { id: number; reportLink: string };
}

test('volunteer submits a free-text report and sees how it was understood', async ({ page }) => {
  const volunteer = await newVolunteer(`E2E Volunteer ${Date.now()}`);
  await page.goto(volunteer.reportLink);
  await expect(page.getByText(/^Hi E2E Volunteer/)).toBeVisible();

  await page.getByLabel(/describe the water/i).fill('About 1.5 feet in front of the mosque');
  const preview = page.getByTestId('parse-preview');
  await expect(preview).toContainText('Knee');
  await expect(preview).toContainText('Difficult');

  await page.getByRole('button', { name: /send report/i }).click();
  const sent = page.getByTestId('report-sent');
  await expect(sent).toContainText('Thank you! Report sent.');
  await expect(sent).toContainText('About 1.5 feet in front of the mosque');

  await page.getByRole('link', { name: /my recent reports/i }).click();
  await expect(page.getByText('“About 1.5 feet in front of the mosque”')).toBeVisible();
});

test('an invalid link is explained, not a blank page', async ({ page }) => {
  await page.goto('/r/not-a-real-token');
  await expect(page.getByRole('alert')).toContainText(/not valid/i);
});

test('coordinator signs in, sees the report and corrects an unreadable one', async ({ page }) => {
  const volunteer = await newVolunteer(`E2E Reviewer ${Date.now()}`);
  const token = volunteer.reportLink.split('/').pop()!;
  const api = await pwRequest.newContext({ baseURL: API });
  const unique = `zzqq ${Date.now()}`;
  const created = await api.post('/api/reports', { headers: { 'X-Report-Token': token }, data: { text: unique } });
  expect(created.status()).toBe(201);

  await page.goto('/review/parsing');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email').fill('shahana@example.org');
  await page.getByLabel('Password').fill('monsoon123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/review\/parsing$/);
  const item = page.locator('li', { hasText: unique });
  await expect(item).toBeVisible();
  await item.getByLabel('Depth in cm').fill('50');
  await item.getByRole('button', { name: 'Save' }).click();
  await expect(item).toHaveCount(0);

  await page.getByRole('link', { name: 'Reports', exact: true }).click();
  const row = page.locator('tr', { hasText: unique });
  await expect(row).toContainText('set by coordinator');
  await expect(row).toContainText('Knee');
});
