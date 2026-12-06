import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Connect, type Plugin } from 'vite';
import { onRequest } from './functions/api/ics-proxy.ts';
import { seoPlugin } from './scripts/seo-plugin.ts';

/** Serve the Cloudflare ICS proxy function during `vite` and `vite preview`. */
const proxyHandler: Connect.NextHandleFunction = (req, res) => {
  const request = new Request(`http://localhost/api/ics-proxy${req.url ?? ''}`, { method: req.method ?? 'GET' });
  void onRequest({ request, env: { ALLOWED_ICS_DOMAINS: process.env.ALLOWED_ICS_DOMAINS } }).then(async (r) => {
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
  });
};

const icsProxy = (): Plugin => ({
  name: 'ics-proxy',
  configureServer: (server) => { server.middlewares.use('/api/ics-proxy', proxyHandler); },
  configurePreviewServer: (server) => { server.middlewares.use('/api/ics-proxy', proxyHandler); },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), icsProxy(), seoPlugin()],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
});
