// The owner's decisions: review tray, lessons and playbook updates. Used by the office page and the Telegram bot.
import { readFileSync, existsSync, readdirSync, appendFileSync, copyFileSync, mkdirSync, statSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { reviewTask } from './notion.mjs';
import { saveText, saveJson } from './safe-file.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVENTS = path.join(ROOT, 'data', 'events.jsonl');
export const DELIV = path.join(ROOT, 'workspace', 'deliverables');
export const UPDATES = path.join(ROOT, 'workspace', 'updates');
const ROSTER = path.join(ROOT, 'core', 'agency', 'roster.json');
const AGENTS = path.join(ROOT, 'core', 'agency', 'agents');
mkdirSync(DELIV, { recursive: true }); mkdirSync(UPDATES, { recursive: true });

export const safeName = s => /^[\w.-]+$/.test(String(s || '')) && !String(s).includes('..');
export const roster = () => JSON.parse(readFileSync(ROSTER, 'utf8'));
export const rebuild = () => execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-agents.mjs')], { cwd: ROOT });
const today = () => new Date().toLocaleDateString('en-CA');

// ---- review tray ------------------------------------------------------------------------------------
// job.json is written by an agent: only agents on the roster count, by slug or by name, as a list or one word.
export function authors(agents, team = roster().agents) {
  return [agents].flat().map(x => team.find(a => [a.slug, a.name].some(n => n.toLowerCase() === String(x).toLowerCase()))?.slug).filter(Boolean);
}
export function jobs() {
  const team = roster().agents;
  return readdirSync(DELIV, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => {
    const jf = path.join(DELIV, d.name, 'job.json');
    if (!existsSync(jf)) return null;
    try {
      const j = JSON.parse(readFileSync(jf, 'utf8'));
      const files = readdirSync(path.join(DELIV, d.name)).filter(f => f !== 'job.json');
      return { folder: d.name, ...j, agents: authors(j.agents, team), files };
    } catch { return { folder: d.name, title: d.name, status: 'unreadable', agents: [], files: [] }; }   // shown, not silently dropped
  }).filter(Boolean).sort((a, b) => String(b.created || b.folder).localeCompare(String(a.created || a.folder)));
}

// A line in each of these agents' lessons files, then the agents are rebuilt to read it.
export function addLesson(slugs, lines) {
  for (const slug of slugs) {
    const lf = path.join(AGENTS, slug, 'lessons.md');
    const t = (existsSync(lf) ? readFileSync(lf, 'utf8') : '# Lessons\n').replace(/_None yet\.[^\n]*\n?/, '').trimEnd();
    saveText(lf, t + [lines].flat().map(l => `\n- ${today()} ${l}`).join('') + '\n');
  }
  try { rebuild(); } catch {}
}

export async function decide(folder, approved, reason) {
  const jf = path.join(DELIV, folder, 'job.json');
  const j = JSON.parse(readFileSync(jf, 'utf8'));
  if (j.status !== 'review') throw new Error('already decided');
  j.status = approved ? 'approved' : 'rejected'; j.decided = new Date().toISOString(); j.reason = reason || '';
  saveJson(jf, j);
  // Lessons: every rejection, and approvals that carry a reason, go to the authors' lessons files.
  if (!approved || reason) addLesson(authors(j.agents), `${approved ? 'approved' : 'rejected'} "${j.title}"${reason ? ': ' + reason : ''}`);
  let notion = 'skipped';
  if (j.notion?.id) { try { await reviewTask(j.notion.id, approved, reason && `${reason}\nScore ${j.score ?? 'n/a'} · ${path.join(DELIV, folder)}`); notion = 'updated'; } catch (e) { notion = 'failed: ' + e.message; } }
  appendFileSync(EVENTS, JSON.stringify({ ts: new Date().toISOString(), ev: 'Review', agent: 'you', label: `${approved ? 'approved' : 'rejected'} ${j.title}`, job: folder, approved, agents: authors(j.agents) }) + '\n');
  return { ok: true, notion };
}

// ---- the owner's own version of a draft -------------------------------------------------------------
// shortcut: lines are compared as sets, in order, so a moved line is not a change. Enough for a few edits.
export function changedLines(before, after) {
  const lines = t => t.split('\n').map(l => l.trim()).filter(Boolean), a = lines(before), b = lines(after);
  const gone = a.filter(l => !b.includes(l)), added = b.filter(l => !a.includes(l));
  const q = l => `"${l.length > 160 ? l.slice(0, 159) + '…' : l}"`;
  return Array.from({ length: Math.min(3, Math.max(gone.length, added.length)) }, (_, i) =>
    !gone[i] ? `added ${q(added[i])}` : !added[i] ? `removed ${q(gone[i])}` : `changed ${q(gone[i])} to ${q(added[i])}`);
}
// Saved beside the original (draft comes from preview.mjs draftOf); what changed teaches the authors.
export function editDraft(folder, draft, text) {
  const lines = changedLines(draft.text, text);
  if (!lines.length) return { changed: 0 };
  saveText(path.join(DELIV, folder, draft.yours), text);
  const job = jobs().find(j => j.folder === folder);
  addLesson(job?.agents || [], lines.map(l => `owner edited "${job?.title || folder}": ${l}`));
  return { changed: lines.length, name: draft.yours };
}

// ---- what the owner gives every agent -----------------------------------------------------------------
const BUSINESS = path.join(ROOT, 'workspace', 'my-business.md'), STYLE = path.join(ROOT, 'workspace', 'my-style');
export const business = () => existsSync(BUSINESS) ? readFileSync(BUSINESS, 'utf8') : '';
export function saveBusiness(text) { saveText(BUSINESS, String(text).slice(0, 4000)); rebuild(); }
export const styles = () => existsSync(STYLE) ? readdirSync(STYLE).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)) : [];
// A copy of the approved draft as the agents' example; the oldest makes room when there are more than 3.
export function setStyle(folder, draft) {
  const file = path.join(STYLE, folder + '.md');
  if (!draft) rmSync(file, { force: true });
  else {
    mkdirSync(STYLE, { recursive: true }); saveText(file, draft.text);
    for (const old of styles().map(n => path.join(STYLE, n + '.md')).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(3)) rmSync(old, { force: true });
  }
  rebuild();
}

// ---- what an agent has been told --------------------------------------------------------------------
const NOTE = /^- .*(?:\n[ \t]+\S.*)*/gm;                          // one "- " line and the indented lines under it
const noteFile = (slug, kind) => {
  if (!['lessons', 'taught'].includes(kind) || !roster().agents.some(a => a.slug === slug)) throw new Error('unknown agent or note list');
  const f = path.join(AGENTS, slug, kind + '.md');
  return { f, text: existsSync(f) ? readFileSync(f, 'utf8').replace(/\r/g, '') : '' };
};
export const notes = slug => Object.fromEntries(['lessons', 'taught'].map(kind => [kind, noteFile(slug, kind).text.match(NOTE) || []]));
export function removeNote(slug, kind, entry) {
  const { f, text } = noteFile(slug, kind), m = [...text.matchAll(NOTE)].find(x => x[0] === entry);
  if (!m) throw new Error('That note is not there any more. Reload the page.');
  saveText(f, (text.slice(0, m.index) + text.slice(m.index + entry.length).replace(/^\n/, '')).trimEnd() + '\n');
  rebuild();
}

// ---- weekly playbook updates -----------------------------------------------------------------------
export function updates() {
  return readdirSync(UPDATES).filter(f => f.endsWith('.json')).map(f => {
    try { return { file: f, ...JSON.parse(readFileSync(path.join(UPDATES, f), 'utf8')) }; } catch { return null; }
  }).filter(u => u && u.status === 'pending');
}
export function applyUpdate(file) {
  const uf = path.join(UPDATES, file); const u = JSON.parse(readFileSync(uf, 'utf8'));
  if (u.status !== 'pending') throw new Error('already decided');
  if (!roster().agents.some(a => a.slug === u.slug)) throw new Error('unknown agent');
  if (u.kind === 'lesson') {                                    // Teacher lesson: added to the agent's taught.md
    const tf = path.join(ROOT, 'core', 'agency', 'agents', u.slug, 'taught.md');
    const before = existsSync(tf) ? readFileSync(tf, 'utf8').trimEnd() + '\n' : '';
    saveText(tf, before + `- **${u.title}** (${u.grade}, ${today()}). ${u.summary} Study note: workspace/lessons/${u.item}/lesson.md\n`);
    u.status = 'applied'; u.applied = new Date().toISOString(); saveJson(uf, u);
    return rebuild();
  }
  const pb = path.join(ROOT, 'core', 'agency', 'agents', u.slug, 'playbook.md');
  const next = path.join(UPDATES, u.playbook || '');
  if (!safeName(u.playbook) || !existsSync(next)) throw new Error('update files missing');   // the agent names the file: never one outside this folder
  if (existsSync(pb)) {
    // each proposal is a full copy, so an older one would undo what was approved or edited after it was written
    if (statSync(pb).mtimeMs > statSync(next).mtimeMs) throw new Error('The playbook changed after this proposal was written. Reject it and run the weekly update again.');
    copyFileSync(pb, path.join(UPDATES, `${u.slug}-playbook-before-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.md`));
  }
  saveText(pb, readFileSync(next, 'utf8'));                        // not a copy: Windows would keep the proposal's older time
  u.status = 'applied'; u.applied = new Date().toISOString(); saveJson(uf, u);
  rebuild();
}

// A rejected lesson teaches the Teacher; a rejected playbook change is just closed.
export function rejectUpdate(file, reason) {
  const uf = path.join(UPDATES, file); const u = JSON.parse(readFileSync(uf, 'utf8'));
  if (u.status !== 'pending') throw new Error('already decided');
  u.status = 'rejected'; u.reason = reason; u.decided = new Date().toISOString(); saveJson(uf, u);
  if (u.kind !== 'lesson' || !reason) return;
  addLesson(['teacher'], `owner rejected the lesson "${u.title}" for ${u.slug}: ${reason}`);
}
