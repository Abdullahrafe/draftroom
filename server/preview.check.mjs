// Offline check for the Review previews: node server/preview.check.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DELIV, changedLines } from './decisions.mjs';
process.env.OFFICE_PREVIEW_PORT = '8789';
const { preview, draftOf, markdown, designLinks, server } = await import('./preview.mjs');

const folder = 'Check-preview-' + process.pid, dir = path.join(DELIV, folder), put = (f, t) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), t); };
const get = (host, p, headers = {}, method = 'GET') => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: 8789, path: p, method, headers: { host, ...headers } }, r => { let b = ''; r.on('data', d => b += d).on('end', () => ok({ code: r.statusCode, type: r.headers['content-type'], body: b })); }).on('error', no).end());
try {
  put('job.json', JSON.stringify({ title: 'x', preview: ['../../../.env', 'C:/Windows/win.ini'] }));
  put('a-site/index.html', '<script src="/src/main.tsx"></script>'); put('a-site/dist/index.html', 'BUILT'); put('a-site/dist/assets/x.css', 'b{}');
  put('a-site/shots/390.png', 'p'); put('a-site/shots/1440.png', 'p'); put('a-site/node_modules/z/index.html', 'no');
  put('a-handover.md', 'Decision: go\n\n[Frame](https://www.figma.com/design/abc/X?node-id=1-2)'); put('review-a.md', 'r'); put('clip.mp4', '0123456789');
  const v = preview(folder), host = `p0--${folder.toLowerCase()}.localhost:8789`, f = host.replace('p0', 'f');
  assert.deepEqual(v.open.map(o => o.label), ['Open the page', 'Play the video', 'Open in Figma', 'Read the report']);
  assert.equal(v.open[0].url, `http://${host}/`); assert.match(v.pics[0], /1440\.png$/); assert.equal(v.pics.length, 1);
  await new Promise(r => server.listen(8789, '127.0.0.1', r));
  assert.equal((await get(host, '/')).body, 'BUILT'); assert.match((await get(host, '/assets/x.css')).type, /text\/css/);
  assert.match((await get(f, '/a-handover.md')).body, /<p>Decision: go<\/p>/);
  assert.deepEqual([(await get(f, '/clip.mp4', { range: 'bytes=2-4' })).code, (await get(f, '/clip.mp4', { range: 'bytes=2-4' })).body], [206, '234']);
  // nothing outside the job folder, no other address, no writing
  for (const p of ['/../../../.env', '/..%2f..%2f..%2f.env', '/..%5c..%5c..%5c.env', '/%2e%2e/%2e%2e/%2e%2e/CLAUDE.md', '/..%5c..%5c..%5cCLAUDE.md', '/a-site/node_modules/z/index.html', '/C:/Windows/win.ini']) assert.equal((await get(f, p)).code, 404, p);
  for (const h of ['127.0.0.1:8789', 'evil.com', `p9--${folder}.localhost:8789`, 'f--..localhost:8789', 'f--nope.localhost:8789']) assert.equal((await get(h, '/')).code, 404, h);
  assert.equal((await get(host, '/', {}, 'POST')).code, 404);
  // the owner's version of a draft: beside the original, opened again next time
  assert.equal(draftOf(folder), null); put('post.md', 'one');
  assert.deepEqual(draftOf(folder), { name: 'post.md', yours: 'post-yours.md', text: 'one' });
  put('post-yours.md', 'mine'); assert.equal(draftOf(folder).text, 'mine');
  assert.match((await get(f, '/post.md')).body, /<script>/);
} finally { rmSync(dir, { recursive: true, force: true }); server.close(); server.closeAllConnections(); }
assert.doesNotMatch(markdown('<img src=x onerror=alert(1)>\n[a](javascript:alert(1))\n[b](https://x.y/"onmouseover=1)'), /<img|href="javascript|" ?onmouse/);
assert.match(markdown('| a | b |\n|---|---|\n| 1 | **2** |\n\n- x\n- y\n\n1. z'), /<th>a<\/th>[\s\S]*<td><b>2<\/b><\/td>[\s\S]*<ul>\n<li>x[\s\S]*<ol>/);
assert.deepEqual(designLinks(['https://www.figma.com/pricing https://figma.com.evil.io/design/a https://x.webflow.io/, https://developers.webflow.com/a']).map(l => l.name), ['Webflow']);
assert.deepEqual(changedLines('a\r\nb\nc', 'a\nB\nc\nd'), ['changed "b" to "B"', 'added "d"']);
assert.deepEqual([changedLines('a\nb', 'b\na'), changedLines('1\n2\n3\n4', '').length], [[], 3]);
console.log('previews ok');
