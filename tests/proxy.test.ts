import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from '../functions/api/ics-proxy.ts';

const FEED = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR';
const call = (target: string | null, init: RequestInit = {}) =>
  onRequest({ request: new Request(`https://app.test/api/ics-proxy${target === null ? '' : `?url=${encodeURIComponent(target)}`}`, init), env: {} });

function withFetch(impl: (url: URL, init?: RequestInit) => Promise<Response>, fn: () => Promise<void>) {
  return async () => {
    const real = globalThis.fetch;
    globalThis.fetch = ((url: URL, init?: RequestInit) => impl(url, init)) as typeof fetch;
    try { await fn(); } finally { globalThis.fetch = real; }
  };
}

test('proxy: rejects bad requests before any fetch', async () => {
  const cases: [Response, number][] = [
    [await call('https://calendar.google.com/x.ics', { method: 'POST' }), 405],
    [await call('https://calendar.google.com/x.ics', { headers: { 'sec-fetch-site': 'cross-site' } }), 403],
    [await call(null), 400],
    [await call('not a url'), 400],
    [await call('http://calendar.google.com/x.ics'), 400],
    [await call('https://calendar.google.com:8443/x.ics'), 400],
    [await call('https://a:b@calendar.google.com/x.ics'), 400],
    [await call('https://169.254.169.254/latest'), 403],
    [await call('https://evil.example/x.ics'), 403],
  ];
  for (const [res, status] of cases) assert.equal(res.status, status, await res.clone().text());
});

test('proxy: passes a valid feed through with redirect: manual', withFetch((_url, init) => {
  assert.equal(init?.redirect, 'manual');
  return Promise.resolve(new Response(FEED, { status: 200 }));
}, async () => {
  const res = await call('https://rooster.uva.nl/ical?token=x');
  assert.equal(res.status, 200);
  assert.equal(await res.text(), FEED);
  assert.equal(res.headers.get('cache-control'), 'no-store');
}));

test('proxy: refuses redirects, oversize bodies and non-calendar responses', async () => {
  const upstream: [Response, number][] = [
    [new Response(null, { status: 301, headers: { location: 'https://evil.example' } }), 502],
    [new Response('x', { status: 404 }), 404],
    [new Response('x'.repeat(6 * 1024 * 1024)), 413],
    [new Response('<html>login</html>'), 422],
  ];
  for (const [res, status] of upstream) {
    await withFetch(() => Promise.resolve(res), async () => {
      assert.equal((await call('https://rooster.uva.nl/ical')).status, status);
    })();
  }
  await withFetch(() => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' })), async () => {
    assert.equal((await call('https://rooster.uva.nl/ical')).status, 504);
  })();
});
