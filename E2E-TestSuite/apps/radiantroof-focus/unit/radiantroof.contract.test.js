import { describe, expect, it } from 'vitest';
import {
  expectDirectories,
  expectFiles,
  fileExists,
  readJson,
  readText,
} from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.radiantroof;

describe('RadiantroofFocus architecture contracts', () => {
  it('keeps the desktop, client, and server entrypoints in place', () => {
    expectFiles(root, [
      'package.json',
      'electron/main.js',
      'electron/preload.js',
      'radiantroof-client/package.json',
      'radiantroof-client/app/layout.js',
      'radiantroof-client/app/page.js',
      'radiantroof-server/package.json',
      'radiantroof-server/server.js',
    ]);
  });

  it('keeps root build scripts aligned with client and server packages', () => {
    const pkg = readJson(root, 'package.json');

    expect(pkg.scripts.dev).toContain('radiantroof-client run dev');
    expect(pkg.scripts.dev).toContain('radiantroof-server run dev');
    expect(pkg.scripts.build).toBe('npm run build:client && npm run build:server');
    expect(pkg.scripts.dist).toContain('electron-builder');
  });

  it('packages the static Next export consumed by Electron', () => {
    const pkg = readJson(root, 'package.json');
    const electronMain = readText(root, 'electron/main.js');

    expect(pkg.build.files).toContain('radiantroof-client/out/**/*');
    expect(electronMain).toContain('radiantroof-client/out/index.html');
  });

  it('uses the active App Router stylesheet and no stale styles folder', () => {
    const layout = readText(root, 'radiantroof-client/app/layout.js');

    expect(layout).toContain('./globals.css');
    expect(fileExists(root, 'radiantroof-client/styles/global.css')).toBe(false);
  });

  it('keeps documentation grouped under docs', () => {
    expectDirectories(root, ['docs']);
    expectFiles(root, [
      'docs/README.md',
      'docs/backup-user-guide.md',
      'docs/setup-guide.md',
      'docs/radiantroof-conversion-plan.md',
      'docs/radiantroof-user-guide.html',
      'docs/user-guide-sample.html',
    ]);
  });

  it('does not ship default unused Next starter assets', () => {
    expect(fileExists(root, 'radiantroof-client/public/file.svg')).toBe(false);
    expect(fileExists(root, 'radiantroof-client/public/globe.svg')).toBe(false);
    expect(fileExists(root, 'radiantroof-client/public/next.svg')).toBe(false);
    expect(fileExists(root, 'radiantroof-client/public/vercel.svg')).toBe(false);
    expect(fileExists(root, 'radiantroof-client/public/window.svg')).toBe(false);
  });
});
