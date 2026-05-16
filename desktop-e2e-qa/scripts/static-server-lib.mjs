import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const mimeTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

export function runCommand(command, args, options) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: false,
    ...options,
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function resolveStaticPath(outDir, requestUrl) {
  const url = new URL(requestUrl, 'http://127.0.0.1');
  const decodedPath = decodeURIComponent(url.pathname);
  const safePath = path.normalize(decodedPath).replace(/^(\.\.[/\\])+/, '');
  const candidates = [];

  if (safePath === '/' || safePath === '.') {
    candidates.push(path.join(outDir, 'index.html'));
  } else {
    const directPath = path.join(outDir, safePath);
    candidates.push(directPath);
    candidates.push(path.join(directPath, 'index.html'));
    if (!path.extname(safePath)) {
      candidates.push(path.join(outDir, `${safePath}.html`));
    }
  }

  candidates.push(path.join(outDir, '404.html'));
  candidates.push(path.join(outDir, '404', 'index.html'));
  candidates.push(path.join(outDir, 'index.html'));

  return candidates.find((candidate) => {
    try {
      return fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
}

export function serveDirectory({ outDir, port, appName }) {
  const server = http.createServer((req, res) => {
    const filePath = resolveStaticPath(outDir, req.url || '/');
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const extension = path.extname(filePath);
    res.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': mimeTypes.get(extension) || 'application/octet-stream',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[${appName}] static export server listening on http://127.0.0.1:${port}`);
  });

  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
