// "Every week": a brief the office puts in the chat on its weekday, so the desk starts the job.
// data/repeats.json holds [{ id, day: 0 (Sunday) to 6, brief, since, last }].
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveJson, loadJson } from './safe-file.mjs';

const FILE = path.join(process.env.OFFICE_DATA || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), 'repeats.json');
const date = d => d.toLocaleDateString('en-CA');

export const list = () => loadJson(FILE, []);
export function add(day, brief) {
  const weekday = Number(day), text = String(brief || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !text) throw new Error('Choose a day and write what to make.');
  saveJson(FILE, [...list(), { id: Date.now().toString(36), day: weekday, brief: text, since: date(new Date()) }]);
}
export const remove = id => saveJson(FILE, list().filter(r => r.id !== id));

// The latest day this one fell due, if that was not handled yet, else ''. So a desk that was closed gets it when it opens.
export function dueSince(r, now = new Date()) {
  const d = new Date(now); d.setDate(d.getDate() - (d.getDay() - r.day + 7) % 7);
  return date(d) >= r.since && date(d) > (r.last || '') ? date(d) : '';
}
// send(r) starts it; skip(r) instead, when the drafts of the last one are not reviewed yet.
export function run(jobs, send, skip, now = new Date()) {
  const all = list(); let changed = false;
  for (const r of all) {
    const on = dueSince(r, now); if (!on) continue;
    (jobs.some(j => j.repeat === r.id && (j.status === 'working' || j.status === 'review')) ? skip : send)(r);
    r.last = on; changed = true;
  }
  if (changed) saveJson(FILE, all);
}
