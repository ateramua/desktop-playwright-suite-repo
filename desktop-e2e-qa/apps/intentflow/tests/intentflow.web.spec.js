import { test } from '../fixtures/intentflowReporting.js';
import {
  collectRuntimeErrors,
  expectNoRuntimeErrors,
  expectStableDocument,
  expectTitleOrHeading,
  skipWhenMissingBaseURL,
} from '../../../shared/webAssertions.js';

test.describe('IntentFlow web regression', () => {
  test.beforeEach(({ baseURL }) => {
    skipWhenMissingBaseURL(baseURL, 'IntentFlow');
  });

  test('should render the login shell without browser runtime errors', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/login/');
    await expectTitleOrHeading(page, /IntentFlow|login|budget|finance|money/i);
    await expectNoRuntimeErrors(errors);
  });

  test('should render settings as a critical desktop workflow', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/settings/');
    await expectTitleOrHeading(page, /settings|IntentFlow|backup/i);
    await expectNoRuntimeErrors(errors);
  });
});
