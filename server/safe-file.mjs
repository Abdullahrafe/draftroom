// Saves small state files so a freeze or power cut leaves the old version or the new one, never an empty file.
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';

export function saveText(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, text, { flush: true });                       // on the disk before the old version is replaced
  for (let i = 0; ; i++) {
    try { return renameSync(tmp, file); }
    catch (e) {                                                    // Windows refuses while another program has the file open
      if (i === 20) { rmSync(tmp, { force: true }); throw e; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}
export const saveJson = (file, value) => saveText(file, JSON.stringify(value, null, 2));

// The id of the program that keeps writing {pid, at} to this file, or 0: stale after a minute, or the program is gone.
export function beating(file) {
  try { const b = JSON.parse(readFileSync(file, 'utf8')); if (Date.now() - Date.parse(b.at) > 60000) return 0; process.kill(b.pid, 0); return b.pid; } catch { return 0; }
}

// A file with one JSON value per line. A freeze can leave zero bytes or half a line: bad(line) hears of it, the rest still counts.
export const parseLines = (text, bad) => text.replaceAll('\0', '').split('\n').filter(l => l.trim()).flatMap(l => { try { return [JSON.parse(l)]; } catch { bad(l); return []; } });

// No file: the fallback. A damaged file is never replaced silently: it stops with a clear error, or, when setAside is
// given, is renamed and setAside(its new name) can tell the owner before a fresh start.
export function loadJson(file, fallback, setAside) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  try { return JSON.parse(text); }
  catch {
    if (!setAside) throw new Error(`${file} is damaged. Repair or rename it first; nothing was changed.`);
    const kept = `${file}.damaged-${Date.now()}`;
    renameSync(file, kept); setAside(kept);
    return fallback;
  }
}
