import { test } from '@playwright/test';
import {
  collectRuntimeErrors,
  expectNoRuntimeErrors,
  expectStableDocument,
  expectTitleOrHeading,
  skipWhenMissingBaseURL,
} from '../../../shared/webAssertions.js';

test.describe('AuraSafe web shell regression', () => {
  test.beforeEach(({ baseURL }) => {
    skipWhenMissingBaseURL(baseURL, 'AuraSafe');
  });

  test('renders the application shell without browser runtime errors', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/');
    await expectTitleOrHeading(page, /AuraSafe|vault|password|security/i);
    await expectNoRuntimeErrors(errors);
  });

  test('loads the vault route as a core desktop workflow', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/vault/');
    await expectTitleOrHeading(page, /AuraSafe|vault|password/i);
    await expectNoRuntimeErrors(errors);
  });
});
