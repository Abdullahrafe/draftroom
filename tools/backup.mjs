// npm run backup: your work, lessons and settings in one zip in this folder. Never .env (your keys).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');   // Windows' own tar writes zips; Git's does not
const KEEP = ['data', 'workspace', 'core/agency', 'research/kb', 'office.config.json'];

export function backup(root, name = `draftroom-backup-${new Date().toLocaleDateString('en-CA')}.zip`) {
  execFileSync(TAR, ['-a', '-c', '-f', name, '--exclude', '.env*', '--exclude', '*.log', ...KEEP.filter(k => existsSync(path.join(root, k)))], { cwd: root });
  return path.join(root, name);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--check')) {
    const t = mkdtempSync(path.join(os.tmpdir(), 'backup-check-'));
    try {
      for (const f of ['data/a.json', 'data/bot.log', 'data/.env', 'workspace/draft.md', '.env', 'office.config.json']) { mkdirSync(path.dirname(path.join(t, f)), { recursive: true }); writeFileSync(path.join(t, f), 'x'); }
      const inside = execFileSync(TAR, ['-t', '-f', backup(t, 'b.zip')], { encoding: 'utf8' }).split(/\r?\n/).filter(l => l && !l.endsWith('/')).sort();
      assert.deepEqual(inside, ['data/a.json', 'office.config.json', 'workspace/draft.md']);
      console.log('backup ok');
    } finally { rmSync(t, { recursive: true, force: true }); }
  } else {
    console.log('Saved ' + backup(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')));
    console.log('It holds your drafts and messages: keep it private. Your .env keys are not in it.');
  }
}
