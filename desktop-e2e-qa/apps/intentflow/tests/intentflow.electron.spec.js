import { test } from '../fixtures/intentflowReporting.js';
import {
  expectElectronWindowReady,
  launchElectronFromRoot,
  skipUnlessElectronEnabled,
} from '../../../shared/electronAssertions.js';

test.describe('IntentFlow Electron regression', () => {
  test('should launch the desktop shell when Electron E2E is enabled', async () => {
    skipUnlessElectronEnabled(process.env.INTENTFLOW_ELECTRON_ROOT, 'IntentFlow');

    const app = await launchElectronFromRoot(process.env.INTENTFLOW_ELECTRON_ROOT, {
      NODE_ENV: 'test',
    });
    try {
      await expectElectronWindowReady(app);
    } finally {
      await app.close();
    }
  });
});
