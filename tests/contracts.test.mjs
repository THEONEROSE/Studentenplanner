import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.mjs';
import {
  ALLOWED_CALENDAR_HOSTS as NODE_HOSTS,
  resetIcsProxyRateLimit,
} from '../scripts/ics-proxy.mjs';
import {
  ALLOWED_CALENDAR_HOSTS as CF_HOSTS,
  onRequest as cfOnRequest,
  onRequestGet as cfOnRequestGet,
} from '../functions/api/ics-proxy.js';

function invokeNode(handler, pathWithQuery, headers = {}, method = 'GET') {
  return new Promise((resolve) => {
    const resHeaders = {};
    let body = '';
    const req = {
      method,
      url: pathWithQuery,
      headers: {
        host: '127.0.0.1:4173',
        ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
      },
    };
    const res = {
      statusCode: 200,
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      end(chunk) {
        if (chunk) body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
        resolve({ status: this.statusCode, headers: resHeaders, body });
      },
    };
    handler(req, res);
  });
}

async function invokeCf(pathWithQuery, headers = {}, method = 'GET', env = {}) {
  const request = new Request(`https://studentplanner.pages.dev${pathWithQuery}`, {
    method,
    headers,
  });
  const res =
    method === 'GET'
      ? await cfOnRequestGet({ request, env })
      : await cfOnRequest({ request, env });
  const body = await res.text();
  return {
    status: res.status,
    contentType: res.headers.get('content-type') || '',
    body,
  };
}

test('Node proxy and Cloudflare Pages Function share identical allowlist', () => {
  assert.deepEqual(NODE_HOSTS, CF_HOSTS);
});

test('API contract parity between local Node proxy and Cloudflare Pages Function', async (t) => {
  const server = createAppServer();
  const [nodeHandler] = server.listeners('request');

  const cases = [
    {
      name: 'Missing required url query param returns 400 JSON error',
      path: '/api/ics-proxy',
      method: 'GET',
      headers: {},
      expectedStatus: 400,
    },
    {
      name: 'Unsupported POST method returns 405 JSON error',
      path: '/api/ics-proxy?url=https%3A%2F%2Ftalnet.myx.nl%2Fcal.ics',
      method: 'POST',
      headers: {},
      expectedStatus: 405,
    },
    {
      name: 'Non-HTTPS url returns 400 JSON error',
      path: '/api/ics-proxy?url=http%3A%2F%2Ftalnet.myx.nl%2Fcal.ics',
      method: 'GET',
      headers: {},
      expectedStatus: 400,
    },
    {
      name: 'Non-443 port returns 400 JSON error',
      path: '/api/ics-proxy?url=https%3A%2F%2Ftalnet.myx.nl%3A8443%2Fcal.ics',
      method: 'GET',
      headers: {},
      expectedStatus: 400,
    },
    {
      name: 'Non-allowlisted domain returns 403 JSON error',
      path: '/api/ics-proxy?url=https%3A%2F%2Fevil.example.com%2Fcal.ics',
      method: 'GET',
      headers: {},
      expectedStatus: 403,
    },
    {
      name: 'Cross-site Sec-Fetch-Site returns 403 JSON error',
      path: '/api/ics-proxy?url=https%3A%2F%2Ftalnet.myx.nl%2Fcal.ics',
      method: 'GET',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      expectedStatus: 403,
    },
  ];

  for (const c of cases) {
    await t.test(c.name, async () => {
      resetIcsProxyRateLimit();
      const nodeRes = await invokeNode(nodeHandler, c.path, c.headers, c.method);
      const cfRes = await invokeCf(c.path, c.headers, c.method);

      assert.equal(nodeRes.status, c.expectedStatus);
      assert.equal(cfRes.status, c.expectedStatus);

      assert.ok(nodeRes.headers['content-type']?.includes('application/json'));
      assert.ok(cfRes.contentType.includes('application/json'));

      const nodeJson = JSON.parse(nodeRes.body);
      const cfJson = JSON.parse(cfRes.body);
      assert.equal(typeof nodeJson.error, 'string');
      assert.equal(typeof cfJson.error, 'string');
      assert.ok(nodeJson.error.length > 0);
      assert.ok(cfJson.error.length > 0);
    });
  }
});

// Cloudflare Workers throw on fetch(..., { redirect: 'error' }) ("does not make sense at the edge"),
// which made every live calendar sync fail with 502 (issue 22). Emulate that runtime rule here.
test('Pages Function fetches upstream with a redirect mode the Workers runtime accepts', async (t) => {
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const workersFetch = (responder) => async (_url, init = {}) => {
    if (init.redirect && init.redirect !== 'follow' && init.redirect !== 'manual') {
      throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');
    }
    return responder();
  };
  const call = () =>
    cfOnRequestGet({
      request: new Request(
        'https://studentplanner.pages.dev/api/ics-proxy?url=' +
          encodeURIComponent('https://mytimetable.uu.nl/ical?token=abc'),
        { headers: { 'sec-fetch-site': 'same-origin' } }
      ),
      env: {},
    });

  globalThis.fetch = workersFetch(
    () => new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', { status: 200, headers: { 'content-type': 'text/calendar' } })
  );
  const ok = await call();
  assert.equal(ok.status, 200, 'a normal feed must be proxied, not rejected by the runtime');
  assert.match(await ok.text(), /BEGIN:VCALENDAR/);

  globalThis.fetch = workersFetch(
    () => new Response(null, { status: 301, headers: { location: 'https://evil.example.com/x.ics' } })
  );
  const redirected = await call();
  assert.equal(redirected.status, 502, 'redirects are refused, never followed');
  assert.match((await redirected.json()).error, /redirected/);
});
