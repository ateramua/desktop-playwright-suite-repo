import { expect, test } from '@playwright/test';

export function skipWhenMissingBaseURL(baseURL, appName) {
  test.skip(!baseURL, `${appName} URL is not configured. Set the matching *_WEB_URL value in .env.`);
}

export async function collectRuntimeErrors(page) {
  const errors = [];

  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });

  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console.error: ${message.text()}`);
    }
  });

  return errors;
}

export async function expectStableDocument(page, path = '/') {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  expect(response?.ok(), `Expected ${path} to return a successful response`).toBeTruthy();
  await expect(page.locator('body')).toBeVisible();
  await expect(page.locator('body')).not.toBeEmpty();
}

export async function expectNoRuntimeErrors(errors, options = {}) {
  const allowedPatterns = options.allow || [];
  const unexpectedErrors = errors.filter((error) => (
    !allowedPatterns.some((pattern) => pattern.test(error))
  ));

  expect(unexpectedErrors, `Unexpected browser runtime errors:\n${unexpectedErrors.join('\n')}`).toEqual([]);
}

export async function expectTitleOrHeading(page, pattern) {
  const title = await page.title();
  const heading = await page.locator('h1, h2, h3, [role="heading"]').first().textContent().catch(() => '');
  expect(`${title} ${heading}`).toMatch(pattern);
}
