// Draftroom live office: http://127.0.0.1:8780
// Serves web/office.html, streams data/events.jsonl (written by Claude Code hooks) over SSE, and runs the
// review tray, agent settings, playbook updates and the Notion leads board. No dependencies beyond Node.
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, openSync, readSync, closeSync, appendFileSync, mkdirSync, createWriteStream, rmSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { leadsByStage } from './notion.mjs';
import * as todo from './todo.mjs';
import * as crm from './crm.mjs';
import { preview, draftOf, stream, server as previews, PORT as PREVIEW_PORT } from './preview.mjs';
import { safeName, roster, rebuild, jobs, decide, editDraft, notes, removeNote, business, saveBusiness, styles, setStyle, updates, applyUpdate, rejectUpdate, DELIV } from './decisions.mjs';
import * as repeats from './repeats.mjs';
import { labels } from './models.mjs';
import { saveJson, loadJson, beating } from './safe-file.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.OFFICE_PORT || 8780);
const DATA = process.env.OFFICE_DATA || path.join(ROOT, 'data');
const EVENTS = process.env.OFFICE_EVENTS || path.join(DATA, 'events.jsonl');
const ROSTER = path.join(ROOT, 'core', 'agency', 'roster.json');
mkdirSync(path.dirname(EVENTS), { recursive: true });

const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const body = (req, max = 1e6) => new Promise((ok, no) => { let b = '', big = false; req.setEncoding('utf8'); req.on('error', no); req.on('data', d => { if (big) return; b += d; if (b.length > max) { big = true; b = ''; no(new Error('That is too long to send. Put it in a file and attach it.')); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(e); } }); });

// ---- events over SSE --------------------------------------------------------------------------------
const clients = new Set();
let offset = existsSync(EVENTS) ? statSync(EVENTS).size : 0, carry = '';
function tail() {
  if (!existsSync(EVENTS)) return;
  const size = statSync(EVENTS).size;
  if (size < offset) offset = 0;                              // file was rotated
  if (size === offset) return;
  const fd = openSync(EVENTS, 'r'); const buf = Buffer.alloc(size - offset);
  readSync(fd, buf, 0, buf.length, offset); closeSync(fd); offset = size;
  const lines = (carry + buf.toString('utf8')).split('\n'); carry = lines.pop();
  for (const l of lines) if (l.trim()) for (const c of clients) c.write(`data: ${l}\n\n`);
}
setInterval(tail, 400);
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000);
// only: just these events. A chat line is rare between tool calls, so finding the last ones needs a longer look back.
function recent(n, only) {
  if (!existsSync(EVENTS)) return [];
  const size = statSync(EVENTS).size, len = Math.min(size, only ? 4e6 : 200000);
  const fd = openSync(EVENTS, 'r'); const buf = Buffer.alloc(len); readSync(fd, buf, 0, len, size - len); closeSync(fd);
  return buf.toString('utf8').split('\n').map(l => l.replace(/^[\0\s]+/, '')).filter(l => l.startsWith('{') && (!only || only.some(ev => l.includes(`"ev":"${ev}"`)))).slice(-n).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

// ---- leads (cached) ---------------------------------------------------------------------------------
let leadsCache = { at: 0, data: null, error: null };
async function leads() {
  if (Date.now() - leadsCache.at < 60000 && (leadsCache.data || leadsCache.error)) return leadsCache;
  try { leadsCache = { at: Date.now(), data: await leadsByStage(), error: null }; }
  catch (e) { leadsCache = { at: Date.now(), data: null, error: e.message }; }
  return leadsCache;
}

// ---- the desk and project windows (tools/session.mjs) ---------------------------------------------
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const fresh = (file, ms) => { try { return Date.now() - Date.parse(readFileSync(path.join(DATA, file), 'utf8')) < ms; } catch { return false; } };
// alive: the desk is listening for messages. open: its window runs (tools/session.mjs), which starts a little earlier.
const desk = () => ({ alive: fresh('desk-alive', 180000), open: fresh('alive-desk', 60000), phone: Boolean(beating(path.join(DATA, 'phone-bot.json'))) });
// Why nobody will read a message right now, or ''. A project has its own window, which follow() opens.
const unread = project => project || desk().alive ? '' : desk().open ? 'The desk window is open but not listening yet. Your message is kept.' : 'No desk is open, so nobody has read this yet. Click "Open desk". Your message is kept.';
// The status line under the chat: would a message get through now, and was the last one answered?
const WHEN = ts => new Date(ts).toTimeString().slice(0, 5);
const CHAT = ['Brief', 'Reply', 'DeskStatus'];
const opening = () => [...recent(40).filter(e => !CHAT.includes(e.ev)), ...recent(200, ['Brief', 'Reply']), ...recent(1, ['DeskStatus'])].sort((a, b) => String(a.ts).localeCompare(String(b.ts)));   // what a page shows when it opens
function asked(project) {                                         // their messages since the last answer in that chat
  let list = [];
  for (const e of recent(2000, CHAT)) if ((e.project || '') === project) { if (e.ev === 'Brief') list.push(e); else if (e.ev === 'Reply') list = []; }
  return list;
}
function unanswered(project) {
  const since = Date.parse(asked(project)[0]?.ts) || 0;
  return Date.now() - since < 6 * 36e5 ? since : 0;              // shortcut: older than 6 hours is not worth a warning
}
// A window that stopped at a permission question (tools/hooks/event.mjs), until that session does anything else.
function asking() {
  const waits = new Map();
  for (const e of recent(300)) if (e.waiting) waits.set(e.session, e); else if (/^(PreToolUse|PostToolUse|Stop|UserPromptSubmit)$/.test(e.ev)) waits.delete(e.session);
  const e = [...waits.values()].reverse().find(w => fresh('alive-' + (w.project || 'desk'), 60000));
  return !e ? '' : e.project ? `The window for ${threads()[e.project]?.name || e.project}` : 'The desk window';
}
function status(project) {
  const p = project && Object.hasOwn(threads(), project) ? threads()[project] : null, name = p?.name || project;
  let level = 'ok', text;
  if (p && fresh('alive-' + project, 60000)) text = `${name}: its window is open.`;
  else if (p) { level = 'warn'; text = `${name}: its window is closed. Your next message opens it.`; }
  else if (desk().alive) text = 'The desk is open.';
  else if (desk().open) { level = 'warn'; text = 'The desk window is open but not listening yet. If this stays, look at its terminal window.'; }
  else { level = 'bad'; text = 'No desk is open, so messages wait. Click "Open desk".'; }
  const since = level === 'ok' ? unanswered(p ? project : '') : 0, min = Math.floor((Date.now() - since) / 60000);
  if (since && min >= 2) { level = 'warn'; text = `No answer yet to your ${WHEN(since)} message (${min} min). Look at its terminal window: it may be busy, or waiting for a permission.`; }
  else if (since) text += ' Working on your message…';
  const who = asking();
  if (who) { level = 'warn'; text = `${who} is waiting for your OK. Answer the question in its terminal window.`; }
  return { level, text };
}
// OFFICE_NO_OPEN: tests only, nothing is opened on screen.
const openWindow = (file, args) => { if (process.env.OFFICE_NO_OPEN) return console.log('would open', file, JSON.stringify(args)); execFileSync(file, args, { windowsHide: true }); };
// Start-Process, not "cmd start": the new window must get its own keyboard and screen, not this server's pipes.
const ps = s => `'${s.replace(/'/g, "''")}'`;
const openSession = (...args) => openWindow('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-Process -WindowStyle Normal -FilePath ${ps(process.execPath)} -ArgumentList ${[`"${path.join(ROOT, 'tools', 'session.mjs')}"`, ...args].map(ps).join(',')}`]);

// The first of the office's own files, followed through their imports, that is missing or does not parse.
function brokenPart(file, seen = new Set()) {
  if (seen.has(file)) return ''; seen.add(file);
  try { execFileSync(process.execPath, ['--check', file], { windowsHide: true, stdio: 'ignore' }); } catch { return path.relative(ROOT, file); }
  for (const m of readFileSync(file, 'utf8').matchAll(/^import .*from '(\.[^']+)'/gm)) { const b = brokenPart(path.resolve(path.dirname(file), m[1]), seen); if (b) return b; }
  return '';
}
// Restart button: the ports close first, then a new hidden server starts (as start-office.vbs does) and this one ends.
function restart() {
  for (const s of [server, previews]) { s.closeAllConnections(); s.close(); }
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-Process -WindowStyle Hidden -FilePath ${ps(process.execPath)} -ArgumentList ${ps(`"${fileURLToPath(import.meta.url)}"`)}`], { windowsHide: true });
  process.exit(0);
}

// ---- chat with the Agency Head ----------------------------------------------------------------------
// The page drops each message in data/inbox.jsonl. The desk (a Claude Code window) watches that file and answers
// with tools/reply.mjs, which appends a Reply event to data/events.jsonl; the page shows it from the event stream.
const INBOX = process.env.OFFICE_INBOX || path.join(DATA, 'inbox.jsonl');
// Projects: each new project opens its own Claude Code window. data/threads.json maps project slug ->
// name, title, brief, created, archived.
const THREADS = process.env.OFFICE_THREADS || path.join(DATA, 'threads.json');
const threads = () => loadJson(THREADS, {}, kept => note('', `The project list was damaged, so it starts empty. The old file is kept as ${path.basename(kept)}.`));
const saveThreads = t => saveJson(THREADS, t);
function archiveProject(slug, archived) {
  const t = threads();
  if (!Object.hasOwn(t, slug)) throw new Error('That project is not on the list any more. Reload the page.');
  const same = !archived && Object.entries(t).find(([s, p]) => s !== slug && !p.archived && p.name && p.name === t[slug].name);
  if (same) throw new Error(`You already have an open project called ${t[slug].name}.`);
  t[slug].archived = archived; saveThreads(t);
}
function newProject(text, paths = '', name = '') {
  const t = threads();
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (name && Object.values(t).some(p => !p.archived && (p.name || '').toLowerCase() === name.toLowerCase())) return { error: `You already have a project called ${name}. Choose it in the menu, or use another name.` };
  let slug = (name || text).toLowerCase().replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 4).join('-') || 'project';
  slug = new Date().toLocaleDateString('en-CA') + '-' + slug;
  while (t[slug]) slug += '-2';
  t[slug] = { name: name || text.split(/\s+/).slice(0, 5).join(' ').slice(0, 60), title: 'Project: ' + slug, brief: text.slice(0, 500), created: new Date().toISOString() };
  saveThreads(t);
  const prompt = `Draftroom project "${slug}". You are the Agency Head for this one project; follow "Project sessions" in CLAUDE.md ` +
    `(answer the owner in the office page with: node tools/reply.mjs --project ${slug} "..."). Owner's brief:\n\n${text}${paths}`;
  // The brief goes in a file: Windows cuts off a long link, and Arabic or Urdu text is six times longer in one.
  try {
    writePrompt(slug, prompt); openProject(slug);
  } catch (e) {
    const now = threads(); delete now[slug]; saveThreads(now);      // or its name would stay taken by a project that never opened
    throw new Error(`The new session did not open, so the project was not made. Try again. (${e.message.split('\n')[0].slice(0, 200)})`);
  }
  return { slug };
}

// What a project window is told first, and how it hears the owner afterwards. It goes in a file, never on a command line.
function writePrompt(slug, prompt) {
  mkdirSync(path.join(DATA, 'prompts'), { recursive: true });
  writeFileSync(path.join(DATA, 'prompts', slug + '.md'), `${prompt}\n\nFirst run \`node tools/desk-watch.mjs --once --project ${slug}\` with Bash run_in_background: it wakes you with follow-up messages. Start it again first thing each time, then answer.\n`);
}
// Opening a window counts as open at once, so a second message cannot open a second one.
function openProject(slug) {
  openSession('project', slug);
  writeFileSync(path.join(DATA, 'alive-' + slug), new Date().toISOString());
}
const note = (project, text) => appendFileSync(EVENTS, JSON.stringify({ ts: new Date().toISOString(), ev: 'DeskStatus', agent: 'head', project, text }) + '\n');
// A window that was closed, or failed to start, is opened again. Its brief stays; a line on top stops a redo.
const AGAIN = 'Reopened window.';
function follow(slug) {
  const p = threads()[slug];
  if (p.archived || fresh('alive-' + slug, 60000)) return;
  const file = path.join(DATA, 'prompts', slug + '.md'), brief = readFileSync(file, 'utf8');
  if (!brief.startsWith(AGAIN)) writeFileSync(file, `${AGAIN} The work below may be partly or fully done: first check workspace/deliverables/${slug}/ and the messages for this project in data/events.jsonl, tell the owner where it stands and wait for a go-ahead before changing anything.\n\n${brief}`);
  openProject(slug);
  note(slug, `Opened the window for ${p.name || slug} again.`);
}

// "Open folder" on a review card. explorer.exe ends with code 1 even when it worked, so it is not waited for.
function openFolder(folder) {
  const dir = path.join(DELIV, folder);
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error('That folder is not there any more.');
  if (process.env.OFFICE_NO_OPEN) return console.log('would open', dir);
  spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

// Files dropped in the chat: saved as they are, never opened or run by the server.
const FILES = process.env.OFFICE_FILES || path.join(ROOT, 'data', 'inbox', 'files'), MAX_FILE = 1e9;
const SHOW = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const ownFile = n => typeof n === 'string' && n === path.basename(n) && /^[a-z0-9]+-[\w.-]+$/i.test(n) && existsSync(path.join(FILES, n));
async function upload(req, res, name) {
  const big = () => json(res, 413, { error: 'That file is over 1 GB. Put it in a folder and paste the path instead.' });
  if (Number(req.headers['content-length']) > MAX_FILE) return big();
  const clean = path.basename(String(name || 'file')).normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^-*\./, 'file.').replace(/^[-.]+/, '').slice(-80) || 'file';   // صورة.png keeps its .png
  const file = Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + '-' + clean, f = path.join(FILES, file);
  mkdirSync(FILES, { recursive: true });
  let size = 0;
  try { await pipeline(req, async function* (src) { for await (const c of src) { size += c.length; if (size > MAX_FILE) throw new Error('too big'); yield c; } }, createWriteStream(f, { flags: 'wx' })); }
  catch (e) { rmSync(f, { force: true }); if (!res.headersSent && !req.destroyed) return size > MAX_FILE ? big() : json(res, 500, { error: 'The file did not save. Try again.' }); return; }
  if (!size) { rmSync(f, { force: true }); return json(res, 400, { error: 'That file is empty.' }); }
  json(res, 200, { file });
}
function sendFile(req, res, name) {
  if (!ownFile(name)) return json(res, 404, { error: 'not found' });
  const type = SHOW[name.split('.').pop().toLowerCase()];
  stream(req, res, path.join(FILES, name), { 'Content-Type': type || 'application/octet-stream', ...(type ? {} : { 'Content-Disposition': 'attachment' }) });
}

async function chat(req, res) {
  const b = await body(req);
  const files = (Array.isArray(b.files) ? b.files : []).filter(ownFile).slice(0, 20), paths = files.length ? ` [files: ${files.map(f => path.join(FILES, f)).join(' ; ')}]` : '';
  const text = String(b.message || '').trim().slice(0, 8000) || (files.length ? 'Look at these files.' : '');
  if (!text) return json(res, 400, { error: 'empty message' });
  if (b.project === 'new') {
    const { slug, error } = newProject(text, paths, b.name);
    if (error) return json(res, 400, { error });
    appendFileSync(EVENTS, JSON.stringify({ ts: new Date().toISOString(), ev: 'Brief', agent: 'you', project: slug, text, files }) + '\n');
    appendFileSync(EVENTS, JSON.stringify({ ts: new Date().toISOString(), ev: 'DeskStatus', agent: 'head', project: slug, text: `Opened a window for ${threads()[slug].name}. Answer its permission questions there.` }) + '\n');
    return json(res, 200, { ok: true, project: slug });
  }
  const project = b.project && Object.hasOwn(threads(), b.project) ? b.project : '';
  if (project) follow(project);                                   // opens its window if it was closed
  const msg = { id: Date.now().toString(36), ts: new Date().toISOString(), to: safeName(b.to) ? b.to : 'head', project, text: text + paths };
  appendFileSync(INBOX, JSON.stringify(msg) + '\n');
  appendFileSync(EVENTS, JSON.stringify({ ts: msg.ts, ev: 'Brief', agent: 'you', to: msg.to, project, id: msg.id, text, files }) + '\n');
  const why = unread(project);
  if (why) appendFileSync(EVENTS, JSON.stringify({ ts: msg.ts, ev: 'DeskStatus', agent: 'head', project, text: why }) + '\n');
  json(res, 200, { ok: true, id: msg.id });
}

// Weekly briefs go in like a chat message, once a desk is there to take them.
function weekly() {
  if (!desk().alive) return;
  repeats.run(jobs(), r => {
    const ts = new Date().toISOString(), id = Date.now().toString(36), text = `Weekly job: ${r.brief}`;
    appendFileSync(INBOX, JSON.stringify({ id, ts, to: 'head', project: '', text: `${text} (the owner set this to repeat: make the job and run it without asking, and put "repeat": "${r.id}" in its job.json)` }) + '\n');
    appendFileSync(EVENTS, JSON.stringify({ ts, ev: 'Brief', agent: 'you', to: 'head', project: '', id, text }) + '\n');
  }, r => note('', `Skipped this week's "${r.brief.slice(0, 60)}": the last one still waits for your review.`));
}
setInterval(() => { try { weekly(); } catch (e) { console.log('weekly briefs:', e.message); } }, 60000);

// Live guide on the Clients page: same desk, but its own event type so answers do not also go to the phone.
async function guide(req, res) {
  const b = await body(req, 8e6), id = Date.now().toString(36), text = String(b.text || '').trim().slice(0, 6000), l = b.lead;
  if (!text) return json(res, 400, { error: 'Write or paste something first.' });
  let shot = '';
  if (b.shot) {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.shot);
    if (!m) return json(res, 400, { error: 'That picture could not be read. Try a PNG or JPG.' });
    shot = path.join(ROOT, 'data', 'inbox', 'media', `guide-${id}.${m[1]}`);
    mkdirSync(path.dirname(shot), { recursive: true }); writeFileSync(shot, Buffer.from(m[2], 'base64'));
  }
  const ts = new Date().toISOString(), tab = { today: 'Today', all: 'All leads', hunt: 'Find leads' }[b.tab] || '';
  appendFileSync(EVENTS, JSON.stringify({ ts, ev: 'Guide', who: 'you', text, shot: Boolean(shot) }) + '\n');
  appendFileSync(INBOX, JSON.stringify({ id, ts, to: 'guide', project: '', text: text + (shot ? ` [screenshot: ${shot}]` : '') + (l ? ` [lead on the board: ${JSON.stringify(l).slice(0, 3000)}]` : '') + (tab ? ` [they are on the ${tab} tab]` : '') + (b.today ? ` [today so far: ${JSON.stringify(b.today).slice(0, 800)}]` : '') }) + '\n');
  json(res, 200, { ok: true, id });
}

// Only this page may call the POST endpoints (blocks other local sites from driving the agency).
const sameOrigin = req => { const o = req.headers.origin; return !o || o === `http://127.0.0.1:${PORT}` || o === `http://localhost:${PORT}`; };

// ---- http -------------------------------------------------------------------------------------------
const HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('X-Frame-Options', 'DENY');                       // a draft or website cannot hide this page under its own button
    if (!HOSTS.includes(req.headers.host)) return json(res, 403, { error: 'forbidden' });   // nor read it by pointing its own name here
    const u = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
      const job = u.searchParams.get('job') || '';                 // the Output link in Notion: straight to the work
      if (safeName(job)) { let to; try { to = preview(job).open.find(o => !o.url.includes('/reference/'))?.url; } catch {} if (to) { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }); return res.end(); } }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(readFileSync(path.join(ROOT, 'web', 'office.html')));
    }
    if (req.method === 'GET' && u.pathname === '/guide') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(readFileSync(path.join(ROOT, 'web', 'guide.html')));
    }
    if (req.method === 'GET' && u.pathname === '/draftroom.ico') {
      res.writeHead(200, { 'Content-Type': 'image/x-icon' });
      return res.end(readFileSync(path.join(ROOT, 'web', 'draftroom.ico')));
    }
    if (req.method === 'GET' && u.pathname === '/clients') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(readFileSync(path.join(ROOT, 'web', 'clients.html')));
    }
    if (u.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: recent\ndata: ${JSON.stringify(opening())}\n\n`);
      clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    if (u.pathname === '/api/roster') return json(res, 200, { ...roster(), models: labels(path.join(DATA, 'models.json')) });
    if (u.pathname === '/api/threads') return json(res, 200, threads());
    if (u.pathname === '/api/desk') return json(res, 200, desk());
    if (u.pathname === '/api/status') return json(res, 200, status(u.searchParams.get('project') || ''));
    if (u.pathname === '/api/jobs') { const mine = styles(); return json(res, 200, jobs().map(j => { if (j.status === 'review') try { j.view = preview(j.folder); } catch (e) { j.view = null; } j.style = mine.includes(j.folder); return j; })); }
    if (req.method === 'GET' && u.pathname === '/api/business') return json(res, 200, { text: business() });
    if (req.method === 'GET' && u.pathname === '/api/repeats') return json(res, 200, repeats.list());
    if (u.pathname === '/api/updates') return json(res, 200, updates());
    if (u.pathname === '/api/leads') return json(res, 200, await leads());
    if (req.method === 'GET' && u.pathname === '/api/crm') return json(res, 200, await crm.view(u.searchParams.has('fresh')));
    if (req.method === 'GET' && u.pathname === '/api/todo/guide') return json(res, 200, await todo.guide(u.searchParams.get('id') || ''));
    if (req.method === 'GET' && u.pathname === '/api/todo') return json(res, 200, await todo.view(u.searchParams.has('fresh')));
    if (u.pathname === '/api/health') return json(res, 200, { ok: true, pid: process.pid, port: PORT, events: existsSync(EVENTS) ? statSync(EVENTS).size : 0, clients: clients.size });
    if (req.method === 'GET' && u.pathname === '/api/upload') return sendFile(req, res, u.searchParams.get('file'));
    if (req.method === 'POST' && u.pathname === '/api/upload') return sameOrigin(req) && req.headers['content-type'] === 'application/octet-stream' ? await upload(req, res, u.searchParams.get('name')) : json(res, 403, { error: 'forbidden' });
    if (req.method === 'POST' && (!sameOrigin(req) || !/application\/json/.test(req.headers['content-type'] || ''))) return json(res, 403, { error: 'forbidden' });
    if (req.method === 'POST' && u.pathname === '/api/chat') return await chat(req, res);
    if (req.method === 'GET' && u.pathname === '/api/guide') return json(res, 200, recent(200, ['Guide']).filter(e => e.who !== 'status').slice(-30));
    if (req.method === 'POST' && u.pathname === '/api/guide') return await guide(req, res);
    if (req.method === 'POST' && u.pathname === '/api/restart') {
      const broken = brokenPart(fileURLToPath(import.meta.url));
      if (broken) return json(res, 500, { error: `${broken} has a mistake, so the office was not restarted.` });
      try { rebuild(); }                                              // office.config.json reaches the agents
      catch { return json(res, 500, { error: 'The agents could not be built, so the office was not restarted. Check office.config.json.' }); }
      json(res, 200, { ok: true });
      return void setTimeout(restart, 200);                        // after the answer has left
    }
    if (req.method === 'POST' && u.pathname === '/api/desk/open') { openSession('desk'); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/api/crm/lead') { const r = await crm.add(await body(req)); leadsCache.at = 0; return json(res, 200, r); }
    if (req.method === 'POST' && u.pathname === '/api/crm/do') { const b = await body(req); const r = await crm.act(String(b.id || ''), String(b.action || ''), b.channel); leadsCache.at = 0; return json(res, 200, r); }
    if (req.method === 'POST' && u.pathname === '/api/todo') { const b = await body(req); return json(res, 200, await todo.add({ title: b.title, due: b.due })); }
    if (req.method === 'POST' && u.pathname === '/api/threads/archive') { const b = await body(req); archiveProject(String(b.project || ''), b.archived !== false); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/api/todo/step') { const b = await body(req); return json(res, 200, await todo.tickStep(String(b.id || ''), String(b.step || ''), Boolean(b.done))); }
    if (req.method === 'POST' && u.pathname === '/api/todo/tick') { const b = await body(req); return json(res, 200, await todo.tick(String(b.id || ''), Boolean(b.done))); }
    if (req.method === 'POST' && u.pathname === '/api/review') {
      const b = await body(req);
      if (!safeName(b.folder)) return json(res, 400, { error: 'bad folder' });
      return json(res, 200, await decide(b.folder, Boolean(b.approved), String(b.reason || '').slice(0, 500)));
    }
    if (req.method === 'POST' && u.pathname === '/api/folder') {
      const b = await body(req);
      if (!safeName(b.folder)) return json(res, 400, { error: 'bad folder' });
      openFolder(b.folder); return json(res, 200, { ok: true });
    }
    if (u.pathname === '/api/draft') {                              // GET reads the main text draft, POST saves the owner's version
      const b = req.method === 'POST' ? await body(req) : { folder: u.searchParams.get('folder') };
      if (!safeName(b.folder)) return json(res, 400, { error: 'bad folder' });
      const d = draftOf(b.folder);
      if (!d) return json(res, 404, { error: 'This job has no text draft to edit.' });
      if (req.method !== 'POST') return json(res, 200, d);
      if (!String(b.text || '').trim()) return json(res, 400, { error: 'The box is empty, so nothing was saved.' });
      return json(res, 200, editDraft(b.folder, d, String(b.text)));
    }
    if (req.method === 'POST' && u.pathname === '/api/business') { saveBusiness((await body(req)).text || ''); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/api/style') {
      const b = await body(req);
      if (!safeName(b.folder)) return json(res, 400, { error: 'bad folder' });
      const d = b.on ? draftOf(b.folder) : null;
      if (b.on && !d) return json(res, 404, { error: 'This job has no text draft to copy the style from.' });
      setStyle(b.folder, d); return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && u.pathname === '/api/repeats') { const b = await body(req); if (b.stop) repeats.remove(String(b.stop)); else repeats.add(b.day, b.brief); return json(res, 200, repeats.list()); }
    if (req.method === 'GET' && u.pathname === '/api/notes') return json(res, 200, notes(String(u.searchParams.get('slug') || '')));
    if (req.method === 'POST' && u.pathname === '/api/notes/remove') {
      const b = await body(req);
      removeNote(String(b.slug || ''), String(b.kind || ''), String(b.note || '')); return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && u.pathname === '/api/agent') {
      const b = await body(req); const r = roster();
      const a = r.agents.find(x => x.slug === b.slug);
      if (!a) return json(res, 404, { error: 'no such agent' });
      if (b.model && ['opus', 'sonnet', 'haiku', 'fable'].includes(b.model)) a.model = b.model;
      if (b.effort && ['low', 'medium', 'high', 'xhigh', 'max'].includes(b.effort)) a.effort = b.effort;
      saveJson(ROSTER, r); rebuild();
      return json(res, 200, { ok: true, agent: a });
    }
    if (req.method === 'POST' && u.pathname === '/api/update/apply') {
      const b = await body(req);
      if (!safeName(b.file)) return json(res, 400, { error: 'bad file' });
      applyUpdate(b.file); return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && u.pathname === '/api/update/reject') {
      const b = await body(req);
      if (!safeName(b.file)) return json(res, 400, { error: 'bad file' });
      rejectUpdate(b.file, String(b.reason || '').replace(/\s+/g, ' ').trim().slice(0, 500)); return json(res, 200, { ok: true });
    }
    json(res, 404, { error: 'not found' });
  } catch (e) { if (res.headersSent) res.destroy(); else json(res, 500, { error: e.message }); }
});
previews.on('error', e => console.log('previews are off:', e.message)).listen(PREVIEW_PORT, '127.0.0.1');   // drafts open here, never on the office address
server.listen(PORT, '127.0.0.1', () => console.log(`Draftroom office on http://127.0.0.1:${PORT}`));
