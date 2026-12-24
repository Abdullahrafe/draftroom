// Offline check for the to-do list: node server/todo.check.mjs
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.OFFICE_DAILY = path.join(mkdtempSync(path.join(os.tmpdir(), 'todo-')), 'daily.json');
const { group, tick, add, day, find, change, habit, guideLines, shape } = await import('./todo.mjs');
const g = due => group({ due }, '2026-12-21');
assert.deepEqual(['2026-11-15', '2026-12-07', '2026-12-21', '2026-12-28', '2026-12-29', null].map(g), ['old', 'now', 'now', 'week', 'later', 'later']);
assert.equal(group({ due: '2026-12-21', done: true }, '2026-12-21'), 'done');
writeFileSync(process.env.OFFICE_DAILY, JSON.stringify({ items: [{ id: 'a', text: 'x' }], date: '2000-01-01', done: ['a'] }));
const read = () => JSON.parse(readFileSync(process.env.OFFICE_DAILY, 'utf8'));
await tick('a', true); await tick('a', true); assert.deepEqual([read().date, read().done], [day(), ['a']]);
await tick('a', false); assert.deepEqual(read().done, []);
await assert.rejects(add({ title: ' ' })); await assert.rejects(add({ title: 'x', due: '2026-13-45' }));
const L = [{ title: 'Post A' }, { title: 'Post A video' }, { title: 'Old', done: true }];
assert.equal(find(L, 'post a').title, 'Post A'); assert.equal(find(L, 'video').title, 'Post A video');
for (const q of ['post', 'old', '']) assert.throws(() => find(L, q));
await assert.rejects(change('x', {})); await assert.rejects(change('x', { due: 'friday' }));
const G = shape(guideLines('Why: it helps\n- one\n- two\nDone when: it is up\nAsk Claude: help me'));
assert.deepEqual([G.why, G.steps.length, G.steps[1].text, G.done, G.ask], ['it helps', 2, 'two', 'it is up', 'help me']);
assert.throws(() => guideLines('Why: no steps')); assert.throws(() => guideLines('- a\nloose line'));
habit('Stretch'); assert.equal(read().items.length, 2); habit('', 'stretch'); assert.equal(read().items.length, 1); assert.throws(() => habit('', 'nope'));
console.log('todo ok');
