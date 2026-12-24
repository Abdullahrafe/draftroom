// Opens a Claude Code window for the office: the desk, or one project. It starts the `claude` you installed,
// with your own sign-in. Nothing here reads, stores or forwards a token.
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.OFFICE_DATA || path.join(ROOT, 'data');

// Only fixed words and a checked name: the npm version of claude is a .cmd file, which Windows runs through cmd.exe.
export function launchArgs(kind, slug) {
  if (kind === 'desk') return ['Run as the Office desk. Follow the Office desk section of CLAUDE.md.'];
  if (kind === 'project' && /^[a-z0-9-]{1,120}$/.test(slug || '')) return [`Read data/prompts/${slug}.md and follow it.`];
  throw new Error('use: desk | project <name>');
}

const run = (cmd, args) => new Promise((done, fail) => spawn(cmd, args, { cwd: ROOT, stdio: 'inherit' }).on('exit', done).on('error', fail));   // gives the exit code

async function open(kind, slug) {
  const args = launchArgs(kind, slug), alive = path.join(DATA, `alive-${kind === 'project' ? slug : 'desk'}`);
  const beat = () => writeFileSync(alive, new Date().toISOString());
  mkdirSync(DATA, { recursive: true }); beat();
  process.on('SIGHUP', () => { rmSync(alive, { force: true }); process.exit(); });   // the window was closed
  process.on('SIGINT', () => {});                                                    // Ctrl+C belongs to Claude Code
  const timer = setInterval(beat, 20000);
  try {
    let code;
    try { code = await run('claude', args); }
    catch (e) { if (e.code !== 'ENOENT') throw e; code = await run('cmd.exe', ['/c', 'claude', ...args]); }
    if (code) throw new Error(`Claude Code stopped with error ${code}. The lines above say why.`);   // or the window closes before you can read them
  } finally { clearInterval(timer); rmSync(alive, { force: true }); }
}

if (process.argv[2] === 'check') {
  const { default: assert } = await import('node:assert/strict');
  assert.deepEqual(launchArgs('project', '2026-01-02-a-b'), ['Read data/prompts/2026-01-02-a-b.md and follow it.']);
  for (const bad of ['a & calc', '..\\x', '']) assert.throws(() => launchArgs('project', bad));
  assert.doesNotMatch(launchArgs('desk')[0], /[&|<>^"%]/);                          // safe through cmd.exe
  console.log('session ok');
} else if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.title = 'Draftroom';
  open(...process.argv.slice(2)).catch(e => {
    console.log('\n' + e.message + '\nIs Claude Code installed? Open a new terminal and run: claude --version');
    setTimeout(() => process.exit(1), 60000);                                        // or the window vanishes with the message
  });
}
