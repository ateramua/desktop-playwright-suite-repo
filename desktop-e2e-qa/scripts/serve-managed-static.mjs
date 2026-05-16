import path from 'node:path';
import { appRoots, managedPorts } from '../config/baseConfig.js';
import { runCommand, serveDirectory } from './static-server-lib.mjs';

const appName = process.argv[2];

const apps = {
  aurasafe: {
    label: 'AuraSafe',
    root: appRoots.aurasafe,
    port: managedPorts.aurasafe,
    build: ['npm', ['run', 'build']],
    outDir: 'out',
  },
  intentflow: {
    label: 'IntentFlow',
    root: appRoots.intentflow,
    port: managedPorts.intentflow,
    build: ['npm', ['run', 'build']],
    outDir: 'out',
  },
};

const app = apps[appName];

if (!app) {
  console.error(`Unknown static managed app "${appName}". Expected one of: ${Object.keys(apps).join(', ')}`);
  process.exit(1);
}

if (process.env.SKIP_MANAGED_BUILD !== 'true') {
  console.log(`[${app.label}] building static export before Playwright run`);
  runCommand(app.build[0], app.build[1], {
    cwd: app.root,
    env: {
      ...process.env,
      NODE_ENV: 'production',
    },
  });
}

serveDirectory({
  appName: app.label,
  outDir: path.join(app.root, app.outDir),
  port: app.port,
});
