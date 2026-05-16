import { describe, expect, it } from 'vitest';
import { readText } from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.intentflow;

describe('IntentFlow runtime contracts', () => {
  it('keeps Electron development port detection dynamic', () => {
    const devScript = readText(root, 'scripts/electron-dev.cjs');
    const main = readText(root, 'src/main/index.cjs');

    expect(devScript).toContain('INTENTFLOW_DEV_PORT');
    expect(devScript).toContain('listenOnAvailablePort');
    expect(devScript).toContain("require('net')");
    expect(main).toContain('process.env.PORT || 3000');
  });

  it('keeps production static export verification in the build pipeline', () => {
    const verifier = readText(root, 'scripts/verify-production-export.cjs');

    expect(verifier).toContain("mustExist('index.html')");
    expect(verifier).toContain("mustExist('login/index.html')");
    expect(verifier).toContain('verify-production-export: OK');
  });

  it('keeps Plaid relay defaults documented in runnable scripts', () => {
    const relay = readText(root, 'scripts/plaid-webhook-relay.cjs');

    expect(relay).toContain('Number(process.env.PORT) || 8787');
    expect(relay).toContain('PLAID_CLIENT_ID');
    expect(relay).toContain('PLAID_SECRET');
  });
});
