import { describe, expect, it } from 'vitest';
import { readText } from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.radiantroof;

describe('RadiantroofFocus runtime contracts', () => {
  it('keeps the browser client API pointed at the local desktop backend by default', () => {
    const api = readText(root, 'radiantroof-client/lib/api.js');

    expect(api).toContain('NEXT_PUBLIC_API_BASE');
    expect(api).toContain('http://127.0.0.1:5001');
    expect(api).toContain('window.electronAPI.getBackendPort');
  });

  it('keeps server CORS compatible with managed E2E and local desktop ports', () => {
    const server = readText(root, 'radiantroof-server/server.js');

    expect(server).toContain('http://localhost:3000');
    expect(server).toContain('http://localhost:3001');
    expect(server).toContain('http://localhost:3002');
    expect(server).toContain('http://localhost:3003');
    expect(server).toContain('process.env.PORT || 5001');
    expect(server).toContain('/health');
  });

  it('keeps Electron preload APIs available for desktop-specific workflows', () => {
    const preload = readText(root, 'electron/preload.js');

    expect(preload).toContain('contextBridge');
    expect(preload).toContain('electronAPI');
    expect(preload).toContain('getBackendPort');
    expect(preload).toContain('backupDatabase');
    expect(preload).toContain('restoreDatabase');
  });
});
