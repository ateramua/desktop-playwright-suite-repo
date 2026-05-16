import { spawn } from 'node:child_process';
import path from 'node:path';
import { appRoots, managedPorts } from '../config/baseConfig.js';
import { runCommand, serveDirectory } from './static-server-lib.mjs';

const children = [];

function spawnManaged(name, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: appRoots.radiantroof,
    stdio: 'inherit',
    shell: false,
    env: {
      ...process.env,
      ...options.env,
    },
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      return;
    }
    if (code !== 0) {
      console.error(`[radiantroof:${name}] exited with code ${code}`);
      shutdown(code || 1);
    }
  });

  children.push(child);
}

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

if (process.env.SKIP_MANAGED_BUILD !== 'true') {
  console.log('[radiantroof] building client static export before Playwright run');
  runCommand('npm', ['--prefix', 'radiantroof-client', 'run', 'build'], {
    cwd: appRoots.radiantroof,
    env: {
      ...process.env,
      NEXT_PUBLIC_API_BASE: `http://127.0.0.1:${managedPorts.radiantroofServer}`,
      NODE_ENV: 'production',
    },
  });
}

spawnManaged('server', 'npm', ['--prefix', 'radiantroof-server', 'run', 'start'], {
  env: {
    CORS_ORIGIN: `http://127.0.0.1:${managedPorts.radiantroofClient}`,
    PORT: String(managedPorts.radiantroofServer),
    NODE_ENV: 'test',
  },
});

serveDirectory({
  appName: 'radiantroof',
  outDir: path.join(appRoots.radiantroof, 'radiantroof-client', 'out'),
  port: managedPorts.radiantroofClient,
});
