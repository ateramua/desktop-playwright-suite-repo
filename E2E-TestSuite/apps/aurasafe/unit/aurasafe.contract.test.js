import { describe, expect, it } from 'vitest';
import {
  directoryExists,
  expectDirectories,
  expectFiles,
  fileExists,
  readJson,
  readText,
} from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.aurasafe;

describe('AuraSafe architecture contracts', () => {
  it('keeps the Electron and Next entrypoints in place', () => {
    expectFiles(root, [
      'package.json',
      'next.config.mjs',
      'electron/main/index.mjs',
      'electron/preload/preload.cjs',
      'src/pages/index.jsx',
      'src/pages/vault.jsx',
      'src/pages/settings.jsx',
    ]);
  });

  it('exposes only the rebuilt browser extension platform scripts', () => {
    const pkg = readJson(root, 'package.json');

    expect(pkg.scripts['extension:platform:build']).toContain('extensions/platform/scripts/build-extension.mjs all');
    expect(pkg.scripts['extension:platform:chromium']).toContain('chromium');
    expect(pkg.scripts['extension:platform:firefox']).toContain('firefox');
    expect(pkg.scripts['extension:chrome']).toBeUndefined();
    expect(pkg.scripts['extension:firefox']).toBeUndefined();
  });

  it('keeps extension platform source and generated load targets separated', () => {
    expectDirectories(root, [
      'extensions/platform/background',
      'extensions/platform/content',
      'extensions/platform/manifests',
      'extensions/platform/popup',
      'extensions/platform/shared',
      'extensions/platform/icons',
    ]);

    expect(fileExists(root, 'extensions/chrome/manifest.json')).toBe(false);
    expect(fileExists(root, 'extensions/firefox/manifest.json')).toBe(false);
  });

  it('documents project-level guidance under docs', () => {
    expectFiles(root, [
      'docs/README.md',
      'docs/browser-extension-rebuild-strategy.md',
      'docs/vault-backup-guide.md',
      'docs/vault-resilience-system.md',
    ]);
  });

  it('keeps the desktop bridge contract aligned between Electron and extension code', () => {
    const electronMain = readText(root, 'electron/main/index.mjs');
    const protocol = readText(root, 'extensions/platform/shared/bridge/protocol.js');
    const bridgeClient = readText(root, 'extensions/platform/shared/bridge/desktopBridgeClient.js');

    expect(electronMain).toContain('/bridge/info');
    expect(electronMain).toContain('/bridge/handshake');
    expect(electronMain).toContain('/bridge/command');
    expect(protocol).toContain('BRIDGE_PORT_START = 36000');
    expect(bridgeClient).toContain('/bridge/handshake');
  });

  it('keeps generated browser load outputs rebuildable', () => {
    const buildScript = readText(root, 'extensions/platform/scripts/build-extension.mjs');

    expect(buildScript).toContain("release', 'extensions");
    expect(buildScript).toContain('chromium-platform');
    expect(buildScript).toContain('firefox-platform');
    expect(buildScript).toContain('platformIconRoot');
    expect(directoryExists(root, 'extensions/platform/icons')).toBe(true);
  });
});
