import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { handleHardenedIcsProxy } from './scripts/ics-proxy.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');
const HOST = '127.0.0.1'; // Localhost-only for security on shared/school Wi-Fi
const PORT = Number(process.env.PORT) || 4173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
};

// Text formats worth compressing. woff2/png are already compressed.
const COMPRESSIBLE_EXT = new Set(['.html', '.js', '.css', '.svg', '.json', '.webmanifest', '.txt', '.xml']);
const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

/** Picks br > gzip from Accept-Encoding, honouring explicit q=0 opt-outs. */
export function pickEncoding(acceptEncoding = '') {
  const accepted = new Set();
  for (const part of String(acceptEncoding).toLowerCase().split(',')) {
    const [name, ...params] = part.trim().split(';');
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    if (name && !(q && Number(q.slice(2)) === 0)) accepted.add(name);
  }
  if (accepted.has('br')) return 'br';
  if (accepted.has('gzip')) return 'gzip';
  return null;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://www.googleapis.com https://graph.microsoft.com https://generativelanguage.googleapis.com https://api.openai.com https://api.anthropic.com https://openrouter.ai http://localhost:* http://127.0.0.1:*",
    "frame-src https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; '),
};

function applySecurityHeaders(res) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(key, value);
  }
}

export function createAppServer(distDir = DIST_DIR) {
  const resolvedDist = path.resolve(distDir);

  return http.createServer(async (req, res) => {
    applySecurityHeaders(res);

    // Block DNS rebinding via Host header validation
    const hostHeader = req.headers.host;
    if (hostHeader && !/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i.test(hostHeader.trim())) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    const parsed = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);

    if (parsed.pathname === '/api/ics-proxy') {
      await handleHardenedIcsProxy(req, res);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.end('Method Not Allowed');
      return;
    }

    let relPath;
    try {
      relPath = decodeURIComponent(parsed.pathname === '/' ? '/index.html' : parsed.pathname);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    // Backslashes are path separators on Windows but not on POSIX, so `..\` would escape dist on
    // one platform and silently hit the SPA fallback on the other. NUL bytes are never legitimate.
    // Reject both outright so traversal attempts get a consistent 403 everywhere.
    if (relPath.includes('\\') || relPath.includes('\0')) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    // Safe static file resolution (blocks path traversal including prefix collisions like dist-secret/)
    let filePath = path.resolve(resolvedDist, `.${relPath}`);
    if (filePath !== resolvedDist && !filePath.startsWith(resolvedDist + path.sep)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    try {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
    } catch {
      // SPA fallback to index.html
      filePath = path.join(resolvedDist, 'index.html');
    }

    try {
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      if (parsed.pathname.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (ext === '.html' || parsed.pathname === '/sw.js') {
        res.setHeader('Cache-Control', 'no-cache');
      }
      let body = data;
      if (COMPRESSIBLE_EXT.has(ext) && data.length > 1024) {
        res.setHeader('Vary', 'Accept-Encoding');
        const encoding = pickEncoding(req.headers['accept-encoding']);
        if (encoding) {
          body =
            encoding === 'br'
              ? await brotli(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
              : await gzip(data);
          res.setHeader('Content-Encoding', encoding);
        }
      }
      res.setHeader('Content-Length', body.length);
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.statusCode = 500;
      res.end('Run "npm run build" first to generate the dist/ app bundle.');
    }
  });
}

// Only bind listener when executed directly (allows importing in tests)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`\n  StudentPlanner running locally at http://${HOST}:${PORT}`);
    console.log(`  Bound to ${HOST} only (protected on shared/school networks).\n`);
  });
}
