// Offline check for the weekly repeats: node server/repeats.check.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

process.env.OFFICE_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'repeats-check-'));
const { add, list, remove, run, dueSince } = await import('./repeats.mjs');
try {
  const monday = { day: 1, since: '2026-01-01' };                     // 2026-01-05 is a Monday
  assert.equal(dueSince(monday, new Date(2026, 0, 5, 9)), '2026-01-05');
  assert.equal(dueSince(monday, new Date(2026, 0, 7, 9)), '2026-01-05', 'a desk opened late still gets it');
  assert.equal(dueSince({ ...monday, last: '2026-01-05' }, new Date(2026, 0, 11)), '', 'once a week');
  assert.equal(dueSince({ ...monday, since: '2026-01-06' }, new Date(2026, 0, 7)), '', 'not for a day before it was added');
  assert.throws(() => add(7, 'x')); assert.throws(() => add(1, '  '));
  add(new Date().getDay(), 'Three posts');
  const sent = [], skipped = [], go = jobs => run(jobs, r => sent.push(r.brief), r => skipped.push(r.brief));
  go([]); go([]); assert.deepEqual([sent, skipped], [['Three posts'], []]);
  const [r] = list(); remove(r.id); add(new Date().getDay(), 'Again');
  go([{ repeat: list()[0].id, status: 'review' }]); assert.deepEqual(skipped, ['Again']);
  console.log('repeats ok');
} finally { fs.rmSync(process.env.OFFICE_DATA, { recursive: true, force: true }); }
