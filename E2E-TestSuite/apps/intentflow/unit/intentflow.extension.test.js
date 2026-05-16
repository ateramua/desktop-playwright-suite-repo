import { describe, expect, it } from 'vitest';
import { readText } from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.intentflow;

describe('IntentFlow browser extension contracts', () => {
  it('keeps WXT configured for deterministic extension output', () => {
    const config = readText(root, 'extension/wxt.config.ts');

    expect(config).toContain("outDir: '.output'");
    expect(config).toContain('@wxt-dev/module-react');
    expect(config).toContain('manifest');
  });

  it('keeps extension bridge loopback ports aligned with desktop services', () => {
    const desktopBridge = readText(root, 'extension/src/bridge/desktopBridge.ts');
    const nativeHost = readText(root, 'scripts/extension-native-host.cjs');
    const appBridge = readText(root, 'src/services/extension/extensionBridge.cjs');

    for (const port of ['37631', '37632', '37633']) {
      expect(desktopBridge).toContain(port);
      expect(nativeHost).toContain(port);
      expect(appBridge).toContain(port);
    }
  });

  it('keeps extension entrypoints available for popup, side panel, onboarding, options, and content scripts', () => {
    const entrypoints = [
      'extension/src/entrypoints/background.ts',
      'extension/src/entrypoints/content.ts',
      'extension/src/entrypoints/popup/main.tsx',
      'extension/src/entrypoints/sidepanel/main.tsx',
      'extension/src/entrypoints/options/main.tsx',
      'extension/src/entrypoints/onboarding/main.tsx',
    ];

    for (const entrypoint of entrypoints) {
      expect(readText(root, entrypoint).length).toBeGreaterThan(100);
    }
  });
});
