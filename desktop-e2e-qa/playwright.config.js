import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const browserChannel = process.env.PLAYWRIGHT_BROWSER_CHANNEL || 'chrome';

export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  outputDir: 'test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'aurasafe-chromium',
      testDir: './apps/aurasafe/tests',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.AURASAFE_WEB_URL, channel: browserChannel },
    },
    {
      name: 'radiantroof-focus-chromium',
      testDir: './apps/radiantroof-focus/tests',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.RADIANTROOF_WEB_URL, channel: browserChannel },
    },
    {
      name: 'quantumide-chromium',
      testDir: './apps/quantumide/tests',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.QUANTUMIDE_WEB_URL, channel: browserChannel },
    },
    {
      name: 'intentflow-chromium',
      testDir: './apps/intentflow/tests',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.INTENTFLOW_WEB_URL, channel: browserChannel },
    },
  ],
});
