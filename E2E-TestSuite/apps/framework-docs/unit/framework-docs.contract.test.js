import { describe, it } from 'vitest';
import { expectGuideHasSections, expectPremiumGuide } from '../../../shared/htmlGuideContracts.js';

const root = '/Users/abditeramu/Documents/repos/desktop-playwright-suite-repo';

describe('Automation framework documentation contracts', () => {
  it('ships premium Playwright framework documentation', () => {
    expectPremiumGuide(root, 'desktop-e2e-qa/docs/index.html', 'Playwright Regression Framework');
    expectGuideHasSections(root, 'desktop-e2e-qa/docs/index.html', [
      'architecture-and-design-philosophy',
      'folder-structure-and-organization',
      'environment-setup-and-dependencies',
      'configuration-and-environments',
      'execution-and-ci-cd',
      'reporting-debugging-and-failure-triage',
      'fixtures-helpers-mocks-and-data',
      'security-and-credentials',
      'commands',
      'faq',
    ]);
  });

  it('ships premium Vitest framework documentation', () => {
    expectPremiumGuide(root, 'E2E-TestSuite/docs/index.html', 'Vitest Unit Test Framework');
    expectGuideHasSections(root, 'E2E-TestSuite/docs/index.html', [
      'architecture-and-design-philosophy',
      'folder-structure-and-organization',
      'environment-setup-and-dependencies',
      'configuration-and-environments',
      'execution-and-ci-cd',
      'reporting-debugging-and-failure-triage',
      'fixtures-helpers-mocks-and-data',
      'security-and-credentials',
      'commands',
      'faq',
    ]);
  });

  it('ships per-application framework guides for both automation layers', () => {
    const guidePaths = [
      'desktop-e2e-qa/docs/apps/aurasafe.html',
      'desktop-e2e-qa/docs/apps/radiantroof-focus.html',
      'desktop-e2e-qa/docs/apps/intentflow.html',
      'desktop-e2e-qa/docs/apps/quantumide.html',
      'E2E-TestSuite/docs/apps/aurasafe.html',
      'E2E-TestSuite/docs/apps/radiantroof-focus.html',
      'E2E-TestSuite/docs/apps/intentflow.html',
      'E2E-TestSuite/docs/apps/quantumide.html',
    ];

    for (const guidePath of guidePaths) {
      expectPremiumGuide(root, guidePath, guidePath.includes('desktop-e2e-qa') ? 'Playwright' : 'Vitest');
    }
  });
});
