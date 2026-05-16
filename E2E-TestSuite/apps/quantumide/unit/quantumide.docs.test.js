import { describe, it } from 'vitest';
import { expectGuideHasSections, expectPremiumGuide } from '../../../shared/htmlGuideContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.quantumide;

describe('QuantumIDE user guide', () => {
  it('ships a premium interactive guide artifact', () => {
    expectPremiumGuide(root, 'docs/quantumide-user-guide.html', 'QuantumIDE');
  });

  it('documents critical IDE and agent workflows', () => {
    expectGuideHasSections(root, 'docs/quantumide-user-guide.html', [
      'welcome',
      'workbench',
      'agent-sessions',
      'extensions',
      'build-system',
      'troubleshooting',
      'commands',
      'faq',
    ]);
  });
});
