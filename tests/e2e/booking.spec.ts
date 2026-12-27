/**
 * Integration tests — extension vs LOCAL mock appointment flow.
 * Scenarios required by the spec:
 *   login-failed · Cloudflare-present · OTP-present ·
 *   flaky-network/no-slot backoff · timeout-safe retry · duplicate-booking
 * No real IVAC site is contacted.
 */
import { test, expect, type Page } from '@playwright/test';
import { startMockIvac, type MockServer } from './mock';
import { launchWithExtension, seedProfile, type Harness } from './helpers';

let mock: MockServer;
let harness: Harness;

test.beforeAll(async () => {
  mock = await startMockIvac();
  harness = await launchWithExtension();
  const popup = await harness.openPopup();
  await seedProfile(popup, 'tester@example.com', 'Secret123!');
  await popup.close();
});

/** Engine state (journey_v1) is global — reset before each test for isolation. */
test.beforeEach(async () => {
  const popup = await harness.openPopup();
  await popup.evaluate(() => {
    const api = (globalThis as unknown as {
      chrome: { storage: { local: { remove: (keys: string[]) => Promise<void> } } };
    }).chrome;
    return api.storage.local.remove(['journey_v1', 'journeyActive', 'autoLoginPending']);
  });
  await popup.close();
});

test.afterAll(async () => {
  if (harness) await harness.close();
  if (mock) await mock.close();
});

async function panelLog(page: Page, needle: string, timeout = 15_000) {
  await expect(page.locator('#logList')).toContainText(needle, { timeout });
}

test('login-failed: fills credentials, surfaces failure, never crashes', async () => {
  const page = await harness.openPanel(`${mock.url}/login`);
  await page.click('#btnFillCreds');
  await expect(page.locator('#email')).toHaveValue('tester@example.com');
  await expect(page.locator('#password')).toHaveValue('Secret123!');
  await panelLog(page, 'Login filled');
  // failed login keeps us on the page and records the attempt — no crash
  await page.waitForTimeout(1500);
  expect(page.url()).toContain('/login');
  await expect(page.locator('#loginError')).toBeVisible();
  await page.close();
});

test('Cloudflare-present: stage CLOUDFLARE_WAIT → user solves → resumes SCANNING', async () => {
  const page = await harness.openPanel(`${mock.url}/cloudflare`);
  // engine stage rail reflects the wait
  await expect(page.locator('#stageStatus')).toHaveText('CLOUDFLARE_WAIT', { timeout: 15_000 });
  await expect(page.locator('#cfStatus')).toHaveText('Solving...', { timeout: 10_000 });
  await panelLog(page, 'Cloudflare detected');

  // user solves manually (extension never bypasses)
  await page.click('#solve');

  await expect(page.locator('#cfStatus')).toHaveText('Clear', { timeout: 20_000 });
  await expect(page.locator('#stageStatus')).toHaveText('SCANNING', { timeout: 20_000 });
  await panelLog(page, 'Cloudflare cleared');
  await page.close();
});

test('OTP-present: manual OTP console fills page and advances; stage OTP_REQUIRED', async () => {
  const page = await harness.openPanel(`${mock.url}/otp`);
  // payment flow detects OTP stage
  await page.click('#btnPayFlow');
  await expect(page.locator('#payStatus')).toHaveText('OTP needed', { timeout: 15_000 });
  await expect(page.locator('#stageStatus')).toHaveText('OTP_REQUIRED', { timeout: 15_000 });
  await panelLog(page, 'OTP PAGE');

  // type OTP via the 6-box console
  const boxes = page.locator('#otpBoxes input');
  const code = '482913';
  for (let i = 0; i < 6; i++) await boxes.nth(i).fill(code[i]);
  await page.click('#btnOtpFill');
  await panelLog(page, 'OTP filled on page');

  // fill + auto-Verify navigates to the payment step
  await expect(page).toHaveURL(/\/payment/, { timeout: 15_000 });
  await page.close();
});

test('no-slot backoff: FAILED_RETRYABLE with retry countdown (never blind-loops)', async () => {
  const page = await harness.openPanel(`${mock.url}/empty`);
  await page.click('#btnFindSlots');
  await expect(page.locator('#stageStatus')).toHaveText('FAILED_RETRYABLE', { timeout: 25_000 });
  await panelLog(page, 'No dates visible');
  // countdown rail shows a value (backoff scheduled, not a hot loop)
  await expect(page.locator('#retryStatus')).not.toHaveText('—', { timeout: 10_000 });
  await page.click('#btnStop');
  await expect(page.locator('#stageStatus')).toHaveText('STOPPED', { timeout: 10_000 });
  await page.close();
});

test('happy path books a slot, then duplicate run is refused (idempotency)', async () => {
  const page = await harness.openPanel(`${mock.url}/calendar`);

  // hunt dates → date click → Continue Booking (URL transitions are deterministic)
  await page.click('#btnFindSlots');
  await expect(page).toHaveURL(/\/confirm/, { timeout: 25_000 });

  // confirmation dialog: auto-advance handles OK, fallback manual click
  await page.waitForTimeout(2000);
  if (page.url().includes('/confirm')) await page.click('#ok');
  await expect(page).toHaveURL(/\/otp/, { timeout: 15_000 });

  // manual OTP console → Verify → payment
  const boxes = page.locator('#otpBoxes input');
  const code = '991122';
  for (let i = 0; i < 6; i++) await boxes.nth(i).fill(code[i]);
  await page.click('#btnOtpFill');
  await expect(page).toHaveURL(/\/payment/, { timeout: 15_000 });

  // payment flow: Pay Now → success + stage BOOKED
  await page.click('#btnPayFlow');
  await expect(page).toHaveURL(/\/success/, { timeout: 25_000 });
  await expect(page.locator('#stageStatus')).toHaveText('BOOKED', { timeout: 25_000 });
  await panelLog(page, 'PAYMENT SUCCESSFUL', 20_000);

  // duplicate-booking guard: starting again is refused
  await page.click('#btnStart');
  await panelLog(page, 'refusing duplicate run', 15_000);

  // kill switch works mid-flow
  await page.keyboard.press('Control+Shift+X');
  await panelLog(page, 'KILL SWITCH', 10_000);
  await page.close();
});
