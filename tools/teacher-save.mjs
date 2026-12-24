// After the teacher-study workflow: puts each tested lesson in the office page for the owner's OK and marks items studied.
//   node tools/teacher-save.mjs            uses the files in workspace/lessons/
//   node tools/teacher-save.mjs --check    self-check
import { readFileSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { saveJson, loadJson } from '../server/safe-file.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LESSONS = path.join(ROOT, 'workspace', 'lessons'), UPDATES = path.join(ROOT, 'workspace', 'updates');
const STATE = path.join(ROOT, 'data', 'inbox', 'studied.json');
const json = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };

// The text ends up in an agent's instructions, so it is kept to plain, bounded prose.
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/^[#>\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, n);

export function toUpdate(l, item, exam, slugs) {
  if (!l || !slugs.includes(l.target) || l.target === 'teacher') return null;
  const lesson = clean(l.lesson, 900), title = clean(l.title, 120);
  if (!title || lesson.length < 40) return null;
  const n = v => (typeof v === 'number' ? Math.round(v * 10) / 10 : null);
  const before = n(exam?.before), after = n(exam?.after);
  return { kind: 'lesson', slug: l.target, status: before != null && after != null && after < before ? 'dropped' : 'pending',
    title, summary: lesson, why: clean(l.why, 300), grade: /^(PROVEN|CASE|OPINION)$/.test(l.grade) ? l.grade : 'OPINION', evidence: clean(l.evidence, 400),
    exam_before: before, exam_after: after, exam_note: clean(exam?.note, 300), item: item.id, source: item.url || '', source_title: clean(item.title || item.author || item.type, 140) };
}

if (process.argv.includes('--check')) {
  const L = { target: 'ads', title: 'T', lesson: '# ' + 'Do this\nnow. '.repeat(8), grade: 'SURE' }, it = { id: 'yt-1', type: 'youtube', url: 'https://a.b' };
  const ok = toUpdate(L, it, { before: 7, after: 7.5 }, ['ads']);
  assert.equal(ok.status, 'pending'); assert.equal(ok.grade, 'OPINION'); assert.ok(!/[\n#]/.test(ok.summary));
  assert.equal(toUpdate(L, it, { before: 8, after: 7 }, ['ads']).status, 'dropped');
  assert.equal(toUpdate({ ...L, target: '../x' }, it, null, ['ads']), null);
  console.log('teacher-save ok');
} else {
  mkdirSync(UPDATES, { recursive: true });
  const slugs = json(path.join(ROOT, 'core', 'agency', 'roster.json')).agents.map(a => a.slug);
  const state = loadJson(STATE, {});                               // damaged: stop, or every decided lesson would come back
  const exams = readdirSync(LESSONS).filter(f => /^exam-.*\.json$/.test(f)).sort().flatMap(f => json(path.join(LESSONS, f), []));
  const out = { items: 0, pending: 0, dropped: 0, untested: 0, problems: [] };
  for (const d of readdirSync(LESSONS, { withFileTypes: true }).filter(d => d.isDirectory())) {
    if (state[d.name]?.status === 'studied') continue;
    const item = json(path.join(LESSONS, d.name, 'source.json'), null), file = path.join(LESSONS, d.name, 'lessons.json');
    if (!item || !existsSync(file)) continue;                                      // not studied yet
    const ls = json(file, null);
    if (!Array.isArray(ls)) {                                                       // uses one of the item's three tries
      renameSync(file, path.join(LESSONS, d.name, 'lessons-bad.json'));
      state[d.name] = { status: 'failed', tries: (state[d.name]?.tries || 0) + 1, error: 'lessons.json is not a valid list', url: item.url };
      out.problems.push(`${d.name}: lessons.json is not a valid list`); continue;
    }
    ls.slice(0, 4).forEach((l, i) => {
      const exam = exams.findLast(e => e.id === d.name && e.target === l.target && e.title === l.title);
      const u = toUpdate(l, item, exam, slugs);
      if (!u) { out.problems.push(`${d.name}: lesson ${i + 1} has no valid target, title or text`); return; }
      const to = path.join(UPDATES, `lesson-${d.name}-${i + 1}-${u.slug}.json`), old = json(to, null);
      if (old && old.status !== 'pending') { out.problems.push(`${d.name}: lesson ${i + 1} was already ${old.status}, left as it is`); return; }
      if (!exam) out.untested++;
      out[u.status]++;
      saveJson(to, { ...u, created: new Date().toISOString() });
    });
    state[d.name] = { status: 'studied', at: new Date().toISOString(), lessons: ls.length }; out.items++;
  }
  saveJson(STATE, state);
  console.log(JSON.stringify(out, null, 1));
}
