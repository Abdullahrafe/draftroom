// Previews for the Review card: finds the page, pictures, videos, drafts and design links of a job, and shows them
// on http://<key>--<job folder>.localhost:8781. That is another origin than the office page (8780) on purpose: code in
// a draft must never be able to press Approve. Every job gets its own address, so links like /assets/x.css work.
import { pipeline } from 'node:stream';
import { createHash } from 'node:crypto';
import http from 'node:http';
import { readFileSync, existsSync, readdirSync, realpathSync, statSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { DELIV, safeName } from './decisions.mjs';

export const PORT = Number(process.env.OFFICE_PREVIEW_PORT || 8781);
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', txt: 'text/plain', csv: 'text/plain', xml: 'text/xml' };
const PIC = /\.(png|jpe?g|webp|gif)$/i, FILM = /\.(mp4|webm|mov)$/i, SKIP = /^(\.|node_modules$|theme$|qa-engineer-checks$)/;
const OWN = /^(brief|grade|feed)\.|^(score|review)-|^lessons-proposed/i;              // not the work itself
const isDraft = f => /\.(md|txt)$/i.test(f) && !OWN.test(f) && !/handover/i.test(f);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function inside(root, f) {
  try { const r = realpathSync(root), x = realpathSync(f); return x === r || x.startsWith(r + path.sep); } catch { return false; }
}
function walk(dir, depth = 5) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(d => SKIP.test(d.name) ? [] : d.isDirectory() ? (depth ? walk(path.join(dir, d.name), depth - 1) : []) : d.isFile() ? [path.join(dir, d.name)] : []);
}
const best = (list, ranks) => { for (const r of ranks) { const f = list.find(x => r.test(x.replaceAll('\\', '/'))); if (f) return f; } };
const builds = f => !/\.(tsx|jsx|ts)["']/.test(readFileSync(f, 'utf8'));            // a source page that needs a build shows nothing

function parts(folder) {
  const dir = path.join(DELIV, folder), job = JSON.parse(readFileSync(path.join(dir, 'job.json'), 'utf8'));
  const top = readdirSync(dir, { withFileTypes: true }), files = top.filter(d => d.isFile() && d.name !== 'job.json').map(d => d.name);
  // job.json may name files itself: "preview": ["F:/.../page.html"], inside the job folder
  const named = [job.preview || []].flat().map(f => path.resolve(dir, String(f))).filter(f => inside(dir, f));
  const all = [...named, ...files.map(f => path.join(dir, f))];
  const pages = all.filter(f => /\.html$/i.test(f)), pics = all.filter(f => PIC.test(f)), films = all.filter(f => FILM.test(f)), shots = [];
  for (const d of top.filter(d => d.isDirectory() && !SKIP.test(d.name))) {
    const inner = walk(path.join(dir, d.name));
    const page = best(inner.filter(f => f.endsWith('index.html') && builds(f)), [/\/(dist|out|build|reference)\/index\.html$/, /./]);
    const shot = best(inner.filter(f => PIC.test(f)), [/\/1440-screen\.png$/, /\/1440(x900)?\.png$/, /\/(desktop|home)[^/]*\.png$/, /\/(shots|out|stills|exports?)\//]);
    if (page) pages.push(page);
    if (shot) shots.push(shot);
    films.push(...inner.filter(f => FILM.test(f)).slice(0, 2));
  }
  const uniq = l => [...new Set(l)];
  return { dir, job, files, pages: uniq(pages).slice(0, 4), films: uniq(films).slice(0, 4), pics: uniq([...pics.filter(f => /preview\.\w+$/i.test(f)), ...shots, ...pics]).slice(0, 7) };
}

export const picture = folder => { try { return parts(folder).pics[0]; } catch { return undefined; } };   // the card picture as a file, for the phone

const HOSTS = [[/(^|\.)figma\.com$/, 'Figma', /^\/(design|proto|file|board|slides|make)\//], [/\.framer\.(app|website|ai)$/, 'Framer'], [/\.webflow\.io$/, 'Webflow'], [/\.myshopify\.com$/, 'Shopify']];
export function designLinks(texts) {
  const out = new Map();
  for (const m of texts.join('\n').matchAll(/https:\/\/[^\s<>"'`)\]|\\]+/g)) {
    let u; try { u = new URL(m[0].replace(/[.,;:]+$/, '')); } catch { continue; }
    const h = HOSTS.find(([host, , p]) => host.test(u.hostname) && (!p || p.test(u.pathname)));
    if (h && !u.username) out.set(u.href, h[1]);
  }
  return [...out].slice(0, 4).map(([url, name]) => ({ url, name }));
}

const at = (key, folder, rel = '') => `http://${key}--${folder.toLowerCase()}.localhost:${PORT}/${rel.split(/[\\/]/).map(encodeURIComponent).join('/')}`;
const nice = f => path.basename(f).replace(/\.\w+$/, '').replace(/[-_]+/g, ' ');
const excerpt = t => { const s = t.split('\n').filter(l => l.trim() && !/^(#|---|\||```|>|Decision:)/.test(l.trim())).join(' ').replace(/[*_`]|\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*[-\d.]+\s/, ''); return s.length > 220 ? s.slice(0, 220).replace(/\s\S*$/, '') + '…' : s; };

export function preview(folder) {
  const { dir, job, files, pages, films, pics } = parts(folder);
  const url = f => at('f', folder, path.relative(dir, f));
  const read = f => readFileSync(path.join(dir, f), 'utf8');
  const drafts = files.filter(isDraft), hand = files.filter(f => /\.(md|txt)$/i.test(f) && /handover/i.test(f));
  const open = [
    ...pages.map((f, i) => ({ label: pages.length > 1 ? `Open ${path.relative(dir, f).split(path.sep)[0].replace(/(-site|\.html)$/, '').replace(/[-_]+/g, ' ')}` : 'Open the page', url: at('p' + i, folder, path.basename(f) === 'index.html' ? '' : path.basename(f)) })),
    ...films.map(f => ({ label: films.length > 1 ? 'Play ' + nice(f) : 'Play the video', url: url(f) })),
    ...designLinks([JSON.stringify(job.links || []).replaceAll('\\', ''), ...[...drafts, ...hand].map(read)]).map(l => ({ label: 'Open in ' + l.name, url: l.url })),
    ...(drafts.length ? drafts.slice(0, 3).map(f => ({ label: drafts.length > 1 ? 'Read ' + nice(f) : 'Read the draft', url: url(path.join(dir, f)) })) : hand.slice(0, 1).map(f => ({ label: 'Read the report', url: url(path.join(dir, f)) }))),
  ];
  return { edit: drafts.length > 0, about: String(job.about || '').slice(0, 300) || (drafts[0] ? excerpt(read(drafts[0])) : ''), pics: pics.map(url), film: pics.length ? '' : films[0] ? url(films[0]) : '', open, files: files.map(f => ({ name: f, url: url(path.join(dir, f)) })) };
}

// The main text draft, and the owner's version of it once there is one (name-yours.md, beside the original).
export function draftOf(folder) {
  const { dir, files } = parts(folder);
  const name = files.find(f => isDraft(f) && !/-yours\.\w+$/i.test(f));
  if (!name) return null;
  const yours = name.replace(/\.(\w+)$/, '-yours.$1');
  return { name, yours, text: readFileSync(path.join(dir, files.includes(yours) ? yours : name), 'utf8') };
}

// ---- markdown as a page. shortcut: headings, lists, tables, code, bold and links only; enough for our drafts.
const line = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
export function markdown(t) {
  const out = []; let m, code = null, list = '', table = null;
  const shut = () => { if (list) { out.push(`</${list}>`); list = ''; } if (table) { out.push('</table></div>'); table = null; } };
  for (const l of t.replace(/\r/g, '').split('\n')) {
    if (/^\s*```/.test(l)) { if (code) { out.push(`<pre>${esc(code.join('\n'))}</pre>`); code = null; } else { shut(); code = []; } continue; }
    if (code) { code.push(l); continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      if (/^[\s|:-]+$/.test(l)) continue;
      const tag = table ? 'td' : 'th'; if (!table) { shut(); out.push('<div class="t"><table>'); table = true; }
      out.push('<tr>' + l.trim().slice(1, -1).split(/(?<!\\)\|/).map(c => `<${tag}>${line(c.trim().replaceAll('\\|', '|'))}</${tag}>`).join('') + '</tr>'); continue;
    }
    if ((m = /^\s*(?:([-*+])|\d+[.)])\s+(.*)$/.exec(l))) {
      const want = m[1] ? 'ul' : 'ol'; if (list !== want) { shut(); out.push(`<${want}>`); list = want; }
      out.push('<li>' + line(m[2].replace(/^\[x\]\s/i, '☑ ').replace(/^\[ \]\s/, '☐ ')) + '</li>'); continue;
    }
    if (!l.trim()) { if (table) shut(); continue; }
    shut();
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) out.push(`<h${m[1].length}>${line(m[2])}</h${m[1].length}>`);
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) out.push('<hr>');
    else if ((m = /^>\s?(.*)$/.exec(l))) out.push(`<blockquote>${line(m[1])}</blockquote>`);
    else out.push(`<p>${line(l)}</p>`);
  }
  if (code) out.push(`<pre>${esc(code.join('\n'))}</pre>`);
  shut(); return out.join('\n');
}
// A Copy button under each heading of a draft: that section as plain text. The page may run this one script and no other.
const COPY = `for (const h of document.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6)')) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Copy';
  b.onclick = async () => {
    const part = [];
    for (let e = b.nextElementSibling; e && !(/^H\\d$/.test(e.tagName) && e.tagName <= h.tagName); e = e.nextElementSibling) {
      if (e.tagName === 'BUTTON') continue;
      const links = [...e.querySelectorAll('a')].filter(a => a.textContent !== a.getAttribute('href'));
      for (const a of links) a.append(' (' + a.getAttribute('href') + ')');
      part.push(e.innerText);
      for (const a of links) a.lastChild.remove();
    }
    try { await navigator.clipboard.writeText(part.join('\\n\\n').trim()); b.textContent = 'Copied'; } catch { b.textContent = 'Could not copy'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 2000);
  };
  h.after(b);
}`;
const DRAFT_CSP = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${createHash('sha256').update(COPY).digest('base64')}'`;
const sheet = (title, html, script = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>
body{margin:0;background:#141415;color:#ededed;font:16px/26px "IBM Plex Sans","Segoe UI",system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:48px 24px 96px;overflow-wrap:anywhere}
h1{font-size:28px;line-height:36px;font-weight:500;margin:0 0 24px}h2{font-size:20px;line-height:28px;font-weight:500;margin:40px 0 12px}h3,h4,h5,h6{font-size:16px;font-weight:500;margin:28px 0 8px}
p,ul,ol{margin:0 0 16px}li{margin:4px 0}a{color:#e0a458}code,pre{font:13px/20px "IBM Plex Mono",Consolas,monospace;background:#232325;border-radius:4px}code{padding:2px 4px}pre{padding:16px;overflow:auto}
.t{overflow-x:auto;margin:0 0 24px}table{border-collapse:collapse;font-size:14px;line-height:20px;overflow-wrap:normal}th,td{text-align:left;vertical-align:top;padding:8px 16px 8px 0;border-bottom:1px solid #333}th{font-weight:500;color:#a1a1a6}
blockquote{margin:0 0 16px;padding-left:16px;border-left:2px solid #444;color:#a1a1a6}hr{border:0;border-top:1px solid #333;margin:32px 0}
button{font:12px/16px inherit;color:#ededed;background:#232325;border:1px solid #333;border-radius:8px;padding:4px 12px;margin:0 0 12px;cursor:pointer}button:hover{background:#2c2c2f}h1+button{margin-top:-12px}</style></head><body><main>${html}</main>${script && `<script>${script}</script>`}</body></html>`;

export function stream(req, res, f, head) {
  const size = statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (size && from > to) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
  res.writeHead(m ? 206 : 200, { 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', ...head, 'Content-Length': to - from + 1, ...(m ? { 'Content-Range': `bytes ${from}-${to}/${size}` } : {}) });
  if (!size) return res.end();
  pipeline(createReadStream(f, { start: from, end: to }), res, () => {});   // closes the file when the browser leaves; an open film cannot be replaced
}

export const server = http.createServer((req, res) => {
  const no = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(sheet('Not here', `<p>${text}</p>`)); };
  try {
    const [, key, n, name] = /^([pfd])(\d?)--([\w.-]+)\.localhost:\d+$/i.exec(req.headers.host || '') || [];
    const folder = safeName(name) && readdirSync(DELIV).find(d => d.toLowerCase() === name.toLowerCase());
    if (!folder || !['GET', 'HEAD'].includes(req.method)) return no(404, 'Open this from the Review card in the office page.');
    const root = key === 'f' ? path.join(DELIV, folder) : path.dirname(parts(folder).pages[Number(n)] || '');
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    if (root === '.' || rel.includes('\0') || rel.split(/[\\/]/).some(s => /^\.|^node_modules$/.test(s))) return no(404, 'This file is not here.');
    let f = path.join(root, rel);
    if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!existsSync(f) || !inside(root, f)) return no(404, 'This file is not here any more.');
    const ext = path.extname(f).slice(1).toLowerCase();
    if (ext === 'md') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': DRAFT_CSP });
      return res.end(sheet(path.basename(f), markdown(readFileSync(f, 'utf8')), COPY));
    }
    const type = TYPES[ext] || 'text/plain';
    stream(req, res, f, { 'Content-Type': /^text|json|javascript|svg/.test(type) ? type + '; charset=utf-8' : type, 'Cache-Control': 'no-cache' });
  } catch (e) { if (!res.headersSent) no(500, esc(e.message)); else res.destroy(); }
});
