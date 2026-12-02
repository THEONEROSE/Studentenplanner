// Vite plugin: injects the public site URL into index.html (canonical, Open Graph,
// JSON-LD) and emits robots.txt + sitemap.xml, which need absolute URLs.
// Set SITE_URL at build time (e.g. in Cloudflare Pages env vars) for a custom domain.

export const DEFAULT_SITE_URL = 'https://studentplanner.pages.dev';

export function resolveSiteUrl(raw = process.env.SITE_URL) {
  const value = (raw || DEFAULT_SITE_URL).trim().replace(/\/+$/, '');
  const url = new URL(value); // throws on garbage so a bad env var fails the build loudly
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`SITE_URL must be http(s), got ${url.protocol}`);
  }
  return url.origin + url.pathname.replace(/\/+$/, '');
}

export function buildRobotsTxt(siteUrl) {
  return ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', `Sitemap: ${siteUrl}/sitemap.xml`, ''].join('\n');
}

export function buildSitemapXml(siteUrl, lastmod = new Date().toISOString().slice(0, 10)) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${siteUrl}/</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    '    <changefreq>monthly</changefreq>',
    '    <priority>1.0</priority>',
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
}

export function seoPlugin() {
  const siteUrl = resolveSiteUrl();
  return {
    name: 'studentplanner-seo',
    transformIndexHtml(html) {
      return html.replaceAll('__SITE_URL__', siteUrl);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: buildRobotsTxt(siteUrl) });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: buildSitemapXml(siteUrl) });
    },
  };
}
