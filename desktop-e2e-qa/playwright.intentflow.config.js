import { defineConfig, devices } from '@playwright/test';
import { basePlaywrightOptions, browserChannel, managedPorts } from './config/baseConfig.js';

const baseURL = `http://127.0.0.1:${managedPorts.intentflow}`;

export default defineConfig({
  ...basePlaywrightOptions(),
  testDir: './apps/intentflow/tests',
  outputDir: 'test-results/intentflow',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/intentflow', open: 'never' }],
    ['junit', { outputFile: 'test-results/intentflow/junit.xml' }],
    ['allure-playwright', { resultsDir: 'desktop-e2e-qa/allure-results/intentflow' }],
  ],
  webServer: {
    command: 'node desktop-e2e-qa/scripts/serve-managed-static.mjs intentflow',
    cwd: new URL('..', import.meta.url).pathname,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'intentflow-managed-chromium',
      use: { ...devices['Desktop Chrome'], baseURL, channel: browserChannel },
    },
  ],
});
