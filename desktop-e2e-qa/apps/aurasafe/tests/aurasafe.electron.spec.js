import { test } from '@playwright/test';
import {
  expectElectronWindowReady,
  launchElectronFromRoot,
  skipUnlessElectronEnabled,
} from '../../../shared/electronAssertions.js';

test.describe('AuraSafe Electron regression', () => {
  test('launches the desktop shell when Electron E2E is enabled', async () => {
    skipUnlessElectronEnabled(process.env.AURASAFE_ELECTRON_ROOT, 'AuraSafe');

    const app = await launchElectronFromRoot(process.env.AURASAFE_ELECTRON_ROOT, {
      NODE_ENV: 'test',
    });
    try {
      await expectElectronWindowReady(app);
    } finally {
      await app.close();
    }
  });
});
