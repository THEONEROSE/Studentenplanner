// Injects the public site URL into index.html and emits robots.txt + sitemap.xml (absolute URLs).
// Set SITE_URL at build time for a custom domain.
import type { Plugin } from 'vite';

export function resolveSiteUrl(raw = process.env.SITE_URL ?? 'https://studentplanner.pages.dev'): string {
  const url = new URL(raw.trim()); // throws on garbage so a bad env var fails the build loudly
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`SITE_URL must be http(s), got ${url.protocol}`);
  return url.origin + url.pathname.replace(/\/+$/, '');
}

export const robotsTxt = (site: string): string => `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n`;

/** Both language sites, each listing the other as its alternate. */
export function sitemapXml(site: string, lastmod = new Date().toISOString().slice(0, 10)): string {
  const alternates = ['en', 'nl'].map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${site}/${l}/"/>`).join('');
  const urls = ['en', 'nl'].map((l) => `  <url><loc>${site}/${l}/</loc><lastmod>${lastmod}</lastmod>${alternates}</url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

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
