import { describe, it } from 'vitest';
import { expectGuideHasSections, expectPremiumGuide } from '../../../shared/htmlGuideContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.radiantroof;

describe('RadiantroofFocus user guide', () => {
  it('ships a premium interactive guide artifact', () => {
    expectPremiumGuide(root, 'docs/radiantroof-user-guide.html', 'RadiantroofFocus');
  });

  it('documents critical real estate operations workflows', () => {
    expectGuideHasSections(root, 'docs/radiantroof-user-guide.html', [
      'welcome',
      'authentication',
      'properties',
      'analytics',
      'admin',
      'backup-and-reliability',
      'commands',
      'faq',
    ]);
  });
});
