import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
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
};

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
      res.end(req.method === 'HEAD' ? undefined : data);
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
