import { describe, expect, it } from 'vitest';
import {
  expectDirectories,
  expectFiles,
  fileExists,
  readJson,
  readText,
} from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.intentflow;

describe('IntentFlow architecture contracts', () => {
  it('keeps the Electron, Next, database, and preload entrypoints in place', () => {
    expectFiles(root, [
      'package.json',
      'next.config.js',
      'src/main/index.cjs',
      'src/preload/preload.cjs',
      'src/db/database.config.js',
      'src/pages/index.jsx',
      'src/pages/settings.jsx',
    ]);
  });

  it('keeps desktop build scripts aligned with static export and packaging', () => {
    const pkg = readJson(root, 'package.json');

    expect(pkg.scripts.build).toContain('next build');
    expect(pkg.scripts.build).toContain('verify-production-export');
    expect(pkg.scripts.dist).toContain('electron-builder');
    expect(pkg.build.extraResources[0]).toMatchObject({ from: 'out', to: 'out' });
  });

  it('keeps extension scripts delegated through the parent app package', () => {
    const pkg = readJson(root, 'package.json');
    const extensionPkg = readJson(root, 'extension/package.json');

    expect(pkg.scripts['ext:build']).toBe('npm run build --prefix extension');
    expect(pkg.scripts['ext:test']).toBe('npm run test --prefix extension');
    expect(extensionPkg.scripts.build).toBe('wxt build');
    expect(extensionPkg.scripts.test).toBe('vitest run');
  });

  it('keeps browser extension docs grouped under extension/docs', () => {
    expectDirectories(root, ['extension/docs']);
    expectFiles(root, [
      'extension/docs/README.md',
      'extension/docs/roadmap-status.md',
      'extension/docs/privacy-and-data-use.md',
      'extension/docs/qa-checklist.md',
      'extension/docs/store-listing.md',
      'extension/docs/publishing.md',
    ]);
  });

  it('preserves Safari wrapper references to WXT output', () => {
    const projectFile = readText(
      root,
      'extension/safari/IntentFlow Safari Extension/IntentFlow Safari Extension.xcodeproj/project.pbxproj',
    );

    expect(projectFile).toContain('../../../.output/chrome-mv3/manifest.json');
    expect(projectFile).toContain('../../../.output/chrome-mv3/background.js');
  });

  it('keeps the BrowserWindow icon path backed by a file', () => {
    const main = readText(root, 'src/main/index.cjs');

    expect(main).toContain('../renderer/public/favicon.ico');
    expect(fileExists(root, 'src/renderer/public/favicon.ico')).toBe(true);
  });
});
