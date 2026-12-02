import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleHardenedIcsProxy } from './scripts/ics-proxy.mjs';
import { seoPlugin } from './scripts/seo-plugin.mjs';

function dashboardSyncMiddleware(): Plugin {
  return {
    name: 'dashboard-sync-middleware',
    configureServer(server) {
      server.middlewares.use('/api/ics-proxy', async (req, res) => {
        await handleHardenedIcsProxy(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), dashboardSyncMiddleware(), seoPlugin()],
  build: {
    // Never inline fonts as data: URIs; the CSP (font-src 'self' https://fonts.gstatic.com) blocks them.
    assetsInlineLimit: (filePath) => (/\.(woff2?|ttf|otf)$/i.test(filePath) ? false : undefined),
  },
  server: {
    port: 5173,
    host: '127.0.0.1', // Localhost-only binding for security on shared networks
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    },
  },
});
