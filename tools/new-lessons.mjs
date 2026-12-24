// Which agents have review lessons that no playbook proposal has used yet? Prints JSON for the Sunday update:
//   {"agents":[{"slug":"teacher","since":"2026-12-20"}]}        node tools/new-lessons.mjs [--check]
// Used = in a proposal they approved, or rejected with a reason. A proposal still waiting holds its lessons until a newer one
// arrives. "since" is a day, so the lessons of that day can come once more, but none is lost.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), AGENTS = path.join(ROOT, 'core', 'agency', 'agents');
export function due(slug, lessons, proposals) {               // proposals: [{ file, status, reason }]
  const last = ok => proposals.filter(ok).map(p => p.file.startsWith(slug + '-') && /^\d{4}-\d\d-\d\d(?=\.json$)/.exec(p.file.slice(slug.length + 1))?.[0]).filter(Boolean).sort().at(-1) || '';
  const since = last(p => p.status === 'applied' || (p.status === 'rejected' && p.reason)) || '2026-01-01', waiting = last(p => p.status === 'pending');
  return [...lessons.matchAll(/^- (\d{4}-\d\d-\d\d)(?! \(test lesson)/gm)].some(m => m[1] >= since && m[1] > waiting) ? { slug, since } : null;
}
if (process.argv[2] === '--check') {
  const p = (file, status = 'applied', reason = '') => ({ file, status, reason }), files = [p('ads-2026-12-13.json'), p('ads-2026-12-20.json'), p('lesson-x-1-ads.json')];
  assert.equal(due('ads', '- 2026-12-19 rejected "A"\n', files), null, 'already used');
  assert.deepEqual(due('ads', '- 2026-12-19 a\n- 2026-12-22 rejected "B"\n', files), { slug: 'ads', since: '2026-12-20' });
  assert.deepEqual(due('seo', '- 2026-12-01 a\n', files), { slug: 'seo', since: '2026-01-01' }, 'never had a proposal');
  const L = '- 2026-12-22 a\n', B = L + '- 2026-12-30 b\n';
  assert.equal(due('ads', L, [...files, p('ads-2026-12-27.json', 'pending')]), null, 'waiting for their answer');
  assert.equal(due('ads', B, [...files, p('ads-2026-12-27.json', 'pending')]).since, '2026-12-20', 'the newer proposal holds both lessons');
  assert.ok(due('ads', L, [...files, p('ads-2026-12-27.json', 'rejected')]), 'failed its exam or replaced: not lost');
  assert.equal(due('ads', L, [...files, p('ads-2026-12-27.json', 'rejected', 'I do not want this')]), null, 'their no counts');
  assert.equal(due('seo', '# Lessons\n- 2026-12-19 (test lesson from a demo)\n', []), null);
  console.log('new-lessons ok');
} else {
  const UPD = path.join(ROOT, 'workspace', 'updates'), files = readdirSync(UPD).filter(f => f.endsWith('.json')).map(file => { try { return { ...JSON.parse(readFileSync(path.join(UPD, file), 'utf8')), file }; } catch { return { file }; } }), of = s => path.join(AGENTS, s, 'lessons.md');
  console.log(JSON.stringify({ agents: readdirSync(AGENTS).filter(s => existsSync(of(s))).map(s => due(s, readFileSync(of(s), 'utf8'), files)).filter(Boolean) }));
}
