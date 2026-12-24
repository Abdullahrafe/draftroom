// Which version each model name runs now. Agents are set by name (opus, sonnet...), which Claude Code
// points at the newest release, so the office only has to read the version off the session logs.
import { readdirSync, readFileSync, writeFileSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const FAMILIES = ['opus', 'sonnet', 'haiku', 'fable'];
const REPLY = /"message":\{"model":"claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?!\d)/g;

// seen = {opus: [5, 6], ...}; keeps the highest version of each name.
export function newest(text, seen = {}) {
  for (const [, name, major, minor = 0] of text.matchAll(REPLY)) {
    const v = [Number(major), Number(minor)], old = seen[name];
    if (!old || v[0] > old[0] || (v[0] === old[0] && v[1] > old[1])) seen[name] = v;
  }
  return seen;
}
export const label = (name, v) => name[0].toUpperCase() + name.slice(1) + (v ? ' ' + (v[1] ? v.join('.') : v[0]) : '');

function tail(file, max = 200000) {
  const size = statSync(file).size, len = Math.min(size, max), buf = Buffer.alloc(len);
  const fd = openSync(file, 'r'); readSync(fd, buf, 0, len, size - len); closeSync(fd);
  return buf.toString('utf8');
}

// shortcut: reads only the ends of the 40 newest logs; the highest version found is remembered in `store`.
let cache = { at: 0 };
export function labels(store, dirs = [path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects')]) {
  if (Date.now() - cache.at < 600000) return cache.labels;
  let seen = {};
  try { seen = JSON.parse(readFileSync(store, 'utf8')); } catch {}
  const logs = [];
  for (const dir of dirs) {
    let names = [];
    try { names = readdirSync(dir, { recursive: true }); } catch {}
    for (const n of names) if (n.endsWith('.jsonl')) try { const f = path.join(dir, n); logs.push([statSync(f).mtimeMs, f]); } catch {}
  }
  for (const [, f] of logs.sort((a, b) => b[0] - a[0]).slice(0, 40)) try { newest(tail(f), seen); } catch {}
  try { writeFileSync(store, JSON.stringify(seen)); } catch {}
  cache = { at: Date.now(), labels: Object.fromEntries(FAMILIES.map(n => [n, label(n, seen[n])])) };
  return cache.labels;
}
