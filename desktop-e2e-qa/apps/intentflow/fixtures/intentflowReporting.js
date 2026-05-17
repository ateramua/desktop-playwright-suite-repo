import { expect, test as base } from '@playwright/test';
import { allure } from 'allure-playwright';

export const test = base;
export { expect };

test.beforeEach(async ({}, testInfo) => {
  const [, feature = 'IntentFlow', behavior = 'Regression'] = testInfo.titlePath;
  await allure.epic('IntentFlow');
  await allure.feature(feature);
  await allure.story(behavior);
  await allure.severity(classifySeverity(testInfo.title));
  await allure.description(`Business rule: ${testInfo.title}`);
});

export function given(description, action) {
  return test.step(`Given ${description}`, action);
}

export function when(description, action) {
  return test.step(`When ${description}`, action);
}

export function then(description, action) {
  return test.step(`Then ${description}`, action);
}

function classifySeverity(title) {
  if (/negative|overspent|overspending|reconciliation|integrity|debt|payment|persistence/i.test(title)) {
    return 'critical';
  }
  if (/handles|unchanged|reject|blocked|warning|exhausted|non-persistent/i.test(title)) {
    return 'normal';
  }
  return 'minor';
}
