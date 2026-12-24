// The Office desk answers the owner's live guide on the Clients page (http://127.0.0.1:8780/clients):
//   node tools/guide.mjs --status "Checking their website"     short live line while working
//   node tools/guide.mjs "text"                                a plain answer (or pipe it on stdin)
//   node tools/guide.mjs --verdict < verdict.json              a checked lead: the page shows score, reasons, Save and Copy
//   node tools/guide.mjs --searches < searches.json        new searches as buttons: {"text","searches":[{"site":"LinkedIn|X","what","query"}]}
// verdict: {"name","link","need","post","scores":[0-2 x5],"reasons":[5 short strings],"message","note"}
// Order of the five checks: fresh reason, money, design problem, person, fit.
import { appendFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = process.env.OFFICE_EVENTS || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'events.jsonl');
const s = (v, n) => String(v ?? '').trim().slice(0, n);

export function verdict(v) {
  const scores = (v.scores || []).map(Number), reasons = (v.reasons || []).map(r => s(r, 200));
  if (scores.length !== 5 || scores.some(n => ![0, 1, 2].includes(n))) throw new Error('scores must be five numbers, each 0, 1 or 2');
  if (reasons.length !== 5 || reasons.some(r => !r)) throw new Error('reasons must be five short strings, one per check');
  if (!s(v.name, 120)) throw new Error('name is required');
  return { name: s(v.name, 120), link: /^https?:\/\//i.test(v.link || '') ? s(v.link, 500) : '', need: s(v.need, 200), post: s(v.post, 900), scores, reasons, message: s(v.message, 1200), note: s(v.note, 600) };
}

export function searches(v) {
  const list = (v.searches || []).slice(0, 4).map(q => ({ site: q.site === 'X' ? 'X' : 'LinkedIn', what: s(q.what, 100), query: s(q.query, 300) }));
  if (!list.length || list.some(q => !q.what || !q.query)) throw new Error('searches need what and query');
  return { text: s(v.text, 600), searches: list };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [flag, ...rest] = process.argv.slice(2), opt = /^--/.test(flag || '');
  if (flag === '--check') {
    const ok = { name: 'A', link: 'javascript:x', scores: [2, 1, 2, 0, 2], reasons: ['a', 'b', 'c', 'd', 'e'] };
    assert.equal(verdict(ok).link, ''); assert.throws(() => verdict({ ...ok, scores: [3, 0, 0, 0, 0] })); assert.throws(() => verdict({ ...ok, reasons: ['a'] }));
    assert.equal(searches({ searches: [{ site: 'X', what: 'a', query: 'b' }] }).searches[0].site, 'X'); assert.throws(() => searches({ searches: [] }));
    console.log('guide ok'); process.exit(0);
  }
  try {
    let text = (opt ? rest : process.argv.slice(2)).join(' '); if (!text) text = readFileSync(0, 'utf8'); text = text.trim();
    if (!text) throw new Error('usage: node tools/guide.mjs "text" | --status "text" | --verdict < file');
    const e = { ts: new Date().toISOString(), ev: 'Guide', who: flag === '--status' ? 'status' : 'claude' };
    if (flag === '--verdict') e.verdict = verdict(JSON.parse(text)); else if (flag === '--searches') Object.assign(e, searches(JSON.parse(text))); else e.text = text.slice(0, 8000);
    appendFileSync(FILE, JSON.stringify(e) + '\n'); console.log('shown on the Clients page');
  } catch (e) { console.error('guide: ' + e.message); process.exit(1); }
}
