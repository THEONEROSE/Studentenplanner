import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSiteUrl, buildRobotsTxt, buildSitemapXml, DEFAULT_SITE_URL } from '../scripts/seo-plugin.mjs';

test('resolveSiteUrl falls back to default and strips trailing slashes', () => {
  assert.equal(resolveSiteUrl(''), DEFAULT_SITE_URL);
  assert.equal(resolveSiteUrl('https://planner.example.nl///'), 'https://planner.example.nl');
});

test('resolveSiteUrl rejects non-http schemes and garbage', () => {
  assert.throws(() => resolveSiteUrl('javascript:alert(1)'));
  assert.throws(() => resolveSiteUrl('not a url'));
});

test('robots.txt allows the app, blocks the proxy API and points at the sitemap', () => {
  const txt = buildRobotsTxt('https://a.example');
  assert.match(txt, /^User-agent: \*$/m);
  assert.match(txt, /^Disallow: \/api\/$/m);
  assert.match(txt, /^Sitemap: https:\/\/a\.example\/sitemap\.xml$/m);
});

test('sitemap.xml lists the root URL with a lastmod date', () => {
  const xml = buildSitemapXml('https://a.example', '2026-11-30');
  assert.match(xml, /<loc>https:\/\/a\.example\/<\/loc>/);
  assert.match(xml, /<lastmod>2026-11-30<\/lastmod>/);
});
