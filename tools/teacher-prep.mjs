// Gets everything the owner shared with the Telegram bot ready for the Teacher to study.
//   node tools/teacher-prep.mjs            prepare all new items, print the queue as JSON
//   node tools/teacher-prep.mjs --limit 1  only the oldest N
//   node tools/teacher-prep.mjs --check    self-check, no network
// YouTube: transcript + contact sheets of frames (the video is deleted). Website: screenshots. X: saved text only.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { saveJson, loadJson, parseLines } from '../server/safe-file.mjs';
import { config } from './config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS = path.join(ROOT, 'data', 'inbox', 'posts.jsonl');
const STATE = path.join(ROOT, 'data', 'inbox', 'studied.json');
const LESSONS = path.join(ROOT, 'workspace', 'lessons');
const YTDLP = existsSync(path.join(ROOT, 'tools', '.venv', 'Scripts', 'yt-dlp.exe')) ? path.join(ROOT, 'tools', '.venv', 'Scripts', 'yt-dlp.exe') : 'yt-dlp';
const PYTHON = config.python || 'python';                                         // needs faster-whisper, only for videos without captions
const CHROME = config.chrome || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const MAX_TRIES = 3;

export const youtubeId = u => (String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})/i) || [])[1] || '';
const isX = h => /(^|\.)(x|twitter)\.com$/i.test(h);
const isLocal = h => /^(localhost|\[.*\]|\d+\.\d+\.\d+\.\d+)$|\.(local|localhost|test|internal)$/i.test(h) || !h.includes('.');

// One bot entry can hold several links: one study item per link, or one for the screenshot or note itself.
export function itemsFrom(post) {
  const base = { note: String(post.note || ''), shared: post.shared_at || post.received || '' };
  const id = n => `m${post.telegram_message_id}${n ? '-' + n : ''}`;
  if (post.source === 'x') return [{ ...base, id: 'x' + (String(post.url).match(/status\/(\d+)/) || [])[1], type: 'x', url: post.url, text: post.text || '', author: post.author || '' }];
  if (post.source === 'screenshot') return [{ ...base, id: id(), type: 'screenshot', image: post.image }];
  const out = [];
  for (const raw of base.note.match(/https?:\/\/[^\s<>"']+/gi) || []) {
    const url = raw.replace(/[),.]+$/, ''); const yt = youtubeId(url);
    let host; try { host = new URL(url).hostname; } catch { continue; }
    if (yt) out.push({ ...base, id: 'yt-' + yt, type: 'youtube', url: 'https://www.youtube.com/watch?v=' + yt });
    else if (!isX(host) && !isLocal(host)) out.push({ ...base, id: id(out.length + 1), type: 'website', url });
  }
  return out.length ? out : base.note.trim() ? [{ ...base, id: id(), type: 'note', text: base.note }] : [];
}

// Screenshots the owner sent of one X post (`about`) become one item, in the place of the cut-off post.
const statusId = u => (String(u || '').match(/status\/(\d+)/) || [])[1];
export function queueFrom(posts) {
  const shots = {};
  for (const p of posts) if (p.source === 'screenshot' && statusId(p.about)) (shots[statusId(p.about)] ||= []).push(p);
  const full = (sid, x) => ({ id: 'full-' + sid, type: 'screenshot', url: shots[sid][0].about, author: x?.author || '', text: x?.text || '', shared: shots[sid][0].shared_at || '',
    note: shots[sid].map(p => p.note).filter(Boolean).join(' '), images: [...new Set(shots[sid].map(p => p.image))] });
  const done = new Set(), out = [];
  for (const p of posts) {
    const sid = statusId(p.source === 'x' ? p.url : p.source === 'screenshot' ? p.about : '');
    if (!sid || !shots[sid]) { out.push(...itemsFrom(p)); continue; }
    if (done.has(sid)) continue;
    done.add(sid); if (itemsFrom(p).length) out.push(full(sid, posts.find(q => q.source === 'x' && statusId(q.url) === sid)));
  }
  return out;
}

const stamp = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export function captionsToText(json3) {
  const lines = []; let cur = '', at = 0;
  for (const e of json3.events || []) {
    const t = (e.segs || []).map(s => s.utf8).join('').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (!cur) at = e.tStartMs || 0;
    cur += (cur ? ' ' : '') + t;
    if (cur.length > 400) { lines.push(`[${stamp(at)}] ${cur}`); cur = ''; }
  }
  if (cur) lines.push(`[${stamp(at)}] ${cur}`);
  return lines.join('\n');
}

const run = (bin, args, timeout) => execFileSync(bin, args, { encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 32e6, stdio: ['ignore', 'pipe', 'pipe'] });
const rel = p => path.relative(ROOT, p).replaceAll('\\', '/');

function prepYoutube(it, dir) {
  const ffmpeg = config.ffmpeg || 'ffmpeg';
  const yt = (...a) => run(YTDLP, ['--js-runtimes', 'node', '--no-playlist', ...(config.ffmpeg && config.ffmpeg !== 'ffmpeg' ? ['--ffmpeg-location', config.ffmpeg] : []), ...a, '--', it.url], 420000);
  const tmp = path.join(dir, 'tmp'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });   // leftovers of a stopped run
  try {
    const m = JSON.parse(yt('--skip-download', '--dump-json'));
    it.title = m.title; it.author = m.channel; it.seconds = m.duration;
    // One caption request only: YouTube answers 429 quickly. Without captions the audio is transcribed on this PC.
    try { yt('--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', 'en-orig,en', '--sub-format', 'json3', '-o', path.join(tmp, 'c.%(ext)s')); } catch {}
    const cap = readdirSync(tmp).find(f => f.endsWith('.json3'));
    yt('-f', 'b[ext=mp4][height<=720]/bv*[height<=720]+ba/b', '-o', path.join(tmp, 'v.%(ext)s'));
    const v = readdirSync(tmp).find(f => /^v\.(mp4|webm|mkv)$/.test(f));
    it.transcript_by = cap ? 'YouTube captions' : 'local Whisper (names may be misspelled)';
    const text = cap ? captionsToText(JSON.parse(readFileSync(path.join(tmp, cap), 'utf8')))
      : run(PYTHON, [path.join(ROOT, 'tools', 'transcribe.py'), path.join(tmp, v)], 3600000).replace(/\r/g, '').trim();
    writeFileSync(path.join(dir, 'transcript.txt'), `${m.title}\n${m.channel} · ${m.upload_date} · ${stamp(m.duration * 1000)} · ${m.view_count} views\n${it.url}\nTranscript by: ${it.transcript_by}\n\nDescription:\n${String(m.description || '').slice(0, 3000)}\n\nTranscript:\n${text || 'NO SPEECH FOUND: study the frames and description, and say so in the lesson.'}\n`);
    const every = Math.max(2, Math.ceil(m.duration / 36));                        // up to 36 frames, 9 per sheet
    run(ffmpeg, ['-v', 'error', '-i', path.join(tmp, v), '-vf', `fps=1/${every},scale=640:-2,tile=3x3:padding=6`, '-q:v', '4', path.join(dir, 'frames-%d.jpg')], 300000);
    it.frames_every_seconds = every;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

function prepWebsite(it, dir) {
  const profile = path.join(dir, 'tmp'); mkdirSync(profile, { recursive: true });  // empty profile: no logins or cookies
  try {
    for (const [name, size] of [['desktop-top', '1440,900'], ['desktop-full', '1440,6000'], ['mobile', '500,2400']])
      run(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, `--window-size=${size}`, '--virtual-time-budget=9000', `--screenshot=${path.join(dir, name + '.png')}`, it.url], 90000);
  } finally { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {} }
  if (!existsSync(path.join(dir, 'desktop-top.png'))) throw new Error('the website did not load, check the link');
}

function check() {
  assert.equal(youtubeId('https://youtu.be/UlfniLzuwa0?si=3m'), 'UlfniLzuwa0');
  assert.equal(youtubeId('https://www.youtube.com/watch?app=x&v=UlfniLzuwa0'), 'UlfniLzuwa0');
  assert.equal(youtubeId('https://youtube.com/shorts/FXrhyk4rq-k?si=a'), 'FXrhyk4rq-k');
  const n = note => itemsFrom({ telegram_message_id: 5, source: 'note', note });
  assert.deepEqual(n('look https://a.com/x, and https://youtu.be/UlfniLzuwa0').map(i => i.type), ['website', 'youtube']);
  assert.equal(n('an idea')[0].type, 'note');
  for (const u of ['http://localhost:8780/', 'http://192.168.0.1/', 'https://x.com/a/status/1']) assert.ok(n(u).every(i => i.type !== 'website'), u);
  const X = 'https://twitter.com/a/status/7', q = queueFrom([{ telegram_message_id: 1, source: 'x', url: X, text: 'cut' }, { telegram_message_id: 2, source: 'note', note: 'idea' },
    ...['p', 'p', 'r'].map((image, i) => ({ telegram_message_id: 3 + i, source: 'screenshot', image, about: X })), { telegram_message_id: 9, source: 'screenshot', image: 'z' }]);
  assert.deepEqual(q.map(i => i.id), ['full-7', 'm2', 'm9']); assert.deepEqual(q[0].images, ['p', 'r']); assert.equal(q[0].text, 'cut');
  assert.equal(captionsToText({ events: [{ tStartMs: 61000, segs: [{ utf8: 'hi ' }, { utf8: 'there' }] }] }), '[1:01] hi there');
  console.log('teacher-prep ok');
}

function main() {
  const li = process.argv.indexOf('--limit'); const limit = li > 0 ? Number(process.argv[li + 1]) : Infinity;
  const state = loadJson(STATE, {});
  const seen = new Set(), queue = [], failed = [];
  const posts = existsSync(POSTS) ? parseLines(readFileSync(POSTS, 'utf8'), l => console.error('posts.jsonl: skipped a damaged line:', l.slice(0, 200))) : [];
  for (const it of queueFrom(posts)) {
    if (queue.length >= limit) break;
    const s = state[it.id] || {};
    if (seen.has(it.id) || s.status === 'studied' || s.status === 'skipped' || (s.tries || 0) >= MAX_TRIES) continue;
    seen.add(it.id);
    const dir = path.join(LESSONS, it.id); mkdirSync(dir, { recursive: true });
    const meta = path.join(dir, 'source.json');
    try {
      if (existsSync(meta)) { queue.push(JSON.parse(readFileSync(meta, 'utf8'))); continue; }
      console.error(`preparing ${it.type} ${it.url || it.id}`);
      if (it.type === 'x' && !it.text) throw new Error('the post text could not be read; share a screenshot instead');
      if (it.type === 'youtube') prepYoutube(it, dir);
      if (it.type === 'website') prepWebsite(it, dir);
      it.folder = rel(dir);
      it.files = [...readdirSync(dir).filter(f => f !== 'source.json').map(f => `${it.folder}/${f}`), ...(it.images || (it.image ? [it.image] : []))];
      writeFileSync(meta, JSON.stringify(it, null, 2)); queue.push(it);
    } catch (e) {
      const error = String(e.stderr || e.message).trim().split('\n').pop().slice(0, 300);
      const limited = /429|Too Many Requests/i.test(String(e.stderr || e.message));   // not the item's fault: no try used
      state[it.id] = { status: 'failed', tries: (s.tries || 0) + (limited ? 0 : 1), error, url: it.url }; failed.push({ id: it.id, url: it.url, error });
    }
  }
  saveJson(STATE, state);
  console.log(JSON.stringify({ count: queue.length, failed, items: queue.map(i => ({ id: i.id, type: i.type, title: i.title || String(i.text || i.url || '').slice(0, 80), url: i.url || '' })) }, null, 1));
}

if (process.argv.includes('--check')) check(); else main();
