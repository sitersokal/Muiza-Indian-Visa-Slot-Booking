import { defineConfig } from '@playwright/test';

/**
 * Integration tests against a LOCAL mock appointment flow.
 * No real IVAC site is contacted. The extension is loaded unpacked
 * and its content script runs against http://localhost mock pages.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
});
