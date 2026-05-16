import { test } from '@playwright/test';
import {
  collectRuntimeErrors,
  expectNoRuntimeErrors,
  expectStableDocument,
  expectTitleOrHeading,
  skipWhenMissingBaseURL,
} from '../../../shared/webAssertions.js';

test.describe('RadiantroofFocus web regression', () => {
  test.beforeEach(({ baseURL }) => {
    skipWhenMissingBaseURL(baseURL, 'RadiantroofFocus');
  });

  test('renders the public landing page without browser runtime errors', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/');
    await expectTitleOrHeading(page, /Radiant|Roof|Realty|property|investment/i);
    await expectNoRuntimeErrors(errors);
  });

  test('renders the login workflow entry point', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/login');
    await expectTitleOrHeading(page, /login|sign in|Radiant/i);
    await expectNoRuntimeErrors(errors);
  });

  test('renders the properties browsing route', async ({ page }) => {
    const errors = await collectRuntimeErrors(page);
    await expectStableDocument(page, '/properties');
    await expectTitleOrHeading(page, /properties|Radiant|Roof/i);
    await expectNoRuntimeErrors(errors);
  });
});
