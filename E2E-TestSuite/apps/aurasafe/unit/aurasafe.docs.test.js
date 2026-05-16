import { describe, it } from 'vitest';
import { expectGuideHasSections, expectPremiumGuide } from '../../../shared/htmlGuideContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.aurasafe;

describe('AuraSafe user guide', () => {
  it('ships a premium interactive guide artifact', () => {
    expectPremiumGuide(root, 'docs/aurasafe-user-guide.html', 'AuraSafe');
  });

  it('documents critical AuraSafe workflows', () => {
    expectGuideHasSections(root, 'docs/aurasafe-user-guide.html', [
      'welcome',
      'authentication',
      'vault',
      'browser-companion',
      'backup-and-restore',
      'troubleshooting',
      'commands',
      'faq',
    ]);
  });
});
