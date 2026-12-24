// One click: starts the office hidden if it is not running, then opens it in its own window.
//   node tools/launch.mjs                 start and open
//   node tools/launch.mjs --shortcut      put a Draftroom icon on the desktop
//   node tools/launch.mjs --stop          stop the hidden server
// --claude-config <folder>  use a Claude Code settings folder other than your default (kept in the shortcut).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_ = `http://127.0.0.1:${Number(process.env.OFFICE_PORT || 8780)}`;
const ps = s => `'${String(s).replace(/'/g, "''")}'`;
const powershell = command => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true, encoding: 'utf8' });
const health = () => fetch(URL_ + '/api/health', { signal: AbortSignal.timeout(1000) }).then(r => r.json()).catch(() => null);

// Browsers whose open command matches can show a page as its own app window. Read by PowerShell and by --check.
const APP_BROWSER = String.raw`^"([^"]+\\(msedge|chrome|brave)\.exe)"`;

const args = process.argv.slice(2);
const at = args.indexOf('--claude-config');
const config = at >= 0 ? args[at + 1] : '';
if (at >= 0) {
  if (!config || !existsSync(config)) { console.error('No such folder: ' + config); process.exit(1); }
  process.env.CLAUDE_CONFIG_DIR = path.resolve(config);
}

if (args.includes('--check')) {
  const { default: assert } = await import('node:assert/strict');
  const app = new RegExp(APP_BROWSER, 'i');
  assert.match(String.raw`"C:\Program Files\BraveSoftware\Application\brave.exe" --single-argument %1`, app);
  assert.match(String.raw`"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" -- "%1"`, app);
  assert.doesNotMatch(String.raw`"C:\Program Files\Mozilla Firefox\firefox.exe" -osint -url "%1"`, app);
  console.log('launch ok');
} else if (args.includes('--shortcut')) {
  const target = [`"${fileURLToPath(import.meta.url)}"`, ...(config ? ['--claude-config', `"${path.resolve(config)}"`] : [])].join(' ');
  console.log(powershell(`$f = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Draftroom.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($f)
$s.TargetPath = ${ps(process.execPath)}
$s.Arguments = ${ps(target)}
$s.WorkingDirectory = ${ps(ROOT)}
$s.IconLocation = ${ps(path.join(ROOT, 'web', 'draftroom.ico'))}
$s.Description = 'Draftroom'
$s.WindowStyle = 7
$s.Save()
"Made $f"`).trim());
} else if (args.includes('--stop')) {
  const up = await health();
  if (up?.pid) process.kill(up.pid);
  console.log(up ? 'Draftroom stopped.' : 'Draftroom was not running.');
} else {
  // The icon runs this in a minimised window, so a failure has to be a message box. The text goes by environment, not inside the command.
  const stop = why => {
    console.error('Draftroom did not start.\n' + why);
    process.env.DRAFTROOM_WHY = `Draftroom did not start.\n\n${why}`;
    powershell(`$null = (New-Object -ComObject WScript.Shell).Popup($env:DRAFTROOM_WHY, 0, 'Draftroom', 48)`);
    process.exit(1);
  };
  if (!await health()) {
    try { execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-agents.mjs')], { cwd: ROOT, stdio: 'pipe' }); }
    catch (e) { stop(String(e.stderr || e.message).trim().slice(-600)); }
    powershell(`Start-Process -WindowStyle Hidden -WorkingDirectory ${ps(ROOT)} -FilePath ${ps(process.execPath)} -ArgumentList ${ps(`"${path.join(ROOT, 'server', 'office.mjs')}"`)}`);
    for (let i = 0; i < 40 && !await health(); i++) await new Promise(r => setTimeout(r, 250));
  }
  if (!await health()) stop('Open a terminal in ' + ROOT + ' and run: npm start');
  // Chrome, Edge and Brave can show a page as its own app window: use it if your default browser is one of them.
  powershell(`$id = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice' -ErrorAction SilentlyContinue).ProgId
$cmd = (Get-ItemProperty "Registry::HKEY_CLASSES_ROOT\\$id\\shell\\open\\command" -ErrorAction SilentlyContinue).'(default)'
if ($cmd -match ${ps(APP_BROWSER)}) { Start-Process -FilePath $matches[1] -ArgumentList ${ps('--app=' + URL_)} } else { Start-Process ${ps(URL_)} }`);
}
