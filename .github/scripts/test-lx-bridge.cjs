const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const bridge = path.resolve(process.argv[2] || 'internal/lx/bridge.js');
const token = 'lx-bridge-integration-test';
function listen(server) { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server.address().port)); }); }
(async () => {
  let received = ''; let contentType = '';
  const probe = http.createServer((req, res) => { const chunks = []; contentType = req.headers['content-type'] || ''; req.on('data', c => chunks.push(c)); req.on('end', () => { received = Buffer.concat(chunks).toString('utf8'); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ url: 'https://example.com/test-audio.mp3' })); }); });
  const probePort = await listen(probe);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-bridge-test-'));
  const source = [
    "const { EVENT_NAMES, on, send, request } = globalThis.lx;",
    "on(EVENT_NAMES.request, ({ source, action, info }) => {",
    "  if (action !== 'musicUrl') return Promise.reject(new Error('wrong action'));",
    "  return new Promise((resolve, reject) => request('http://127.0.0.1:" + probePort + "/form', { method: 'POST', formData: { source, quality: info.type, title: info.musicInfo.name } }, (err, resp) => { if (err) return reject(err); try { resolve(JSON.parse(resp.body).url); } catch (e) { reject(e); } }));",
    "});",
    "send(EVENT_NAMES.inited, { sources: { kw: { actions: ['musicUrl'], qualitys: ['320k'] } } });"
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'integration.js'), source);
  const child = spawn(process.execPath, [bridge, '--dir', dir, '--port', '0', '--token', token], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = ''; let stderr = '';
  child.stdout.on('data', b => { stdout += b.toString(); }); child.stderr.on('data', b => { stderr += b.toString(); });
  const waitPort = async () => { const until = Date.now() + 10000; while (Date.now() < until) { const m = stdout.match(/LX_LISTEN\s+(\d+)/); if (m) return Number(m[1]); if (child.exitCode !== null) throw new Error('bridge exited: ' + stderr); await new Promise(r => setTimeout(r, 50)); } throw new Error('bridge did not announce its port: ' + stderr); };
  try {
    const port = await waitPort(); const until = Date.now() + 10000; let health;
    while (Date.now() < until) { try { const r = await fetch('http://127.0.0.1:' + port + '/health'); health = await r.json(); if (health.ready) break; } catch {} await new Promise(r => setTimeout(r, 50)); }
    assert.equal(health && health.ready, true, 'custom source did not initialize: ' + stderr);
    const response = await fetch('http://127.0.0.1:' + port + '/resolve', { method: 'POST', headers: { 'content-type': 'application/json', 'x-lx-token': token }, body: JSON.stringify({ source: 'kw', id: 'test-id', title: 'Test Song', artist: 'Test Artist', duration_ms: 180000, quality: '320k' }) });
    const result = await response.json(); assert.equal(response.status, 200, JSON.stringify(result)); assert.equal(result.url, 'https://example.com/test-audio.mp3');
    assert.match(contentType, /^multipart\/form-data;\s*boundary=/i); assert.match(received, /name="source"[\s\S]*kw/); assert.match(received, /name="quality"[\s\S]*320k/); assert.match(received, /name="title"[\s\S]*Test Song/);
    process.stdout.write('LX bridge integration passed: init, request event, Promise URL, multipart formData.\n');
  } finally { child.kill('SIGTERM'); probe.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exitCode = 1; });