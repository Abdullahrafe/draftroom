// Level 2 health check: npm run check:level2
// Checks every roster agent has its 5 files, every KB id cited in core/agency exists, rubric weights sum to 10,
// generated agent files exist, the guard tests pass, and the office server answers.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [], notes = [];
const ids = new Set();
const KB = path.join(ROOT, 'research', 'kb', 'entries');
for (const f of (existsSync(KB) ? readdirSync(KB) : []).filter(f => f.endsWith('.jsonl')))
  for (const l of readFileSync(path.join(ROOT, 'research', 'kb', 'entries', f), 'utf8').split('\n'))
    if (l.trim()) try { ids.add(JSON.parse(l).id); } catch {}
const prefixes = new Set([...ids].map(i => i.replace(/-\d+$/, '')));

const roster = JSON.parse(readFileSync(path.join(ROOT, 'core', 'agency', 'roster.json'), 'utf8'));
let cited = 0;
for (const a of roster.agents) {
  const dir = path.join(ROOT, 'core', 'agency', 'agents', a.slug);
  const need = a.status === 'hold' ? ['job.md'] : ['job.md', 'playbook.md', 'exam.md', 'rubric.md'];
  for (const f of need) if (!existsSync(path.join(dir, f))) problems.push(`${a.slug}: missing ${f}`);
  for (const f of ['job.md', 'playbook.md', 'exam.md', 'rubric.md']) {
    const p = path.join(dir, f); if (!existsSync(p)) continue;
    const t = readFileSync(p, 'utf8');
    for (const m of t.matchAll(/\b([a-z]+(?:-[a-z]+)*)-(\d{3})\b/g)) {
      if (!prefixes.has(m[1])) continue;
      cited++;
      // the Judge's exam cites made-up ids on purpose: the Judge must catch them
      if (!ids.has(m[0]) && !(a.grader && f === 'exam.md')) problems.push(`${a.slug}/${f}: KB id ${m[0]} does not exist`);
    }
  }
  const rub = path.join(dir, 'rubric.md');
  if (existsSync(rub)) {
    // Weights are written as "(weight N)" or in a "| weight |" table column; sum the first number per criterion line.
    const w = [...readFileSync(rub, 'utf8').matchAll(/weight\D{0,4}(\d+(?:\.\d+)?)/gi)].map(m => Number(m[1]));
    const sum = w.reduce((s, x) => s + x, 0);
    if (w.length && Math.abs(sum - 10) > 0.01) notes.push(`${a.slug}: rubric weights sum to ${sum}, expected 10 (check by hand)`);
  }
  if (!existsSync(path.join(ROOT, '.claude', 'agents', a.slug + '.md'))) problems.push(`${a.slug}: .claude/agents file missing (run npm run build:agents)`);
}
// The workflows cannot read files, so each keeps its own agent lists. They must say what roster.json says.
const slugs = keep => roster.agents.filter(keep).map(a => a.slug).sort().join();
const of = dept => a => a.dept === dept && !a.grader;
const LISTS = {
  'agency-job': { STUDIO: of('studio'), DEV: of('dev'), GRADERS: a => a.grader, HOLD: a => a.status === 'hold' },
  'weekly-update': { ACTIVE: a => !a.grader && a.status !== 'hold', STUDIO: of('studio'), DEV: of('dev') },
  'teacher-study': { TARGETS: a => a.slug !== 'teacher' && a.status !== 'hold', STUDIO: a => a.dept === 'studio', DEV: a => a.dept === 'dev' },
};
for (const [flow, lists] of Object.entries(LISTS)) {
  const src = readFileSync(path.join(ROOT, '.claude', 'workflows', flow + '.js'), 'utf8');
  const code = src.match(/^const (TARGETS|ACTIVE|STUDIO|DEV|GRADERS|HOLD)\b\s*=\s*(\[[^\]]*\]|[^\r\n]+)[^\r\n]*/gm) || [];
  let got = {};
  try { got = new Function(`${code.join('\n')}\nreturn { ${Object.keys(lists).join()} };`)(); } catch (e) { problems.push(`${flow}.js: agent lists not found (${e.message})`); continue; }
  for (const [name, keep] of Object.entries(lists)) if ([...got[name]].sort().join() !== slugs(keep)) problems.push(`${flow}.js: ${name} does not match roster.json`);
}
try { execFileSync(process.execPath, [path.join(ROOT, 'tools', 'hooks', 'guard.test.mjs')], { stdio: 'pipe' }); }
catch (e) { problems.push('guard tests fail: ' + String(e.stdout || e.message).slice(0, 300)); }
for (const f of ['.claude/settings.json', '.claude/workflows/agency-job.js', '.claude/workflows/weekly-update.js', 'web/office.html', 'server/office.mjs'])
  if (!existsSync(path.join(ROOT, f))) problems.push('missing ' + f);
try { const r = await fetch('http://127.0.0.1:8780/api/health', { signal: AbortSignal.timeout(2000) }); notes.push('office server: ' + (r.ok ? 'up' : 'status ' + r.status)); }
catch { notes.push('office server: not running (npm run office)'); }

console.log(`${roster.agents.length} agents, ${cited} KB ids cited, ${ids.size} KB entries`);
for (const n of notes) console.log('note: ' + n);
for (const p of problems) console.log('PROBLEM: ' + p);
console.log(problems.length ? `${problems.length} problems` : 'level 2 ok');
process.exit(problems.length ? 1 : 0);
