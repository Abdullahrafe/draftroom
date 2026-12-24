// The Office desk session answers the owner in the office page:
//   node tools/reply.mjs "text"            (or pipe the text on stdin: ... | node tools/reply.mjs)
//   node tools/reply.mjs --status "working on the landing page"   (short status line under the chat)
//   add --project <slug> when answering from a project session
//   add --file <path> to send a clip or picture (mp4, png, jpg in workspace/deliverables, under 50 MB) to their phone too
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendable } from '../server/phone.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let args = process.argv.slice(2), project = '';
const pi = args.indexOf('--project'); if (pi >= 0) { project = args[pi + 1] || ''; args.splice(pi, 2); }
let file; const fi = args.indexOf('--file');
if (fi >= 0) try { file = path.relative(ROOT, sendable(path.resolve(args[fi + 1] || ''))).replaceAll('\\', '/'); args.splice(fi, 2); } catch (e) { console.error('--file:', e.message); process.exit(1); }
const status = args[0] === '--status';
let text = (status ? args.slice(1) : args).join(' ');
if (!text) try { text = readFileSync(0, 'utf8'); } catch {}
text = text.trim();
if (!text) { console.error('usage: node tools/reply.mjs "text" | --status "text"'); process.exit(1); }
appendFileSync(path.join(ROOT, 'data', 'events.jsonl'),
  JSON.stringify({ ts: new Date().toISOString(), ev: status ? 'DeskStatus' : 'Reply', agent: 'head', project, text: text.slice(0, 20000), ...(file && { file }) }) + '\n');
console.log(status ? 'status shown' : 'reply shown in the office');
