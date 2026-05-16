import { describe, it } from 'vitest';
import { expectGuideHasSections, expectPremiumGuide } from '../../../shared/htmlGuideContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.intentflow;

describe('IntentFlow user guide', () => {
  it('ships a premium interactive guide artifact', () => {
    expectPremiumGuide(root, 'docs/intentflow-user-guide.html', 'IntentFlow');
  });

  it('documents critical finance and extension workflows', () => {
    expectGuideHasSections(root, 'docs/intentflow-user-guide.html', [
      'welcome',
      'authentication',
      'finance-data',
      'plaid-and-sync',
      'backup-and-restore',
      'browser-extension',
      'commands',
      'faq',
    ]);
  });
});
