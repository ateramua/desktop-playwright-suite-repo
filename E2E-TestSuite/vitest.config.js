import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

export default defineConfig({
  test: {
    include: ['E2E-TestSuite/apps/**/*.test.js'],
    globals: true,
    environment: 'node',
    reporters: ['default'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
