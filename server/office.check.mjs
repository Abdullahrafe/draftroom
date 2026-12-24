// Self-check for the web server: who may call it, and uploads. node server/office.check.mjs
// Starts the real server on spare ports with temporary data; no window is opened and nothing is sent.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 8797, PREVIEW = 8796, OWN = `http://127.0.0.1:${PORT}`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'office-check-'));
const server = spawn(process.execPath, [fileURLToPath(new URL('./office.mjs', import.meta.url))], { stdio: 'ignore',
  env: { ...process.env, OFFICE_PORT: PORT, OFFICE_PREVIEW_PORT: PREVIEW, OFFICE_DATA: T, OFFICE_EVENTS: path.join(T, 'events.jsonl'), OFFICE_INBOX: path.join(T, 'inbox.jsonl'), OFFICE_THREADS: path.join(T, 'threads.json'), OFFICE_FILES: path.join(T, 'files'), OFFICE_NO_OPEN: '1' } });
// http.request and not fetch: fetch does not let a test choose the Host header.
const call = (method, url, headers = {}, body) => new Promise((done, fail) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, method, path: url, headers }, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => done({ code: res.statusCode, head: res.headers, body: b })); });
  req.on('error', fail); req.end(body);
});
const json = { 'Content-Type': 'application/json' }, file = { 'Content-Type': 'application/octet-stream' };
const chat = headers => call('POST', '/api/chat', headers, JSON.stringify({ message: 'hi' }));
try {
  let up;
  for (let i = 0; i < 100 && !up; i++) { up = await call('GET', '/api/health').catch(() => null); if (!up) await new Promise(r => setTimeout(r, 100)); }
  assert.equal(JSON.parse(up?.body || '{}').pid, server.pid, `the test server did not start (is port ${PORT} in use?)`);
  assert.equal(up.head['x-frame-options'], 'DENY');
  assert.equal((await call('GET', '/api/jobs', { Host: `evil.test:${PORT}` })).code, 403, 'another name pointed at this PC');
  for (const [why, headers] of [['a website', { ...json, Origin: 'https://evil.test' }], ['a draft', { ...json, Origin: `http://p0--job.localhost:${PREVIEW}` }], ['a plain form', { 'Content-Type': 'text/plain' }]])
    assert.equal((await chat(headers)).code, 403, `${why} must not send messages`);
  assert.equal((await call('POST', '/api/upload?name=a.png', { ...file, Origin: 'https://evil.test' }, 'x')).code, 403, 'a website must not upload');
  assert.ok(!fs.existsSync(path.join(T, 'inbox.jsonl')), 'nothing got in');
  assert.equal((await chat({ ...json, Origin: OWN })).code, 200, 'the office page itself may');
  for (const [name, end] of [['صورة.png', /-file\.png$/], ['لقطة الشاشة.jpg', /-file\.jpg$/], ['logo.png', /-logo\.png$/]]) {
    const r = await call('POST', '/api/upload?name=' + encodeURIComponent(name), { ...file, Origin: OWN }, 'x');
    assert.match(JSON.parse(r.body).file, end, name);
  }
  // a window that stopped at a permission question is named until it moves on
  const log = e => fs.appendFileSync(path.join(T, 'events.jsonl'), JSON.stringify({ ts: new Date().toISOString(), session: 's1', ...e }) + '\n');
  const line = async () => JSON.parse((await call('GET', '/api/status')).body).text;
  fs.writeFileSync(path.join(T, 'alive-desk'), new Date().toISOString());
  assert.match(await line(), /open but not listening/);
  log({ ev: 'DeskStatus', project: '', waiting: true }); assert.match(await line(), /desk window is waiting for your OK/);
  log({ ev: 'PostToolUse' }); assert.doesNotMatch(await line(), /waiting for your OK/);
  console.log('office ok');
} finally {
  server.kill(); await new Promise(r => server.exitCode === null && server.signalCode === null ? server.once('exit', r) : r());
  fs.rmSync(T, { recursive: true, force: true });
}
