import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createAppServer, pickEncoding } from '../server.mjs';

function invoke(handler, url, headers = {}, method = 'GET') {
  return new Promise((resolve) => {
    const resHeaders = {};
    const req = { method, url, headers: { host: '127.0.0.1:4173', ...headers } };
    const res = {
      statusCode: 200,
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      end(chunk) {
        resolve({ status: this.statusCode, headers: resHeaders, body: chunk ? Buffer.from(chunk) : Buffer.alloc(0) });
      },
    };
    handler(req, res);
  });
}

test('pickEncoding prefers br, falls back to gzip, honours q=0', () => {
  assert.equal(pickEncoding('gzip, deflate, br'), 'br');
  assert.equal(pickEncoding('gzip'), 'gzip');
  assert.equal(pickEncoding('br;q=0, gzip;q=0.8'), 'gzip');
  assert.equal(pickEncoding('identity'), null);
  assert.equal(pickEncoding(undefined), null);
});

test('Static server compresses text assets and serves robots.txt', async (t) => {
  const dist = await fs.mkdtemp(path.join(os.tmpdir(), 'sp-dist-'));
  t.after(() => fs.rm(dist, { recursive: true, force: true }));
  const js = 'console.log("x");\n'.repeat(200);
  await fs.mkdir(path.join(dist, 'assets'));
  await fs.writeFile(path.join(dist, 'assets', 'app.js'), js);
  await fs.writeFile(path.join(dist, 'index.html'), '<!doctype html><title>t</title>');
  await fs.writeFile(path.join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\n');
  await fs.writeFile(path.join(dist, 'font.woff2'), Buffer.alloc(4096, 1));
  const [handler] = createAppServer(dist).listeners('request');

  await t.test('brotli when accepted, body round-trips', async () => {
    const res = await invoke(handler, '/assets/app.js', { 'accept-encoding': 'gzip, br' });
    assert.equal(res.headers['content-encoding'], 'br');
    assert.equal(res.headers['vary'], 'Accept-Encoding');
    assert.equal(zlib.brotliDecompressSync(res.body).toString(), js);
    assert.ok(res.body.length < js.length);
  });

  await t.test('gzip fallback and identity when nothing accepted', async () => {
    const gz = await invoke(handler, '/assets/app.js', { 'accept-encoding': 'gzip' });
    assert.equal(gz.headers['content-encoding'], 'gzip');
    assert.equal(zlib.gunzipSync(gz.body).toString(), js);

    const plain = await invoke(handler, '/assets/app.js');
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(plain.body.toString(), js);
  });

  await t.test('already-compressed formats are not recompressed', async () => {
    const res = await invoke(handler, '/font.woff2', { 'accept-encoding': 'br' });
    assert.equal(res.headers['content-encoding'], undefined);
    assert.equal(res.headers['content-type'], 'font/woff2');
  });

  await t.test('robots.txt is served as text, not the SPA fallback', async () => {
    const res = await invoke(handler, '/robots.txt');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /^text\/plain/);
    assert.match(res.body.toString(), /User-agent/);
  });
});
