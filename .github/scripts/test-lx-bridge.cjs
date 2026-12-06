'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const bridge = path.resolve(process.argv[2] || 'internal/lx/bridge.js');
const token = 'lx-bridge-callback-test';
function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}
(async () => {
  let multipartType = '';
  let multipartBody = '';
  const multipartBodies = [];
  const probe = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      if (req.url === '/form') {
        multipartType = req.headers['content-type'] || '';
        multipartBody = raw.toString('utf8');
        multipartBodies.push(multipartBody);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ url: 'https://example.com/test-audio.mp3', ok: true }));
      } else if (req.url === '/json') {
        res.writeHead(200, { 'content-type': 'application/json', 'x-probe': 'callback-api' });
        res.end(JSON.stringify({ ok: true, message: 'body must remain text' }));
      } else if (req.url === '/denied') {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'forbidden' }));
      } else {
        res.writeHead(404);
        res.end('not found');
      }
    });
  });
  const probePort = await listen(probe);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-bridge-callback-'));
  const source = [
    "const { EVENT_NAMES, on, send, request } = globalThis.lx;",
    "on(EVENT_NAMES.request, async ({ action, info }) => {",
    "  if (action !== 'musicUrl') throw new Error('wrong action');",
    "  const get = () => new Promise((resolve, reject) => {",
    "    const cancel = request('http://127.0.0.1:" + probePort + "/json', {}, (err, resp, body) => {",
    "      if (err) return reject(err);",
    "      if (typeof cancel !== 'function') return reject(new Error('request must return cancel function'));",
    "      if (typeof resp.body !== 'string' || typeof body !== 'string' || resp.body !== body) return reject(new Error('LX response body must be text'));",
    "      if (resp.statusCode !== 200 || resp.headers['x-probe'] !== 'callback-api') return reject(new Error('response metadata mismatch'));",
    "      try { resolve(JSON.parse(resp.body)); } catch (e) { reject(e); }",
    "    });",
    "  });",
    "  const post = () => new Promise((resolve, reject) => request('http://127.0.0.1:" + probePort + "/form', { method: 'POST', formData: { source: 'wy', quality: info.type, title: info.musicInfo.name } }, (err, resp, body) => {",
    "    if (err) return reject(err);",
    "    if (typeof resp.body !== 'string' || resp.body !== body) return reject(new Error('multipart response body must be text'));",
    "    try { resolve(JSON.parse(resp.body)); } catch (e) { reject(e); }",
    "  }));",
    "  const denied = await new Promise((resolve, reject) => request('http://127.0.0.1:" + probePort + "/denied', {}, (err, resp, body) => err ? reject(err) : resolve({ resp, body })));",
    "  if (denied.resp.statusCode !== 403 || JSON.parse(denied.body).error !== 'forbidden') throw new Error('HTTP error response must be delivered to callback');",
    "  const json = await get();",
    "  if (info.type === '320k') throw new Error('member restriction');",
    "  const form = await post();",
    "  if (!json.ok || form.url !== 'https://example.com/test-audio.mp3') throw new Error('response JSON mismatch');",
    "  return form.url;",
    "});",
    "send(EVENT_NAMES.inited, { sources: { wy: { actions: ['musicUrl'], qualitys: ['320k'] } } });"
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'integration.js'), source);
  const child = spawn(process.execPath, [bridge, '--dir', dir, '--port', '0', '--token', token], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', b => { stdout += b.toString(); });
  child.stderr.on('data', b => { stderr += b.toString(); });
  const waitPort = async () => {
    const until = Date.now() + 10000;
    while (Date.now() < until) {
      const match = stdout.match(/LX_LISTEN\s+(\d+)/);
      if (match) return Number(match[1]);
      if (child.exitCode !== null) throw new Error('bridge exited: ' + stderr);
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('bridge did not announce its port: ' + stderr);
  };
  try {
    const port = await waitPort();
    const until = Date.now() + 10000;
    let health;
    while (Date.now() < until) {
      try {
        const response = await fetch('http://127.0.0.1:' + port + '/health');
        health = await response.json();
        if (health.ready) break;
      } catch (_) {}
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(health && health.ready, true, 'custom source did not initialize: ' + stderr);
    const response = await fetch('http://127.0.0.1:' + port + '/resolve', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-lx-token': token },
      body: JSON.stringify({ source: 'wy', id: 'test-id', title: 'Test Song', artist: 'Test Artist', duration_ms: 180000, quality: '320k' })
    });
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result) + ' stderr=' + stderr);
    assert.equal(result.url, 'https://example.com/test-audio.mp3');
    assert.match(multipartType, /^multipart\/form-data;\s*boundary=/i);
    assert.match(multipartBody, /name="source"[\s\S]*wy/);
    assert.equal(multipartBodies.length, 1, 'fallback should retry with lower quality');
    assert.match(multipartBodies[0], /name="quality"[\s\S]*128k/);
    assert.match(multipartBody, /name="title"[\s\S]*Test Song/);
    assert.match(stderr, /request start POST http:\/\/127\.0\.0\.1:\d+\/form formData=quality,source,title/);
    assert.match(stderr, /request response POST http:\/\/127\.0\.0\.1:\d+\/form status=200/);
    assert.match(stderr, /request response GET http:\/\/127\.0\.0\.1:\d+\/denied status=403/);
    process.stdout.write('LX bridge callback integration passed: callback contract, multipart formData, HTTP errors, and request diagnostics.\n');
  } finally {
    child.kill('SIGTERM');
    probe.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
