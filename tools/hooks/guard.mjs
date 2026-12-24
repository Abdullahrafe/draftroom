// PreToolUse guard for My Draftroom agents. Reads the hook JSON on stdin and denies unsafe calls.
// Applies to our roster agents only (agent_type in core/agency/roster.json); the Agency Head (main
// session) runs under the app's own permission mode, with only the secrets and blocked-folder rules below.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = process.env.GUARD_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');   // env: tests only
let BY = null;                                               // null: the roster cannot be read, so no agent may run
try { BY = Object.fromEntries(JSON.parse(readFileSync(process.env.GUARD_ROSTER || path.join(ROOT, 'core/agency/roster.json'), 'utf8')).agents.map(a => [a.slug, a])); } catch {}
const norm = p => String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();

const ROOTN = norm(ROOT);
const WORKSPACE = ROOTN + '/workspace/';
// Folders from office.config.json. blockedFolders: nobody reads or writes them. protectedFolders: agents never write there.
// A settings file that exists but cannot be read stops the agents, so a typo never silently drops a block.
let CONFIG = {};
try { CONFIG = JSON.parse(readFileSync(process.env.GUARD_CONFIG || path.join(ROOT, 'office.config.json'), 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') BY = null; }
// A misspelled name would drop its block without a word, so an unknown one stops the agents too.
const KNOWN = ['studio', 'about', 'blockedFolders', 'protectedFolders', 'figmaConnectorIds', 'country', 'ffmpeg', 'python', 'chrome'];
if (Object.keys(CONFIG).some(k => !KNOWN.includes(k))) BY = null;
const folders = list => [list || []].flat().map(x => norm(x).replace(/\/$/, '')).filter(Boolean);   // one folder may come without [ ]
const BLOCKED = folders(CONFIG.blockedFolders), PROTECTED = folders(CONFIG.protectedFolders);
const literal = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SPACED = new RegExp(String.raw`^((\/?[a-z]:?|\.{1,2})[\/\\].*)?(` + [ROOT, ...BLOCKED, ...PROTECTED].map(x => literal(path.basename(x))).join('|') + ')', 'i');
const FIGMA = new RegExp(`^mcp__(plugin_figma_figma${(CONFIG.figmaConnectorIds || []).filter(id => /^[\w-]+$/.test(id)).map(id => '|' + id).join('')})__`);
const FIGMA_BLOCK = /(publish|delete|deploy|share|send_feedback|set_comment|upload|create_branch)/i;

// Developers look at designs but never change them, and never put anything live: going live is the owner's step.
const FIGMA_READ = /__(get_design_context|get_screenshot|get_metadata|get_variable_defs)$/;
const SHELL = String.raw`\b(?:\w*sh|powershell|cmd)(?:\.exe)?["']?(?:\s+[-\/][-\w:]+(?:\s+\w+)?)*?\s+(?:-\w*c(?:ommand)?|\/{1,2}c)\b`;            // bash -c, cmd /c
const CMD = String.raw`(?:(?:^|[;&|({\n])(?:\s*(?:then|do|else|time|env|xargs)\b)*|\b(?:npx|bunx|dlx|exec|call|start)\b|` + SHELL + String.raw`|\s\/{1,2}c\b)(?:\s+-\S+)*\s*(?:\w+=(?:"[^"]*"|'[^']*'|[^\s"']*)\s+)*["']?(?:[^\s;&|(]*[\/\\])?`;   // where a command starts, also after npx
const LIVE = [
  new RegExp(CMD + String.raw`(vercel|netlify|wrangler|cf|surge|firebase|heroku|flyctl|railway|gh-pages|gh|framer)(@\S+?)?(\.cmd|\.exe)?(["'\s]|$)`, 'i'),
  new RegExp(CMD + String.raw`(@shopify\/cli|shopify)(@\S+)?(\.cmd)?\s+(?!theme\s+(check|init|package|language-server)\b|version\b|help\b)`, 'i'),
  new RegExp(CMD + String.raw`(@webflow\/webflow-cli|webflow)(@\S+)?(\.cmd)?\s+(?!(devlink\s+import\s[^;&|]*--dry-run|--version|--help)(\s|$))`, 'i'),
  /\b(npm|pnpm|yarn)\s+(login|adduser|token|publish|unpublish|deprecate|owner|access)\b/i,
  /\b(npm|pnpm|yarn)\s+((?:"[^"]*"|'[^']*'|[^;&|\n"'])*\s)?(-g|--global|--location[= ]global|global\s+add)\b/i,
  /\bgit\s+(.*\s)?(push|remote\s+(add|set-url)|config\s+--global)\b/i,
];
const VENDOR_REPO = /^https:\/\/github\.com\/(shopify|wordpress|withastro|vercel|vercel-labs|webflow|framer|greensock)\//i;
const DELETE = /\b(rm|del|erase|rmdir|rd|mv|move|remove-item|move-item|ri)\b/i;
const HOME_DIRS = /^(data|core|server|tools|web|studio|research|reference|docs|node_modules)(\/|$)|^workspace(?!\/deliverables\/[\w-])(\/|$)/;
const HOME_FILES = /^(playbook|brief|claude|readme|office\.config|package(-lock)?)\.(md|json)$/;
const drive = p => norm(p).replace(/^\/([a-z])(?=\/|$)/, '$1:');     // Git Bash writes /e/x for E:\x
const words = c => [...c.matchAll(/"([^"]*)"|'([^']*)'|[^\s"'=]+/g)].map(m => m[1] ?? m[2] ?? m[0]);
// The command as the shell reads it: escaped quotes and continued lines are gone, and a variable that is set once shows its value.
function asRead(c, powershell) {
  const e = powershell ? '`' : '\\\\', all = r => new RegExp(e + r, 'g');
  c = c.replace(/\n\s*\n/g, '\n').replace(new RegExp(`'[^']*'|"(?:${e}[^]|[^"${e}])*"|${e}(?:\\r?\\n|[^])`, 'g'), w =>
    w[0] === "'" ? w : w[0] === '"' ? w.replace(all('\\r?\\n'), '').replace(all('["\']'), "'") : /\n$/.test(w) ? (powershell ? ' ' : '') : /["']$/.test(w) ? '' : w);
  const times = {}, value = {};
  for (const m of c.matchAll(/\b(\w+)\+?=/g)) times[m[1]] = (times[m[1]] || 0) + 1;
  for (const m of c.matchAll(/(?:^|[;&|\n(])\s*(?:export\s+)?(\w+)=("[^"\n]*"|'[^'\n]*'|[^\s;&|]*)/g)) if (times[m[1]] === 1) value[m[1]] = m[2].replace(/["']/g, '');
  return c.replace(/\$(?:(\w+)|\{(\w+)\})/g, (m, x, y) => /^[\w .:\/\\-]+$/.test(value[x || y] || '') ? value[x || y] : m);
}
// One path has several spellings (My\ Draftroom, "F:/My Draftroom"/core). The checks see it as one quoted word.
const bare = c => c.replace(/[\\`] /g, ' ').replace(/["']/g, '');
const oneSpelling = c => c.replace(/(?:"[^"\n]*"|'[^'\n]*'|[\\`] |[^\s"'`;&|<>(),])+/g, w => {
  const [, name = '', rest] = /^([\w-]*=)?(.*)$/s.exec(bare(w));
  return SPACED.test(rest) ? `${name}"${rest}"` : w;
});
// The command cut into its steps, each with the folder it runs in ('' = no cd yet, so the office folder).
// What bash -c "..." or "$(...)" runs counts as steps too, and a ( ) group gives the folder back at its end.
// text: a line of a file being written (cat > a.md <<E), unless the command starts another shell that may run it.
const INNER = new RegExp(SHELL + String.raw`\s+(?:"([^"]*)"|'([^']*)')`, 'gi');
const START = String.raw`(?:^|\$\()[\s({]*(?:(?:then|do|else)\s+[\s({]*)?`, CD = new RegExp(String.raw`(?:${START}|[({]\s*)(?:(popd)\b|(?:cd|pushd|set-location|push-location)\s+(?:\/d\s+|--\s+|-(?:literal)?path\s+)?("[^"]*"|'[^']*'|[^\s)]+))`, 'i');
function steps(command) {
  let dir = '', back = '', end = ''; const outer = [], files = !/\b(\w*sh|eval|xargs)\b/i.test(command);
  const flat = command.replace(INNER, (_, a, b) => `(${a ?? b})`).replace(/"\$\(([^"]*)\)"/g, '$($1)').replace(/"[^"\n]*"|'[^'\n]*'/g, q => q.replace(/>/g, '\u0001'));   // \u0001: a > in quotes
  return (flat.match(/(?:"[^"\n]*"|'[^'\n]*'|[<>]&|&>|[^;&|\n"']|["'])+/g) || []).map(step => {
    const text = Boolean(end);
    if (end) { if (step.trim() === end) end = ''; } else if (files) end = /(?<!<)<<-?\s*["']?(\w+)/.exec(step)?.[1] || '';
    const code = step.replace(/"[^"]*"|'[^']*'/g, '').replace(/\((?![\s({]*(?:cd|pushd|set-location)\b)[^()]*\)/gi, ''), count = c => code.split(c).length - 1;
    for (let i = count('('); i > 0; i--) outer.push(dir);
    const cd = CD.exec(step), to = cd?.[2]?.replace(/["']/g, '');
    if (cd) [dir, back] = [cd[1] || to === '-' ? back : norm(path.resolve(dir || ROOT, drive(to))), dir];
    const here = dir;
    for (let i = count(')'); i > 0 && outer.length; i--) dir = outer.pop();
    return { step, dir: here, text };
  });
}
// Copying or writing over the office's own files, the guard included. Reading and copying from them is fine.
// shortcut: knows the usual commands, not a script that writes; a real sandbox would be the upgrade
const COPY = new RegExp(CMD + String.raw`(?:cp|copy|xcopy|copy-item|cpi|rsync|ln|tee|truncate|set-content|add-content|out-file)(?:\.exe)?\s+([^;&|\n]+)`, 'gi');
const RM = new RegExp(START + String.raw`(?:rm|del|erase|rmdir|rd|mv|move|remove-item|move-item|ri)\s+([^]*)`, 'i');
function overwrites({ step, dir, text }, roots) {
  const own = w => {
    const p = path.posix.normalize(drive(w)).replace(/^\.\/(?=.)/, '');
    if (!dir && !/^[a-z]:|^\.\./.test(p)) return HOME_DIRS.test(p) || (!text && (HOME_FILES.test(p) || /^\.\/?$|^[^\/]*\*/.test(p)));   // no cd: "." and "*" are the office folder
    const full = norm(path.resolve(dir || ROOT, p));
    return [ROOTN, ...PROTECTED, ...BLOCKED].some(r => covers(full, r) || covers(r, full)) && !roots.some(r => full.startsWith(r) && /^[\w-]/.test(full.slice(r.length)));
  };
  const files = [...step.matchAll(/(?<![=<\u0001>-])(>>?|\u0001+)\s*("[^"]*"|'[^']*'|[^\s;&|<>()\u0001]+)/g)].map(m => [m[2].replace(/["']/g, ''), m[1][0] === '>']).filter(([w, real]) => /[\/\\]/.test(w) || (real && !text && (dir ? !/^(\$null|nul)$/i.test(w) : HOME_FILES.test(norm(w))))).map(([w]) => w);
  const plain = step.replace(/("[^"]*"|'[^']*')|\d*(?:&>>?|[<>]&|>>?|<+)\s*(?:"[^"]*"|'[^']*'|[^\s()]*)/g, (_, quoted) => quoted || ' ');   // without its redirects
  const named = t => words(t.replace(/[\s)}]+$/, '')).filter(x => x && !/^-/.test(x));
  for (const m of plain.matchAll(COPY)) { const w = named(m[1]); files.push(...(/\b(tee|truncate|\w+-content|out-file)\b/i.test(m[0]) || /-destination|\s-t\b/i.test(m[0]) ? w : w.slice(-1))); }
  const sed = /\b(?:sed|perl)\b(?=[^]*\s(?:-\w*i|--in-place))/.exec(plain); if (sed) files.push(...named(plain.slice(sed.index + 4)).filter(w => !/^s[^\w\s.]/.test(w)));
  const rm = !text && !dir.includes('$') && RM.exec(plain); if (rm) files.push(...named(rm[1]));
  return files.some(own);
}
// What a search looks for is not a command: grep "gsap|framer" src. A $( ) in the pattern does run.
const noPatterns = c => c.replace(/(?<=(?:^|[;&|(\n])\s*)(?:[\w.\/\\:-]*[\/\\])?(?:grep|egrep|fgrep|rg|findstr)(?:\.exe)?\s(?:"[^"\n]*"|'[^'\n]*'|[^;&|\n"'])*/gi, s => s.replace(/'[^']*'|"(?:(?!\$\(|`)[^"])*"/g, 'x'));
function agentShell(c, roots) {
  const live = noPatterns(c);
  if (LIVE.some(r => r.test(live))) return 'Agents build and test on this PC only. Signing in, deploying and publishing are the owner\'s steps: write them in the go-live checklist.';
  for (const m of c.matchAll(/\bgit\s+clone\s+([^;&|]*)/gi)) { const u = m[1].match(/(https?:|git@|ssh:)\S+/); if (!u || !VENDOR_REPO.test(u[0])) return 'Clone only from the official vendor repositories.'; }
  // shortcut: reads the command text only, a script can still delete elsewhere; a real sandbox would be the upgrade
  if (DELETE.test(c)) {
    if (/(^|[\s'"\/\\])\.\.([\/\\\s'"]|$)/.test(c) || /(~|\$home|%userprofile%|\$env:)/i.test(c)) return 'Delete or move files only inside the job folder, with a full path.';
    // running a tool in a step of its own deletes nothing; every other step may set the folder or name the target
    for (const step of c.split(/;|&&|\|\||\n/)) if (DELETE.test(step) || !/^\s*(node|ffmpeg|ffprobe|npm|npx|taskkill)\s/i.test(step)) {
      const named = words(step), paths = [...step.matchAll(/(?:^|[\s'"=])([a-z]:[\\\/][^'";&|]*|\/[a-z]\/[^'";&|]*)/gi)].map(m => m[1]);
      if (DELETE.test(step) && !/\bcd\b/i.test(c) && named.some(w => HOME_DIRS.test(norm(w).replace(/^(\.\/)+/, '')))) return 'That is one of the office\'s own folders. Delete or move files only inside the job folder.';
      for (const p of [...paths, ...named].map(drive)) if (/^[a-z]:/.test(p) && !roots.some(r => p.startsWith(r) && /^[\w-]/.test(p.slice(r.length)))) return 'Delete or move files only inside the job folder.';
    }
  }
  if (steps(c).some(s => overwrites(s, roots))) return 'Write and copy only into the job folder. The office\'s own files are changed by the Agency Head.';
  return null;
}

// Where a Grep or Glob starts: its folder, plus the fixed part of a Glob pattern before the first wildcard.
function searchRoot(tool, ti) {
  const fixed = tool === 'Glob' ? String(ti.pattern || '').split(/[*?{[]/)[0].replace(/[^\/\\]*$/, '') : '';
  return norm(path.resolve(ROOT, String(ti.path || ''), fixed)).replace(/\/$/, '');
}
const covers = (root, target) => target === root || target.startsWith(root + '/');
// A file filter that cannot match .env: one plain ending such as *.md or *.{ts,tsx}.
const plainFilter = ti => /^(js|ts|md|markdown|json|html|css|py)$/.test(ti.type || '') || (/^[^{}[\]\s,!]*\.([a-z0-9]+|\{[a-z0-9,]+\})$/i.test(ti.glob || '') && !/env/i.test(ti.glob));
// The same for a shell search through whole folders: which protected place it would read, or ''.
// shortcut: grep -r, rg and findstr /s only, from the repo folder or the cd before it; not find | xargs
function sweeps(command, blocked) {
  for (const { step, dir } of steps(command)) {
    // not places: the pattern of a grep, and the /E of robocopy (drive E: for the other commands)
    const ws = words(step), g = ws.findIndex(w => /^(?:.*[\/\\])?(grep|egrep|fgrep|rg|findstr)(\.exe)?$/i.test(w)), pattern = g < 0 || /\s(-\w*[ef]|--regexp|--files?)\b/.test(step) ? -1 : ws.findIndex((w, i) => i > g && !/^-/.test(w));
    const at = ws.filter((w, i) => i !== pattern && !(i > 2 && /^\/\w+$/.test(w) && /^[\s({]*(robocopy|xcopy)\s/i.test(step))).map(w => norm(path.resolve(dir || ROOT, drive(w))));
    if (at.some(p => covers(blocked, p)) || (/^[\s({]*(cp|copy|xcopy|robocopy|rsync|tar|zip|copy-item)\s/i.test(step) && at.some(p => covers(p.replace(/\/\**$/, ''), blocked)))) return 'vw';
    const m = /(?:^|\$\()[\s({]*(?:(?:then|do|else|time)\s+)?(?:[\w./\\:-]*[\/\\])?(grep|egrep|fgrep|rg|findstr)(?:\.exe)?\s([^]*)$/i.exec(step.replace(/\)+\s*$/, '')); if (!m) continue;
    const rg = m[1].toLowerCase() === 'rg';
    if (!rg && !/(^|\s)(-[a-z]*r[a-z]*|--recursive|\/s)(\s|$)/i.test(m[2])) continue;
    const args = words(m[2]).filter(w => w && !/^-|^\/\w$/.test(w)), include = /--include[= ]["']?([^\s"']+)/.exec(m[2])?.[1];
    const places = (/(^|\s)(-e|--regexp|--files)\b/.test(m[2]) ? args : args.slice(1)).filter(w => w !== include);
    const roots = (places.length ? places : ['.']).map(w => norm(path.resolve(dir || ROOT, drive(w).replace(/[^\/]*[*?].*$/, ''))).replace(/\/$/, ''));
    if (roots.some(r => covers(r, blocked))) return 'vw';
    const safe = rg ? !/--hidden|--no-ignore|(^|\s)-\w*[u.]/.test(m[2]) : include && plainFilter({ glob: include });
    if (!safe && roots.some(r => covers(r, ROOTN + '/.env'))) return 'env';
  }
  return '';
}
// shortcut: reads the command text only and knows the usual ways to show a file; a real sandbox would be the upgrade
const SHOWS_ENV = /(\b(cat|type|head|tail|less|more|bat|grep|rg|findstr|sed|awk|cp|copy|mv|move|xxd|od|strings|source|get-content|gc|select-string|sls|copy-item|move-item)\b|readfile\w*\s*\()[^\n;|&]*?(?:[\s'"=(<\/]|[\w.)]\\)\.env(?!\.example)(?![\w-])/i;

export const _roster = BY;   // tests only
export function decide(input) {
  const tool = input.tool_name || '';
  const ti = input.tool_input || {};
  const who = input.agent_type || '';
  const agent = BY?.[who];
  const p = norm(ti.file_path || ti.notebook_path || ti.path || '');
  const blob = norm(JSON.stringify(ti));
  const target = norm([ti.file_path, ti.notebook_path, ti.path, ti.pattern].filter(Boolean).join(' '));
  // The checks pair quotes per line, because text in a file being written has single ones (don't). Two things make that pairing
  // wrong: a quoted text over several lines, and a quote in a # line. So the command is also read with that text on one line
  // and without the quotes in # lines. Every reading counts.
  const typed = String(ti.command || ''), plainNotes = typed.replace(/^[ \t]*#.*$/gm, l => l.replace(/["'`\\]/g, ' '));
  const read = [typed, plainNotes].map(c => asRead(c, tool === 'PowerShell'));
  const commands = [...new Set(read.flatMap(c => [c, c.replace(/"[^"]*"|'[^']*'/g, q => q.replace(/\s*\n\s*/g, ' '))]))].map(oneSpelling);
  const HARD = 'That folder is blocked in office.config.json.';
  if (BLOCKED.some(b => target.includes(b) || commands.some(c => norm(bare(c)).includes(b)))) return HARD;
  const root = ['Grep', 'Glob'].includes(tool) ? searchRoot(tool, ti) : '';
  if (root && BLOCKED.some(b => covers(root, b))) return 'That search would include a blocked folder. Name one project folder.';

  // Everyone, the Agency Head included
  if (/(^|\/)\.env(\.|$)/.test(p) && !p.endsWith('.env.example')) return 'Secrets: .env is never read or written by agents or tools.';
  if (tool === 'Grep' && /\.env(?!\.example)/i.test(ti.glob || '')) return 'Secrets: .env is never searched.';
  if (/^(Bash|PowerShell)$/.test(tool) && SHOWS_ENV.test(String(ti.command || ''))) return 'Secrets: .env is never shown or copied.';
  // with no blocked folder the sweep still runs for .env; \0 is a path no command can name
  const swept = /^(Bash|PowerShell)$/.test(tool) ? commands.flatMap(c => (BLOCKED.length ? BLOCKED : ['\0']).map(b => sweeps(c, b))).find(Boolean) : '';
  if (swept === 'vw') return 'That search would include a blocked folder. Name one project folder.';
  if (swept) return 'That search would show .env. Name a folder (server, tools, workspace), or add --include=*.mjs.';
  if (!BY && who) return 'core/agency/roster.json or office.config.json cannot be read (or office.config.json has a setting name the office does not know), so no agent may run until it is repaired.';
  if (!agent) return null;                                  // main session: normal app permissions

  if (agent.status === 'hold') return `${agent.name} is on hold; it may not run.`;

  // Files
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
    if (/\/\.claude\/|\/\.git\/|\/claude[^/]*\.md$|\/\.env/.test(p)) return 'Agents may not change settings, agent files, git or CLAUDE files.';
    const ok = p.startsWith(WORKSPACE);
    if (!ok) return 'Agents write only in workspace/.';
  }
  if (['Read', 'Glob', 'Grep'].includes(tool) && /(^|\/)\.env/.test(blob) && !blob.includes('.env.example')) return 'Secrets: agents never read .env.';
  if (tool === 'Grep' && covers(root, ROOTN + '/.env') && !plainFilter(ti)) return 'That search would include .env. Search one folder (core, workspace, research, docs), or add a file filter such as *.md.';

  // Web
  if (tool === 'WebFetch') {
    const u = String(ti.url || '');
    if (/(^|\.|\/\/)(x|twitter)\.com/i.test(u)) return 'Never open x.com or twitter.com.';
    if (/\?/.test(u)) return 'URLs with a query string are blocked for agents (data leak rule).';
  }

  // Shell: design agents with bash only, and no network or destructive commands
  if (tool === 'Bash' || tool === 'PowerShell') {
    if (!agent.bash) return 'This agent has no shell.';
    for (const c of commands) {
      if (/\b(curl|wget|invoke-webrequest|iwr|invoke-restmethod|ssh|scp|ftp|git\s+push|npm\s+publish|rm\s+-rf\s+\/|(?<!\brun\s)format(?!=)|shutdown|reg\s+add|setx)\b/i.test(c)) return 'Network, publish and system commands are blocked for agents.';
      if (/\.env|\.claude|claude\.md/i.test(c)) return 'Agents may not touch secrets or settings from the shell.';
      const no = agentShell(c, [WORKSPACE + 'deliverables/']); if (no) return no;
    }
  }

  // Connectors
  if (tool.startsWith('mcp__')) {
    if (agent.dept === 'dev') return FIGMA.test(tool) && FIGMA_READ.test(tool) ? null : 'Developers may only read Figma; no other connectors.';
    if (agent.dept !== 'studio' || !FIGMA.test(tool)) return 'Agents get no connectors (design agents: Figma only).';
    if (FIGMA_BLOCK.test(tool)) return 'Design agents may draft in Figma but not publish, share, upload or delete.';
  }
  if (tool === 'Agent' || tool === 'Workflow') return 'Agents do not start other agents; the Agency Head routes work.';
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let raw = '';
  process.stdin.on('data', d => raw += d);
  process.stdin.on('end', () => {
    let reason = null;
    try { reason = decide(JSON.parse(raw || '{}')); } catch { if (/"agent_type"/.test(raw)) reason = 'The guard could not check this call, so it is refused.'; }
    if (reason) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
    process.exit(0);
  });
}
