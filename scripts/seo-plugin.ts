// Injects the public site URL into index.html and emits robots.txt + sitemap.xml (absolute URLs).
// Set SITE_URL at build time for a custom domain.
import type { Plugin } from 'vite';

export function resolveSiteUrl(raw = process.env.SITE_URL ?? 'https://studentplanner.pages.dev'): string {
  const url = new URL(raw.trim()); // throws on garbage so a bad env var fails the build loudly
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`SITE_URL must be http(s), got ${url.protocol}`);
  return url.origin + url.pathname.replace(/\/+$/, '');
}

export const robotsTxt = (site: string): string => `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n`;

export const sitemapXml = (site: string, lastmod = new Date().toISOString().slice(0, 10)): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc><lastmod>${lastmod}</lastmod></url>\n</urlset>\n`;

export function seoPlugin(): Plugin {
  const site = resolveSiteUrl();
  return {
    name: 'studentplanner-seo',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', site),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt(site) });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml(site) });
    },
  };
}
