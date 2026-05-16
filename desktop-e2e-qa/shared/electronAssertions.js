import fs from 'node:fs';
import { test, expect, _electron as electron } from '@playwright/test';

export function skipUnlessElectronEnabled(rootPath, appName) {
  test.skip(process.env.RUN_ELECTRON_E2E !== 'true', `${appName} Electron E2E is opt-in.`);
  test.skip(!rootPath || !fs.existsSync(rootPath), `${appName} Electron root is not configured or does not exist.`);
}

export async function launchElectronFromRoot(rootPath, extraEnv = {}) {
  return electron.launch({
    args: [rootPath],
    cwd: rootPath,
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
}

export async function expectElectronWindowReady(app) {
  const window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');
  await expect(window.locator('body')).toBeVisible();
  return window;
}
