import { defineConfig, devices } from '@playwright/test';
import { basePlaywrightOptions, browserChannel, managedPorts } from './config/baseConfig.js';

const baseURL = `http://127.0.0.1:${managedPorts.radiantroofClient}`;

export default defineConfig({
  ...basePlaywrightOptions(),
  testDir: './apps/radiantroof-focus/tests',
  outputDir: 'test-results/radiantroof-focus',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/radiantroof-focus', open: 'never' }],
    ['junit', { outputFile: 'test-results/radiantroof-focus/junit.xml' }],
  ],
  webServer: {
    command: 'node desktop-e2e-qa/scripts/start-radiantroof-managed.mjs',
    cwd: new URL('..', import.meta.url).pathname,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'radiantroof-focus-managed-chromium',
      use: { ...devices['Desktop Chrome'], baseURL, channel: browserChannel },
    },
  ],
});
