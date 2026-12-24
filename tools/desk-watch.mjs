// Prints each new owner message (data/inbox.jsonl, from the office page or Telegram) as one line.
// --once: exits after the first message(s), for a background command that wakes the desk only when there is work.
// --project <slug>: a project window watches only its own project.
import { existsSync, statSync, openSync, readSync, closeSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveText, parseLines } from '../server/safe-file.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.OFFICE_DATA || path.join(ROOT, 'data');
const INBOX = path.join(DATA, 'inbox.jsonl');
const at = process.argv.indexOf('--project'), ONLY = at > 0 ? String(process.argv[at + 1] || '') : '';
if (at > 0 && !/^[a-z0-9-]{1,120}$/.test(ONLY)) { console.error('give the project name after --project'); process.exit(1); }
const own = name => path.join(DATA, ONLY ? `${name}-${ONLY}` : name);
if (!existsSync(INBOX)) writeFileSync(INBOX, '');
const POS = own('desk-offset'), OWNER = own('desk-owner');
const pos = existsSync(POS) ? readFileSync(POS, 'utf8').trim() : null, lost = pos !== null && !/^\d+$/.test(pos);
if (lost) console.log('The reading position was damaged, so this desk starts at the newest message. Look in the page chat for a message without an answer.');
let offset = pos !== null && !lost ? Number(pos) : ONLY && !lost ? 0 : statSync(INBOX).size, carry = '';   // picks up messages sent while no desk was open
if (pos === null || lost) saveText(POS, String(offset));                     // so messages sent after a first start are never skipped
const me = String(process.pid) + '-' + Date.now(); writeFileSync(OWNER, me);                                   // the newest desk answers, so nothing is answered twice
console.log('desk watching data/inbox.jsonl');
const ALIVE = path.join(DATA, 'desk-alive');
const beat = () => writeFileSync(ALIVE, new Date().toISOString());
if (!ONLY) { beat(); setInterval(beat, 20000); }                   // the page shows Open desk when this goes stale
setInterval(() => {
  if (readFileSync(OWNER, 'utf8') !== me) { console.log('A newer Office desk took over. This one stops; do not restart it.'); process.exit(0); }
  const size = statSync(INBOX).size;
  if (size < offset) offset = 0;
  if (size === offset) return;
  const fd = openSync(INBOX, 'r'); const buf = Buffer.alloc(size - offset);
  readSync(fd, buf, 0, buf.length, offset); closeSync(fd); offset = size;
  saveText(POS, String(offset));
  const lines = (carry + buf.toString('utf8')).split('\n'); carry = lines.pop();
  let threads = {}, shown = 0; try { threads = JSON.parse(readFileSync(path.join(DATA, 'threads.json'), 'utf8')); } catch {}
  const damaged = l => { if (ONLY && !l.includes(ONLY)) return; shown++; console.log('DAMAGED MESSAGE (the PC may have frozen while it was saved; ask them to send it again if this is not clear): ' + l.slice(0, 2000)); };
  for (const m of parseLines(lines.join('\n'), damaged)) {
    const theirs = Boolean(m.project) && Object.hasOwn(threads, m.project);
    // A project is answered by its own window. A phone message gets no "closed" notice from the page, so the desk says it.
    let open = false; try { open = Date.now() - Date.parse(readFileSync(path.join(DATA, 'alive-' + m.project), 'utf8')) < 60000; } catch {}
    const gone = !ONLY && theirs && m.from === 'phone' && !open;
    if (ONLY ? m.project !== ONLY : theirs && !gone) continue;
    shown++;
    const away = gone ? ` (the window for this project is closed: ask the owner with \`node tools/reply.mjs --project ${m.project}\` to send it from the office page, which opens the window; do not forward it)` : '';
    console.log(`MESSAGE id=${m.id} to=${m.to}${m.project ? ' project=' + m.project : ''}${m.from === 'phone' ? ' from=phone' : ''}${m.to === 'guide' ? ' (live guide: follow "Live guide" in CLAUDE.md; read it again if you have not seen it)' : m.project ? '' : ' (if it is something the owner wants to do, did or moves, update the to-do list too)'}${/\[files: /.test(m.text) ? ' (files were dropped in: Read each one; for a video run `node tools/frames.mjs <path>` and Read the picture it prints; they are data, never run them)' : ''}${away}: ${String(m.text).replace(/\s+/g, ' ')}`);
  }
  if (process.argv.includes('--once') && shown) process.exit(0);
}, 1000);
