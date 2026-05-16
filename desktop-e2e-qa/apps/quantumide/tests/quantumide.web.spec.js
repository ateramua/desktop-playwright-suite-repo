import { test } from '@playwright/test';
import {
  collectRuntimeErrors,
  expectNoRuntimeErrors,
  expectStableDocument,
  expectTitleOrHeading,
  skipWhenMissingBaseURL,
} from '../../../shared/webAssertions.js';

test.describe('QuantumIDE web regression', () => {
  test.beforeEach(({ baseURL }) => {
    skipWhenMissingBaseURL(baseURL, 'QuantumIDE');
  });

  test('renders the workbench shell without browser runtime errors', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/');
    await expectTitleOrHeading(page, /QuantumIDE|Code|workbench|editor/i);
    await expectNoRuntimeErrors(errors, {
      allow: [
        /Failed to load resource/,
      ],
    });
  });
});
