import { describe, expect, it } from 'vitest';
import { readJson, readText } from '../../../shared/fsContracts.js';
import { projectRoots } from '../../../shared/projectRoots.js';

const root = projectRoots.aurasafe;

describe('AuraSafe browser extension platform', () => {
  it('keeps Chromium manifest aligned with Edge and Chrome loading requirements', () => {
    const manifest = readJson(root, 'extensions/platform/manifests/chromium.json');

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('AuraSafe Companion');
    expect(manifest.permissions).toEqual(expect.arrayContaining(['storage', 'tabs', 'activeTab', 'scripting', 'sidePanel']));
    expect(manifest.host_permissions).toEqual(expect.arrayContaining(['http://127.0.0.1/*', 'http://localhost/*']));
    expect(manifest.side_panel.default_path).toBe('sidepanel/sidepanel.html');
    expect(manifest.background.service_worker).toBe('background/service-worker.js');
  });

  it('keeps Firefox manifest free of Chromium-only side panel APIs', () => {
    const manifest = readJson(root, 'extensions/platform/manifests/firefox.json');

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).not.toContain('sidePanel');
    expect(manifest.side_panel).toBeUndefined();
    expect(manifest.host_permissions).toEqual(expect.arrayContaining(['http://127.0.0.1/*', 'http://localhost/*']));
  });

  it('keeps desktop bridge discovery and authenticated command flow intact', () => {
    const bridgeClient = readText(root, 'extensions/platform/shared/bridge/desktopBridgeClient.js');
    const protocol = readText(root, 'extensions/platform/shared/bridge/protocol.js');

    expect(protocol).toContain('DESKTOP_BRIDGE_PROTOCOL_VERSION = 1');
    expect(protocol).toContain('BRIDGE_PORT_START = 36000');
    expect(protocol).toContain('BRIDGE_PORT_END = 36020');
    expect(bridgeClient).toContain('/bridge/info');
    expect(bridgeClient).toContain('/bridge/handshake');
    expect(bridgeClient).toContain('Authorization: `Bearer ${session.token}`');
  });
});
