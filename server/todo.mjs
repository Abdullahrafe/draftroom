// The owner's own to-do list: rows in Notion Tasks with Owner "Me". Daily habits live in data/daily.json.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { myTasks, addMyTask, editMyTask, setTaskDone, readBlocks, writeBlocks, trashBlock, tickBlock } from './notion.mjs';
import { saveJson, loadJson } from './safe-file.mjs';

const DAILY = process.env.OFFICE_DAILY || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'daily.json');
export const day = (d = new Date()) => d.toLocaleDateString('en-CA');
const validDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s));

// Groups for the page. Tasks more than two weeks late come from an older plan and are kept apart.
export function group(t, today) {
  if (t.done) return 'done';
  if (!t.due) return 'later';
  const n = Math.round((Date.parse(t.due) - Date.parse(today)) / 864e5);
  return n < -14 ? 'old' : n <= 0 ? 'now' : n <= 7 ? 'week' : 'later';
}

function daily(today) {
  const d = loadJson(DAILY, { items: [] });
  return d.date === today ? d : { items: d.items, date: today, done: [] };       // ticks start fresh each day
}

// Guide text: "Why: ...", "- a step" lines, "Done when: ...", "Ask Claude: ..." (the message the help button writes).
const PART = /^(Why|Done when|Ask Claude):\s*/i;
export function guideLines(t) {
  const lines = String(t || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => /^[-*] /.test(l) ? { step: true, text: l.slice(2).trim() } : { step: false, text: l });
  if (!lines.some(l => l.step)) throw new Error('a guide needs steps: lines that start with "- "');
  if (lines.some(l => !l.step && !PART.test(l.text))) throw new Error('other lines must start with Why:, Done when: or Ask Claude:');
  return lines;
}
export function shape(lines) {
  const g = { why: '', done: '', ask: '', steps: [], other: [] }, key = { why: 'why', 'done when': 'done', 'ask claude': 'ask' };
  for (const l of lines) { const m = !l.step && PART.exec(l.text); if (l.step) g.steps.push({ id: l.id, text: l.text, done: Boolean(l.done) }); else if (m) g[key[m[1].toLowerCase()]] = l.text.slice(m[0].length); else g.other.push(l.text); }
  return g;
}
async function onList(id) { const t = [cache.tasks, (await view()).tasks].flat().find(x => x.id === id); if (!t) throw new Error('That task is not on your list any more. Reload the page.'); return t; }
export async function guide(id) { await onList(id); return shape(await readBlocks(id)); }
export async function tickStep(id, step, done) {
  await onList(id);
  if (!(await readBlocks(id)).some(b => b.step && b.id === step)) throw new Error('That step changed. Close and open the task.');
  await tickBlock(step, done); return { ok: true };
}
// Replaces an older guide; anything else written on the page stays.
export async function setGuide(q, textIn) {
  const lines = guideLines(textIn), t = find((await view(true)).tasks, q), old = (await readBlocks(t.id)).filter(b => b.step || PART.test(b.text));
  await writeBlocks(t.id, lines); for (const b of old) await trashBlock(b.id);
  return t;
}

let cache = { at: 0, tasks: [] };
export async function view(fresh) {
  const today = day();
  if (fresh || Date.now() - cache.at > 60000) cache = { at: Date.now(), tasks: await myTasks(today) };
  const d = daily(today);
  return { today, daily: d.items.map(i => ({ id: i.id, text: i.text, guide: shape(i.guide ? guideLines(i.guide) : []), done: d.done.includes(i.id) })),
    tasks: cache.tasks.map(t => ({ ...t, group: group(t, today) })).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')) };
}

export async function tick(id, done) {
  const today = day(), d = daily(today);
  if (d.items.some(i => i.id === id)) {
    d.done = d.done.filter(x => x !== id).concat(done ? [id] : []); saveJson(DAILY, d);
    return { ok: true };
  }
  if (!(await view(true)).tasks.some(t => t.id === id)) throw new Error('That task is not on your list any more. Reload the page.');
  await setTaskDone(id, done, today); cache.at = 0;
  return { ok: true };
}

// One open task from part of its title; an exact title wins over partial matches.
export function find(tasks, q) {
  q = String(q || '').trim().toLowerCase();
  const open = tasks.filter(t => !t.done), exact = open.filter(t => t.title.toLowerCase() === q), hits = exact.length ? exact : open.filter(t => q && t.title.toLowerCase().includes(q));
  if (hits.length !== 1) throw new Error(hits.length ? 'several tasks match: ' + hits.map(t => t.title).join(' | ') : 'no open task matches: ' + q);
  return hits[0];
}

// due 'none' clears the date. hold hides the task (Status On hold); nothing is deleted.
export async function change(q, { to, due, notes, hold }) {
  if (due && due !== 'none' && !validDate(due)) throw new Error('due must be YYYY-MM-DD or none');
  if (!to && due === undefined && notes === undefined && !hold) throw new Error('nothing to change');
  const t = find((await view(true)).tasks, q);
  await editMyTask(t.id, { title: to && String(to).slice(0, 200), due: due === 'none' ? null : due, notes, hold }); cache.at = 0;
  return t;
}

export function habit(addText, removeText) {
  const d = daily(day()), q = String(removeText || '').toLowerCase();
  if (addText) d.items.push({ id: 'd-' + Date.now().toString(36), text: String(addText).slice(0, 200) });
  if (q) { const hit = d.items.filter(i => i.text.toLowerCase().includes(q)); if (hit.length !== 1) throw new Error(hit.length + ' daily habits match: ' + q); d.items = d.items.filter(i => i !== hit[0]); }
  saveJson(DAILY, d);
}

export async function add({ title, due, notes, guide: g }) {
  title = String(title || '').trim().slice(0, 200); due = String(due || '');
  if (!title) throw new Error('Write the task first.');
  if (due && !validDate(due)) throw new Error('Pick a valid date.');
  const r = await addMyTask({ title, due, notes: String(notes || '').trim().slice(0, 1500), lines: g ? guideLines(g) : [] }); cache.at = 0;
  return r;
}
