import { defineConfig, devices } from '@playwright/test';
import { appRoots, basePlaywrightOptions, browserChannel, managedPorts } from './config/baseConfig.js';

const baseURL = `http://localhost:${managedPorts.quantumide}`;

export default defineConfig({
  ...basePlaywrightOptions(),
  testDir: './apps/quantumide/tests',
  outputDir: 'test-results/quantumide',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/quantumide', open: 'never' }],
    ['junit', { outputFile: 'test-results/quantumide/junit.xml' }],
  ],
  webServer: {
    command: 'npm run serve-out-rspack',
    cwd: appRoots.quantumide,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      NODE_ENV: 'development',
      PORT: String(managedPorts.quantumide),
    },
  },
  projects: [
    {
      name: 'quantumide-managed-chromium',
      use: { ...devices['Desktop Chrome'], baseURL, channel: browserChannel },
    },
  ],
});
