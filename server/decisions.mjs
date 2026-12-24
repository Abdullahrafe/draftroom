// The owner's decisions: review tray, lessons and playbook updates. Used by the office page and the Telegram bot.
import { readFileSync, existsSync, readdirSync, appendFileSync, copyFileSync, mkdirSync, statSync } from 'node:fs';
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
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => String(b.created || b.folder).localeCompare(String(a.created || a.folder)));
}

export async function decide(folder, approved, reason) {
  const jf = path.join(DELIV, folder, 'job.json');
  const j = JSON.parse(readFileSync(jf, 'utf8'));
  if (j.status !== 'review') throw new Error('already decided');
  j.status = approved ? 'approved' : 'rejected'; j.decided = new Date().toISOString(); j.reason = reason || '';
  saveJson(jf, j);
  // Lessons: every rejection, and approvals that carry a reason, go to the authors' lessons files.
  if (!approved || reason) {
    for (const slug of authors(j.agents)) {
      const lf = path.join(ROOT, 'core', 'agency', 'agents', slug, 'lessons.md');
      let t = (existsSync(lf) ? readFileSync(lf, 'utf8') : '# Lessons\n').replace(/_None yet\.[^\n]*\n?/, '');
      t = t.trimEnd() + `\n- ${today()} ${approved ? 'approved' : 'rejected'} "${j.title}"${reason ? ': ' + reason : ''}\n`;
      saveText(lf, t);
    }
    try { rebuild(); } catch {}
  }
  let notion = 'skipped';
  if (j.notion?.id) { try { await reviewTask(j.notion.id, approved, reason && `${reason}\nScore ${j.score ?? 'n/a'} · ${path.join(DELIV, folder)}`); notion = 'updated'; } catch (e) { notion = 'failed: ' + e.message; } }
  appendFileSync(EVENTS, JSON.stringify({ ts: new Date().toISOString(), ev: 'Review', agent: 'you', label: `${approved ? 'approved' : 'rejected'} ${j.title}`, job: folder }) + '\n');
  return { ok: true, notion };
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
  const lf = path.join(ROOT, 'core', 'agency', 'agents', 'teacher', 'lessons.md');
  const t = (existsSync(lf) ? readFileSync(lf, 'utf8') : '# Lessons\n').replace(/_None yet\.[^\n]*\n?/, '').trimEnd();
  saveText(lf, t + `\n- ${today()} owner rejected the lesson "${u.title}" for ${u.slug}: ${reason}\n`);
  rebuild();
}
