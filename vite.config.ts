import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Connect, type Plugin } from 'vite';
import { onRequest } from './functions/api/ics-proxy.ts';
import { onRequest as rootRedirect } from './functions/index.ts';
import { seoPlugin } from './scripts/seo-plugin.ts';

/** Serve the Cloudflare ICS proxy function during `vite` and `vite preview`. */
const proxyHandler: Connect.NextHandleFunction = (req, res) => {
  const request = new Request(`http://localhost/api/ics-proxy${req.url ?? ''}`, { method: req.method ?? 'GET' });
  void onRequest({ request, env: { ALLOWED_ICS_DOMAINS: process.env.ALLOWED_ICS_DOMAINS } }).then(async (r) => {
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
  });
};

/** Same as functions/index.ts on Cloudflare: "/" redirects to /nl/ or /en/. */
const rootHandler: Connect.NextHandleFunction = (req, res, next) => {
  if (new URL(req.url ?? '/', 'http://localhost').pathname !== '/') {
    next();
    return;
  }
  const headers = new Headers();
  for (const name of ['cookie', 'accept-language']) {
    const v = req.headers[name];
    if (typeof v === 'string') headers.set(name, v);
  }
  const r = rootRedirect({ request: new Request(`http://localhost${req.url ?? '/'}`, { headers }) });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end();
};

const functions = (): Plugin => ({
  name: 'pages-functions',
  configureServer: (server) => { server.middlewares.use('/api/ics-proxy', proxyHandler); server.middlewares.use(rootHandler); },
  configurePreviewServer: (server) => { server.middlewares.use('/api/ics-proxy', proxyHandler); server.middlewares.use(rootHandler); },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), functions(), seoPlugin()],
  // Two separate sites, /nl/ and /en/, plus the root language chooser.
  build: { rollupOptions: { input: { root: 'index.html', en: 'en/index.html', nl: 'nl/index.html' } } },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
});
