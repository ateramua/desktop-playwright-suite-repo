import { defineConfig, devices } from '@playwright/test';
import { basePlaywrightOptions, browserChannel, managedPorts } from './config/baseConfig.js';

const baseURL = `http://127.0.0.1:${managedPorts.aurasafe}`;

export default defineConfig({
  ...basePlaywrightOptions(),
  testDir: './apps/aurasafe/tests',
  outputDir: 'test-results/aurasafe',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/aurasafe', open: 'never' }],
    ['junit', { outputFile: 'test-results/aurasafe/junit.xml' }],
  ],
  webServer: {
    command: 'node desktop-e2e-qa/scripts/serve-managed-static.mjs aurasafe',
    cwd: new URL('..', import.meta.url).pathname,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'aurasafe-managed-chromium',
      use: { ...devices['Desktop Chrome'], baseURL, channel: browserChannel },
    },
  ],
});
