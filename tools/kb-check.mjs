// Validates knowledge-base entry files (JSONL). Usage: node tools/kb-check.mjs [files...]  (default: all research/kb/entries/*.jsonl)
import fs from 'node:fs';
import path from 'node:path';

const GRADES = ['PROVEN', 'CASE', 'OPINION'];
const AGENTS = ['Positioning', 'Offer/Lead Gen', 'Copywriter', 'Ads', 'SEO', 'GEO', 'CRO', 'Email', 'Outbound', 'Content/Social', 'Sales/Proposal', 'Analytics', 'Strategy', 'Ops', 'Developer'];
const dir = path.resolve(import.meta.dirname, '..', 'research', 'kb', 'entries');
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.jsonl')).map(f => path.join(dir, f)) : [];

let errors = 0, total = 0;
const ids = new Map();
const err = (f, n, msg) => { errors++; console.log(`${path.basename(f)}:${n}: ${msg}`); };

for (const f of files) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const n = i + 1; total++;
    let e; try { e = JSON.parse(line); } catch { return err(f, n, 'not valid JSON'); }
    for (const k of ['id', 'discipline', 'tactic', 'how', 'grade', 'evidence', 'sources', 'agent', 'verified', 'checked'])
      if (e[k] === undefined || e[k] === '') err(f, n, `missing ${k}`);
    if (e.id) { if (ids.has(e.id)) err(f, n, `duplicate id ${e.id} (also ${ids.get(e.id)})`); else ids.set(e.id, `${path.basename(f)}:${n}`); }
    if (e.grade && !GRADES.includes(e.grade)) err(f, n, `grade must be one of ${GRADES.join('/')}`);
    if (e.agent && ![].concat(e.agent).every(a => AGENTS.includes(a))) err(f, n, `agent must be from: ${AGENTS.join(', ')}`);
    if (!Array.isArray(e.sources) || !e.sources.length) err(f, n, 'sources must be a non-empty array');
    else e.sources.forEach((s, j) => {
      if (!/^https?:\/\//.test(s.url || '')) err(f, n, `sources[${j}].url missing or not http(s)`);
      if (/^https?:\/\/(www\.)?(x|twitter)\.com\//.test(s.url || '') && e.grade === 'PROVEN' && e.sources.length === 1) err(f, n, 'PROVEN needs a source beyond a single X post');
    });
    if (e.grade === 'PROVEN' && !/\d/.test(e.evidence || '')) err(f, n, 'PROVEN evidence should state numbers (sample size, lift, date)');
    if (e.verified !== true && e.verified !== false) err(f, n, 'verified must be true or false');
    if (e.checked && !/^\d{4}-\d{2}-\d{2}$/.test(e.checked)) err(f, n, 'checked must be YYYY-MM-DD');
  });
}
console.log(`${files.length} files, ${total} entries, ${errors} errors`);
process.exit(errors ? 1 : 0);
