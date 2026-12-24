// Page check for the developer agents and QA. Needs only Node and Chrome: no installs.
//   cd "<folder for the results>" && node "<project>/core/agency/dev-skills/page-check.mjs" http://127.0.0.1:4321/ [--port 9333] [--widths 1440,768,390,320] [--section] [--box "h1,.hero img"]
// --section: part of a page, so a missing h1 is fine. --box: print position, size and font of these elements.
// Prints ok / FAIL / look lines, saves pictures in shots/, exits 1 when something fails.
// shortcut: cannot judge text over images, GSAP loops outside the first screen, or taste: look at the pictures.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), url = args[0];
const opt = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : args[i + 1]; };
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url || '')) { console.log('give a page on this PC, such as http://127.0.0.1:4321/'); process.exit(2); }
const port = Number(opt('port', 9333)), widths = opt('widths', '1440,768,390,320').split(',').map(Number);
const section = args.includes('--section'), boxes = opt('box', '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = (kind, name, what) => { if (kind === 'FAIL') process.exitCode = 1; console.log(kind.padEnd(4), name, typeof what === 'string' ? what : JSON.stringify(what)); };

fs.mkdirSync('shots', { recursive: true });
const profile = path.resolve('chrome-profile-' + port);
if (await fetch(`http://127.0.0.1:${port}/json`).then(() => true, () => false)) { console.log(`port ${port} is in use: pass another --port`); process.exit(2); }
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
let tab;
for (let i = 0; i < 60 && !tab; i++) { await sleep(500); tab = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => 0); }
if (!tab) { chrome.kill(); console.log('Chrome did not start'); process.exit(2); }

const ws = new WebSocket(tab.webSocketDebuggerUrl), wait = {}; let n = 0, errs = new Set();
await new Promise(r => ws.onopen = r);
ws.onmessage = e => {
  const { id, result, method, params: p } = JSON.parse(e.data);
  if (id) wait[id](result || {});
  if (method === 'Runtime.exceptionThrown') errs.add(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
  if (method === 'Runtime.consoleAPICalled' && p.type === 'error') errs.add('console: ' + p.args.map(a => a.value ?? a.description).join(' ').slice(0, 200));
  if (method === 'Network.responseReceived' && p.response.status > 399 && !p.response.url.endsWith('/favicon.ico')) errs.add(p.response.status + ' ' + p.response.url);
};
const cdp = (method, params) => new Promise(r => { wait[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (fn, ...a) => {
  const r = await cdp('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(${fn})(...${JSON.stringify(a)})` });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'page script failed');
  return r.result.value;
};
const open = async (width, height, calm) => {
  errs = new Set();
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] });
  await cdp('Page.navigate', { url }); await sleep(2500);
};
const shot = async (name, full) => {
  const [w, h] = await js(() => [innerWidth, document.documentElement.scrollHeight]);
  const { data } = await cdp('Page.captureScreenshot', full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(h, 12000), scale: 1 } } : {});
  fs.writeFileSync(`shots/${name}.png`, data, 'base64');
};
const key = async () => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await sleep(250); };

// ---- runs inside the page
const look = async (w, calm) => {
  const go = async y => { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 200)); };
  for (let y = 0; y < document.body.scrollHeight; y += 450) await go(y);
  await go(0);
  const all = s => [...document.querySelectorAll(s)], shown = e => e.checkVisibility?.() && e.getBoundingClientRect().width > 0;
  const loops = document.getAnimations().filter(a => a.playState === 'running' && a.timeline === document.timeline).length;
  return {
    bad: {
      sidewaysScroll: Math.max(0, document.documentElement.scrollWidth - w),
      noAlt: all('img:not([alt])').length, noImageSize: all('img:not([width]),img:not([height])').length,
      invisibleText: all('h1,h2,h3,p,a,button').filter(e => shown(e) && Number(getComputedStyle(e).opacity) < .1).length,
      ...(calm ? { stillMoving: loops } : {}),
    },
    info: calm ? {} : { runningAnimations: loops, smallTargets: all('a,button,input,select').filter(shown).filter(e => getComputedStyle(e).display !== 'inline').filter(e => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map(e => (e.innerText || e.ariaLabel || e.name || e.tagName).slice(0, 20)) },
  };
};
const boxOf = list => list.split(',').map(s => s.trim()).filter(Boolean).map(s => { const e = document.querySelector(s); if (!e) return s + ' not found'; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return `${s} x${Math.round(r.x)} y${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} ${c.fontSize}/${c.lineHeight} ${c.color}`; });
const contrast = () => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = c => c.slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
  const out = { low: [], unsure: [] };
  for (const e of document.querySelectorAll('body *')) {
    if (!e.checkVisibility?.() || ![...e.childNodes].some(t => t.nodeType === 3 && t.textContent.trim()) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName) || e.closest('svg')) continue;
    const c = getComputedStyle(e), stack = []; let image = false;
    for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p), b = rgba(s.backgroundColor); if (s.backgroundImage !== 'none') image = true; if (b[3]) stack.push(b); if (b[3] === 1) break; }
    const name = e.tagName.toLowerCase() + ' "' + e.textContent.trim().slice(0, 24) + '"';
    if (image) { out.unsure.push(name); continue; }
    const bg = stack.reverse().reduce((b, a) => over(a, b), [255, 255, 255]), x = lum(over(rgba(c.color), bg)), y = lum(bg);
    const ratio = (Math.max(x, y) + .05) / (Math.min(x, y) + .05), px = parseFloat(c.fontSize), need = px >= 24 || (px >= 18.66 && Number(c.fontWeight) >= 700) ? 3 : 4.5;
    if (ratio < need) out.low.push(`${name} ${(Math.floor(ratio * 100) / 100).toFixed(2)}:1, needs ${need}:1`);
  }
  return out;
};
const head = () => {
  const m = k => document.querySelector(`meta[name="${k}"],meta[property="${k}"]`)?.content;
  return { title: document.title, lang: document.documentElement.lang, description: m('description'), robots: m('robots'), ogTitle: m('og:title'), h1: document.querySelectorAll('h1').length, main: document.querySelectorAll('main').length,
    headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => h.tagName + ' ' + h.innerText.trim().slice(0, 40)), words: document.body.innerText,
    links: [...document.querySelectorAll('a')].map(a => { const h = a.getAttribute('href') || ''; return { h, ok: h.startsWith('#') && h.length > 1 ? !!document.getElementById(h.slice(1)) : !!h && h !== '#' }; }) };
};
const focused = () => { const e = document.activeElement; if (!e || e === document.body) return ''; const c = getComputedStyle(e); return `${e.tagName} "${(e.innerText || e.ariaLabel || e.name || '').trim().slice(0, 24)}" ${(c.outlineStyle === 'none' || c.outlineWidth === '0px') && c.boxShadow === 'none' ? 'NO RING: look at it' : 'ring'}`; };

try {
  for (const d of ['Page', 'Runtime', 'Network']) await cdp(d + '.enable');
  for (const [w, calm] of [...widths.map(w => [w]), [390, 1]]) {
    await open(w, 900, calm);
    const name = w + (calm ? '-reduced' : ''), r = await js(look, w, !!calm);
    say(errs.size || Object.values(r.bad).some(Boolean) ? 'FAIL' : 'ok', name, { ...r.bad, ...r.info });
    for (const e of errs) say('FAIL', name, e);
    await shot(name + '-screen'); await shot(name, true);
    for (const b of await js(boxOf, boxes)) say('box', name, b);
    const c = await js(contrast);
    if (!calm) { for (const l of c.low) say('FAIL', name, 'contrast ' + l); if (c.unsure.length) say('look', name, 'contrast over an image or gradient: ' + c.unsure.slice(0, 8).join(', ')); }
  }
  await open(1366, 650); await shot('1366x650-screen');
  for (const w of [1440, 390]) {
    await open(w, 900); await js(() => { document.documentElement.style.fontSize = '200%'; }); await sleep(300);
    const wide = await js(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
    say(wide ? 'FAIL' : 'ok', w + ' text 200%', { sidewaysScroll: wide }); await shot(w + '-text200', true);
  }
  await open(1440, 900);
  const { words, links, ...h } = await js(head); fs.writeFileSync('shots/text.txt', words);
  say(!h.title || !h.lang || (!section && (h.h1 !== 1 || h.main !== 1)) ? 'FAIL' : 'ok', 'head', h);
  for (const l of links) if (!l.ok) say('FAIL', 'link', (l.h || '(empty)') + ' goes nowhere');
  for (let i = 0, last = ''; i < 40; i++) { await key(); const f = await js(focused); if (!f) break; if (i < 3) await shot('focus-' + (i + 1)); if (f !== last) say(f.includes('NO RING') ? 'look' : 'tab', String(i + 1), f); last = f; }
} finally {
  const closed = new Promise(r => chrome.once('exit', r)); cdp('Browser.close'); await Promise.race([closed, sleep(8000)]); ws.close();
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
}
