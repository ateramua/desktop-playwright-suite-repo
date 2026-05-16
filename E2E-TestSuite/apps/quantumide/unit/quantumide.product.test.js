import { describe, expect, it } from 'vitest';
import { readJson, readText } from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.quantumide;

describe('QuantumIDE product and build contracts', () => {
  it('keeps product identity aligned with QuantumIDE branding', () => {
    const product = readJson(root, 'product.json');

    expect(product.nameShort).toMatch(/QuantumIDE/i);
    expect(product.nameLong).toMatch(/QuantumIDE/i);
    expect(product.applicationName).toContain('quantumide');
    expect(product.linuxIconName).toBe('quantumide');
  });

  it('keeps telemetry disabled or explicitly controlled in product configuration', () => {
    const productText = readText(root, 'product.json');

    expect(productText).toMatch(/telemetry/i);
    expect(productText).toMatch(/enableTelemetry|aiConfig|dataCollection/i);
  });

  it('keeps the development shell guarded by the Node 22 launcher', () => {
    const pkg = readJson(root, 'package.json');
    const launcher = readText(root, 'scripts/ensure-node22.sh');

    expect(pkg.scripts.dev).toContain('ensure-node22.sh');
    expect(launcher).toMatch(/node/i);
    expect(launcher).toMatch(/22/);
  });

  it('keeps extension compile scripts available for built-in extension validation', () => {
    const pkg = readJson(root, 'package.json');

    expect(pkg.scripts['watch-extensions']).toContain('watch-extensions');
    expect(pkg.scripts['compile-extensions-build']).toContain('compile-extensions-build');
    expect(pkg.scripts['extensions-ci']).toContain('extensions-ci');
  });
});
