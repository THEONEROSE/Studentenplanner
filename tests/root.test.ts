import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest, preferredLang } from '../functions/index.ts';

const go = (headers: Record<string, string>, path = '/') => onRequest({ request: new Request(`https://x.dev${path}`, { headers }) });

test('root: browser language order picks the site, English otherwise', () => {
  assert.equal(preferredLang('nl-NL,nl;q=0.9,en;q=0.8'), 'nl');
  assert.equal(preferredLang('en-GB,en;q=0.9,nl;q=0.8'), 'en');
  assert.equal(preferredLang('de-DE,de;q=0.9,nl;q=0.7,en;q=0.5'), 'nl');
  assert.equal(preferredLang('en;q=0.4, nl;q=0.6'), 'nl');
  assert.equal(preferredLang('fr-FR'), 'en');
  assert.equal(preferredLang(null), 'en');
  assert.equal(preferredLang('nl;q=0, en'), 'en');
});

test('root: the last site used wins over the browser, and the redirect is never cached', () => {
  const r = go({ cookie: 'theme=x; lang=nl', 'accept-language': 'en-US' }, '/?utm=a');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/nl/?utm=a');
  assert.match(r.headers.get('vary') ?? '', /Accept-Language, Cookie/);
  assert.equal(r.headers.get('cache-control'), 'private, no-store');
  assert.equal(go({ cookie: 'lang=de', 'accept-language': 'en' }).headers.get('location'), '/en/');
});
