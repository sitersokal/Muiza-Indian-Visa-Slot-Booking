/**
 * Launch Chromium with the MV3 extension loaded unpacked,
 * seed profile credentials + one webfile through the real popup UI.
 */
import path from 'path';
import { chromium, type BrowserContext, type Page } from '@playwright/test';

const EXT_PATH = path.resolve(__dirname, '../../extension');

export interface Harness {
  context: BrowserContext;
  extId: string;
  openPanel: (url: string) => Promise<Page>;
  openPopup: () => Promise<Page>;
  close: () => Promise<void>;
}

export async function launchWithExtension(): Promise<Harness> {
  const context = await chromium.launchPersistentContext('', {
    headless: true,
    // full Chromium in new-headless mode: chrome-headless-shell cannot load MV3 extensions
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${EXT_PATH}`,
      `--load-extension=${EXT_PATH}`,
      '--no-sandbox',
    ],
  });

  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
  const extId = new URL(sw.url()).host;

  const openPopup = async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extId}/popup.html`);
    return page;
  };

  const openPanel = async (url: string) => {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ivac-auto-panel', { timeout: 15_000 });
    return page;
  };

  return {
    context,
    extId,
    openPopup,
    openPanel,
    close: () => context.close(),
  };
}

/** Save profile login + primary webfile via the real popup UI. */
export async function seedProfile(popup: Page, email: string, password: string): Promise<void> {
  // Single persistent handler: every alert() from the popup is accepted exactly once.
  popup.on('dialog', (d) => d.accept());

  await popup.fill('#emailInput', email);
  await popup.fill('#passwordInput', password);
  await popup.click('#saveCredsBtn');

  await popup.setInputFiles('#fileInput0', {
    name: 'webfile.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 mock'),
  });
  await popup.waitForTimeout(800);
}
