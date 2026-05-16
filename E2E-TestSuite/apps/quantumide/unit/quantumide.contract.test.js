import { describe, expect, it } from 'vitest';
import {
  expectDirectories,
  expectFiles,
  fileExists,
  readJson,
  readText,
} from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.quantumide;

describe('QuantumIDE architecture contracts', () => {
  it('keeps VS Code OSS fork entrypoints and product identity files in place', () => {
    expectFiles(root, [
      'package.json',
      'product.json',
      'build/lib/electron.ts',
      'scripts/code.sh',
      'src/vs/workbench/workbench.common.main.ts',
    ]);
  });

  it('keeps core scripts aligned with the compiled out entrypoint', () => {
    const pkg = readJson(root, 'package.json');

    expect(pkg.main).toBe('./out/main.js');
    expect(pkg.scripts.dev).toContain('./scripts/code.sh');
    expect(pkg.scripts.compile).toBe('npm run gulp compile');
    expect(pkg.scripts.watch).toContain('watch-client');
  });

  it('keeps Linux packaging icon contract on code.png', () => {
    const product = readJson(root, 'product.json');
    const linuxPackaging = readText(root, 'build/gulpfile.vscode.linux.ts');

    expect(product.linuxIconName).toBe('quantumide');
    expect(fileExists(root, 'resources/linux/code.png')).toBe(true);
    expect(fileExists(root, 'resources/linux/quantumide.png')).toBe(false);
    expect(linuxPackaging).toContain('resources/linux/code.png');
    expect(linuxPackaging).toContain('product.linuxIconName');
  });

  it('preserves platform-specific branded app icons used by Electron', () => {
    expectFiles(root, [
      'resources/darwin/quantumide.icns',
      'resources/win32/quantumide.ico',
      'resources/linux/code.png',
    ]);

    const electronBuild = readText(root, 'build/lib/electron.ts');
    expect(electronBuild).toContain('resources/darwin/quantumide.icns');
    expect(electronBuild).toContain('resources/win32/quantumide.ico');
  });

  it('keeps built-in extension and build roots intact', () => {
    expectDirectories(root, [
      'extensions',
      'extensions/copilot',
      'build',
      'src',
      'resources',
    ]);
  });
});
