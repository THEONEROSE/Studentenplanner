import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.mjs';
import {
  isAllowedCalendarHost,
  isPrivateIP,
  resetIcsProxyRateLimit,
} from '../scripts/ics-proxy.mjs';

function invokeHandler(handler, pathWithQuery, headers = {}, method = 'GET') {
  return new Promise((resolve) => {
    const resHeaders = {};
    let body = '';
    const req = {
      method,
      url: pathWithQuery,
      headers: {
        host: '127.0.0.1:4173',
        ...Object.fromEntries(
          Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
        ),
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

test('Private IPv4 & IPv6 CIDR detector blocks loopback, LAN, CGNAT, and metadata ranges', () => {
  assert.equal(isPrivateIP('127.0.0.1'), true);
  assert.equal(isPrivateIP('10.0.0.5'), true);
  assert.equal(isPrivateIP('172.16.10.1'), true);
  assert.equal(isPrivateIP('192.168.1.1'), true);
  assert.equal(isPrivateIP('169.254.169.254'), true);
  assert.equal(isPrivateIP('100.64.0.1'), true);
  assert.equal(isPrivateIP('::1'), true);
  assert.equal(isPrivateIP('fc00::1'), true);
  assert.equal(isPrivateIP('fe80::1'), true);
  assert.equal(isPrivateIP('::ffff:127.0.0.1'), true);

  assert.equal(isPrivateIP('1.1.1.1'), false);
  assert.equal(isPrivateIP('8.8.8.8'), false);
  assert.equal(isPrivateIP('2606:4700:4700::1111'), false);
});

test('Education & calendar domain allowlist accepts trusted school portals and rejects spoofed hosts', () => {
  assert.equal(isAllowedCalendarHost('talnet.myx.nl'), true);
  assert.equal(isAllowedCalendarHost('outlook.office365.com'), true);
  assert.equal(isAllowedCalendarHost('calendar.google.com'), true);
  assert.equal(isAllowedCalendarHost('student.eduarte.nl'), true);
  assert.equal(isAllowedCalendarHost('rocva.instructure.com'), true);

  assert.equal(isAllowedCalendarHost('evil.example.com'), false);
  assert.equal(isAllowedCalendarHost('myx.nl.evil.com'), false);
  assert.equal(isAllowedCalendarHost('fakemyx.nl'), false);
  assert.equal(isAllowedCalendarHost('calendar.google.com.evil.org'), false);
});

test('Server & ICS proxy security regression suite', async (t) => {
  const server = createAppServer();
  const [handler] = server.listeners('request');

  await t.test('Sets required security headers on responses', async () => {
    const res = await invokeHandler(handler, '/');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.ok(res.headers['content-security-policy']?.includes("default-src 'self'"));
  });

  await t.test('Blocks DNS-rebinding Host header spoofing', async () => {
    const res = await invokeHandler(handler, '/', { Host: 'evil.example.com' });
    assert.equal(res.status, 403);
  });

  await t.test('Blocks static path traversal prefix collisions and malformed URIs', async () => {
    const traversal = await invokeHandler(handler, '/%2e%2e%5cdist-secret/file.txt');
    assert.equal(traversal.status, 403);

    const malformed = await invokeHandler(handler, '/%E0%A4%A');
    assert.equal(malformed.status, 400);
  });

  await t.test('Blocks cross-site requests to /api/ics-proxy (CSRF / localhost probing)', async () => {
    resetIcsProxyRateLimit();
    const res = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://example.com/cal.ics'),
      { 'Sec-Fetch-Site': 'cross-site' }
    );
    assert.equal(res.status, 403);
  });

  await t.test('Blocks non-HTTPS, non-443 ports, embedded credentials, and private hosts', async () => {
    resetIcsProxyRateLimit();

    const httpRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('http://example.com/cal.ics')
    );
    assert.equal(httpRes.status, 400);

    const portRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://example.com:8443/cal.ics')
    );
    assert.equal(portRes.status, 400);

    const credRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://user:pass@example.com/cal.ics')
    );
    assert.equal(credRes.status, 400);

    const localhostRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://localhost/cal.ics')
    );
    assert.equal(localhostRes.status, 403);

    const metaRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://169.254.169.254/latest/meta-data/')
    );
    assert.equal(metaRes.status, 403);

    const ipv6LoopbackRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://[::1]/cal.ics')
    );
    assert.equal(ipv6LoopbackRes.status, 403);

    const nonAllowlistedRes = await invokeHandler(
      handler,
      '/api/ics-proxy?url=' + encodeURIComponent('https://evil.example.com/cal.ics')
    );
    assert.equal(nonAllowlistedRes.status, 403);
  });

  await t.test('Enforces 20 req/min rate limit on /api/ics-proxy', async () => {
    resetIcsProxyRateLimit();
    let lastStatus = 200;
    for (let i = 0; i < 21; i++) {
      const res = await invokeHandler(
        handler,
        '/api/ics-proxy?url=' + encodeURIComponent('http://blocked.test/cal.ics')
      );
      lastStatus = res.status;
    }
    assert.equal(lastStatus, 429);
  });
});
