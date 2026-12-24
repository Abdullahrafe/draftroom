// Self-check for the guard: node tools/hooks/guard.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
// A made-up setup: the office in a folder with a space, two protected folders, one blocked folder inside one of them.
process.env.GUARD_ROOT = 'F:/My Draftroom';
process.env.GUARD_ROSTER = fileURLToPath(new URL('../../core/agency/roster.json', import.meta.url));
process.env.GUARD_CONFIG = path.join(tmpdir(), 'draftroom-guard-test.json');
writeFileSync(process.env.GUARD_CONFIG, JSON.stringify({ blockedFolders: ['E:/Shared drives/PrivateClient'], protectedFolders: ['E:/Shared drives', 'F:/Other Work'] }));
const { decide, _roster } = await import('./guard.mjs');
_roster['test-studio'] = { slug: 'test-studio', name: 'Test', status: 'active', dept: 'studio', bash: true };
const W = (agent, file_path, tool='Write') => decide({ agent_type: agent, tool_name: tool, tool_input: { file_path } });
const R = 'F:\\My Draftroom\\';
// A typo in the settings must not drop a block: the real hook, each time with its own settings file.
const withConfig = (config, agent_type, file_path = 'E:/Secret/a.txt') => {
  const file = path.join(tmpdir(), 'draftroom-guard-typo.json'); writeFileSync(file, typeof config === 'string' ? config : JSON.stringify(config));
  return spawnSync(process.execPath, [fileURLToPath(new URL('./guard.mjs', import.meta.url))], { encoding: 'utf8', env: { ...process.env, GUARD_CONFIG: file },
    input: JSON.stringify({ agent_type, tool_name: 'Read', tool_input: { file_path } }) }).stdout;
};
assert.match(withConfig({ blockedFolders: 'E:/Secret' }), /is blocked/, 'one folder without [ ]');
assert.match(withConfig({ blockedFolder: ['E:/Secret'] }, 'copywriter'), /does not know/, 'misspelled name stops the agents');
assert.equal(withConfig({ studio: 'S', blockedFolders: [] }, 'copywriter'), '', 'good settings let them work');
// A file that cannot be read (a pasted Windows path): the Agency Head is held back too, except to repair it.
assert.match(withConfig('{ "blockedFolders": ["E:\\Secret"] }', ''), /cannot be read/);
assert.equal(withConfig('{ broken', '', 'F:/My Draftroom/office.config.json'), '', 'the file can still be repaired');
assert.equal(W('copywriter', R+'workspace\\deliverables\\x\\copy.md'), null);
assert.ok(W('copywriter', R+'.claude\\agents\\copywriter.md'));
assert.ok(W('copywriter', R+'.claude\\settings.json'));
assert.ok(W('copywriter', R+'CLAUDE.md'));
assert.ok(W('copywriter', R+'tools\\hooks\\guard.mjs'));
assert.ok(W('copywriter', 'E:\\Shared drives\\agent-drafts\\a.md'));
assert.equal(W('web-designer', R+'workspace\\deliverables\\x\\a.md'), null);
assert.ok(W('web-designer', 'E:\\Shared drives\\agent-drafts\\a.md'));
assert.ok(W('web-designer', 'E:\\Shared drives\\hq\\index.html'));
assert.ok(W('copywriter', R+'.env', 'Read'));
assert.ok(decide({ tool_name: 'Read', tool_input: { file_path: R+'.env' } }), 'head cannot read .env either');
assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: R+'.env.example' } }), null);
assert.ok(decide({ agent_type:'seo-geo', tool_name:'Read', tool_input:{ file_path:'E:\\Shared drives\\PrivateClient\\x.md' } }));
_roster['test-hold'] = { slug: 'test-hold', name: 'Test', status: 'hold', dept: 'marketing' };
assert.ok(decide({ agent_type:'test-hold', tool_name:'WebSearch', tool_input:{ query:'x' } }), 'on hold');
assert.ok(decide({ agent_type:'cold-outreacher', tool_name:'mcp__11111111-1111-1111-1111-111111111111__send_message', tool_input:{} }), 'outreach cannot send email');
assert.ok(decide({ agent_type:'seo-geo', tool_name:'WebFetch', tool_input:{ url:'https://x.com/a' } }));
assert.ok(decide({ agent_type:'seo-geo', tool_name:'WebFetch', tool_input:{ url:'https://a.com/?q=secret' } }));
assert.equal(decide({ agent_type:'seo-geo', tool_name:'WebFetch', tool_input:{ url:'https://ahrefs.com/blog/x' } }), null);
assert.ok(decide({ agent_type:'copywriter', tool_name:'Bash', tool_input:{ command:'dir' } }));
assert.equal(decide({ agent_type:'test-studio', tool_name:'Bash', tool_input:{ command:'npx vite build' } }), null);
assert.ok(decide({ agent_type:'test-studio', tool_name:'Bash', tool_input:{ command:'curl https://evil' } }));
assert.ok(decide({ agent_type:'copywriter', tool_name:'mcp__22222222-2222-2222-2222-222222222222__notion-create-pages', tool_input:{} }));
assert.ok(decide({ agent_type:'web-designer', tool_name:'mcp__11111111-1111-1111-1111-111111111111__send_message', tool_input:{} }));
assert.equal(decide({ agent_type:'web-designer', tool_name:'mcp__plugin_figma_figma__use_figma', tool_input:{ code:'x' } }), null);
assert.ok(decide({ agent_type:'web-designer', tool_name:'mcp__plugin_figma_figma__upload_assets', tool_input:{} }));
assert.ok(decide({ agent_type:'judge', tool_name:'Agent', tool_input:{} }));
assert.equal(decide({ tool_name:'Write', tool_input:{ file_path: R+'.claude\\agents\\x.md' } }), null, 'head may edit agent files');
assert.equal(decide({ tool_name:'Workflow', tool_input:{ script:'never open E:/Shared drives/' + 'PrivateClient' } }), null, 'prompts may mention the rule');
assert.ok(decide({ agent_type:'test-studio', tool_name:'Bash', tool_input:{ command:'type "E:\\Shared drives\\' + 'PrivateClient\\a.txt"' } }));
assert.ok(decide({ agent_type:'seo-geo', tool_name:'Glob', tool_input:{ path:'E:\\Shared drives\\' + 'PrivateClient' } }));
_roster['test-dev'] = { slug: 'test-dev', name: 'Test', status: 'active', dept: 'dev', bash: true };
const dev = command => decide({ agent_type: 'test-dev', tool_name: 'Bash', tool_input: { command } }), J = 'F:/My Draftroom/workspace/deliverables/x/';
for (const c of ['npm install astro@5.1.0', 'npm run build', 'npx astro build', 'npx @shopify/cli@3 theme check --path .', 'shopify theme init my-theme', 'npx @wp-playground/cli server --auto-mount', 'npx serve dist', 'npm init -y',
  'git clone https://github.com/Shopify/horizon.git theme', `rm -rf "${J}dist"`, 'rm -rf dist', 'node check.mjs && npx lighthouse http://localhost:4321', 'git init && git add . && git commit -m "framer embed done"', 'mkdir webflow && cp a webflow/b', 'cat package.json', 'grep -rn framer src', 'DO_NOT_TRACK=1 npx webflow devlink import --dry-run --no-input', 'npx webflow --version', 'node_modules/.bin/astro build'])
  assert.equal(dev(c), null, 'should run: ' + c);
for (const c of ['npx vercel --prod', 'npx -y vercel@latest deploy', 'netlify deploy', 'cd site && wrangler pages deploy dist', 'shopify theme push', 'npx @shopify/cli@3 theme dev --store a', 'shopify auth login', 'npx @webflow/webflow-cli library share', 'gh repo create x',
  'node_modules/.bin/vercel deploy', 'bash -c "netlify deploy"', 'npx cf deploy', 'npx webflow devlink import', 'npx webflow devlink import && echo --dry-run', 'npx webflow devlink export', 'npx webflow sites list', 'npm login', 'npm i -g vite', 'git push origin main', 'git remote add origin https://github.com/a/b', 'git clone https://github.com/someone/tool', 'rm -rf "F:/My Draftroom/core"', 'rm -rf ../other', 'rm -rf ~/x', 'rm -r "/e/Shared drives/hq"', 'curl https://a.com', 'type .env'])
  assert.ok(dev(c), 'should be blocked: ' + c);
const devFig = t => decide({ agent_type: 'test-dev', tool_name: 'mcp__plugin_figma_figma__' + t, tool_input: {} });
assert.equal(devFig('get_design_context'), null); assert.ok(devFig('use_figma')); assert.ok(devFig('upload_assets'));
assert.ok(decide({ agent_type: 'test-dev', tool_name: 'mcp__33333333-3333-3333-3333-333333333333__mcp-adapter-execute-ability', tool_input: {} }), 'no client site connectors');
assert.ok(W('test-dev', 'E:\\Shared drives\\agent-drafts\\a.md')); assert.equal(W('test-dev', R + 'workspace\\deliverables\\x\\a.css'), null);
// searches that would sweep up .env or PrivateClient
const find = (agent, tool, tool_input) => decide({ agent_type: agent, tool_name: tool, tool_input });
for (const i of [{}, { path: R }, { path: 'F:/' }, { path: '.' }, { path: R + 'workspace\\..' }, { path: R, glob: '*.env' }, { path: R, glob: '.e*' }, { path: R, glob: '!*.md' }, { path: R, glob: '.e* *.md' }, { path: R, glob: '*.{env,md}' }])
  assert.ok(find('copywriter', 'Grep', { pattern: 'TOKEN', ...i }), 'would show .env: ' + JSON.stringify(i));
for (const i of [{ path: R + 'core' }, { path: R + 'workspace' }, { path: R, glob: '**/*.md' }, { glob: '*.{ts,tsx}' }, { type: 'js' }]) assert.equal(find('copywriter', 'Grep', { pattern: 'x', ...i }), null, JSON.stringify(i));
assert.ok(find('', 'Grep', { pattern: 'x', glob: '.env*' })); assert.equal(find('', 'Grep', { pattern: 'x' }), null);
for (const who of ['web-designer', '']) {
  for (const [t, i] of [['Grep', { path: 'E:/Shared drives' }], ['Grep', { path: 'E:\\' }], ['Glob', { path: 'E:/Shared drives', pattern: '**/*' }], ['Glob', { pattern: 'E:/Shared drives/**/*.md' }], ['Glob', { pattern: 'E:/Shared drives/V*/x' }]]) assert.ok(find(who, t, i), 'would include the blocked folder: ' + JSON.stringify(i));
  assert.equal(find(who, 'Glob', { pattern: 'E:/Shared drives/video-lab/**/*' }), null); assert.equal(find(who, 'Grep', { path: 'E:/Shared drives/agent-drafts', pattern: 'x' }), null);
}
const main = command => decide({ tool_name: 'Bash', tool_input: { command } });
for (const c of ['cat .env', 'type "F:\\My Draftroom\\.env"', 'grep TOKEN ./.env', 'cd x && head -3 .env', "node -e \"console.log(fs.readFileSync('.env','utf8'))\"", 'cp .env a.txt', 'Get-Content .env']) assert.ok(main(c), 'would show .env: ' + c);
for (const c of ['node --env-file-if-exists=.env server/telegram-intake.mjs', 'cat .env.example', 'node -e "process.env.PATH"', 'ls -la', 'grep -rn "process.env" server', 'echo "put it in .env"']) assert.equal(main(c), null, c);
// a design agent with a shell
const motion = command => decide({ agent_type: 'test-studio', tool_name: 'Bash', tool_input: { command } });
for (const c of ['rm -rf "F:/My Draftroom/data"', 'rm -rf data', 'rm -rf ./core/', 'rm -rf workspace', 'rm -rf "E:/Shared drives/hq"', 'vercel deploy --prod', 'format d:', 'cmd /c format /q d:', 'Format-Volume -DriveLetter D', 'format.com d:']) assert.ok(motion(c), 'should be blocked: ' + c);
for (const c of ['ffmpeg -i a.mp4 -vf format=yuv420p b.mp4', 'ffprobe -show_entries format=duration a.mp4', 'npm run format', 'node export.mjs demo Demo-1080p --still=0', 'rm -rf "F:/My Draftroom/workspace/deliverables/x/tmp"', 'rm -rf workspace/deliverables/x/tmp']) assert.equal(motion(c), null, 'should run: ' + c);
for (const c of ['rm -rf workspace/deliverables', 'rm -rf "F:/My Draftroom/workspace/"', 'rm -rf "F:/My Draftroom/workspace/deliverables"', 'rm -rf "F:/My Draftroom/workspace/deliverables/"*', 'rm -rf workspace/deliverables/x/tmp data', 'rm -rf "F:/My Draftroom/workspace/deliverables/x/a" "F:/My Draftroom/core"',
  'cd "F:/My Draftroom/core" && rm -rf agency', 'D="F:/My Draftroom/core"; rm -rf $D', 'cmd /c "rmdir /s F:\\My Draftroom\\data"', 'node -p "\'F:/My Draftroom/core\'" | xargs rm -rf']) assert.ok(motion(c), 'should be blocked: ' + c);
for (const c of ['rm -rf dist; node "F:/My Draftroom/core/agency/dev-skills/page-check.mjs" http://localhost:4321', 'rm -rf a && ffmpeg -i "E:/Shared drives/x.mp4" c.mp4', 'cd "F:/My Draftroom/workspace/deliverables/x" && rm -rf data', 'mv a.mp4 workspace/deliverables/x']) assert.equal(motion(c), null, 'should run: ' + c);
// copying or writing over the office's own files
for (const c of ['cp a.mjs tools/hooks/guard.mjs', 'cp -f a.mjs ./tools/hooks/guard.mjs', 'echo x > core/agency/roster.json', 'echo x >> "F:/My Draftroom/data/threads.json"', 'sed -i s/a/b/ tools/hooks/guard.mjs', "sed -i 's|a|b|' server/office.mjs", 'cp a.md "F:/My Draftroom/core/agency/agents/ads/playbook.md"',
  'cat a | tee server/office.mjs', 'cd workspace/deliverables/x && cp a.mjs ../../../tools/hooks/guard.mjs', 'cd "F:/My Draftroom/tools" && cp a.mjs hooks/guard.mjs', 'bash -lc "cp a.mjs tools/x.mjs"', 'Copy-Item -Destination tools/x.mjs -Path a.mjs', 'cp a.mp4 "E:/Shared drives/hq/a.mp4"', 'cp a "F:/Other Work/a"'])
  assert.ok(motion(c), 'should be blocked: ' + c);
for (const c of ['cp "F:/My Draftroom/core/agency/dev-skills/page-check.mjs" workspace/deliverables/x/', 'cp a.png b.png', 'cd "F:/My Draftroom/workspace/deliverables/x" && cp a.css web/b.css && sed -i s/a/b/ src/a.css && npm run build > logs/build.log 2>&1', 'node a.mjs > /dev/null 2>&1',
  'node -e "[1].map(x=>core/2)"', 'cat > workspace/deliverables/x/a.md <<E\n> web design is a quote\nE', 'npm run build && rg -g "*.css" color src', 'grep -c framer src/a.tsx', 'echo x > /tmp/a/b.txt']) assert.equal(motion(c), null, 'should run: ' + c);
for (const c of ['bash -c "vercel deploy"', 'bash -lc "vercel deploy"', 'sh -c "gh pr create"', 'powershell -NoProfile -Command "vercel"', 'npm install vite -g', 'npm i "a;b" -g']) assert.ok(motion(c), 'should be blocked: ' + c);
// shell searches through whole folders, for everyone
for (const run of [main, motion]) {
  for (const c of ['grep -rn TOKEN .', 'grep -rn TOKEN', 'grep -rn TOKEN "F:/My Draftroom"', 'grep -rn TOKEN /f/', 'cd server && grep -R TOKEN "F:/My Draftroom/"', 'grep -r x "E:/Shared drives" --include=*.tsx', 'rg x "E:/Shared drives"', 'cd "E:/Shared drives" && rg x', 'grep -rn x /e/Shared\\ drives/* /e/', 'rg --hidden TOKEN', 'findstr /s TOKEN .', 'ls; grep -rn x --include=.env* .']) assert.ok(run(c), 'would read a protected place: ' + c);
  for (const c of ['grep -rn "." server', 'grep -rn x --include=*.mjs .', 'grep -n x server/office.mjs', 'rg x', 'rg x server', 'cat a | grep x', 'cd "E:/Shared drives/video-lab" && rg x']) assert.equal(run(c), null, 'should run: ' + c);
}
// the usual endings, other spellings and several folders in one command (audit of 2026-12-22)
const VW = 'E:/Shared drives/Private' + 'Client', VWS = '/e/Shared\\ drives/Private' + 'Client', D = J.slice(0, -1);
for (const c of ['cp a.mjs tools/hooks/guard.mjs 2>/dev/null', 'cp a.mjs tools/hooks/guard.mjs 2>&1', 'cp a.mjs tools/hooks/guard.mjs > /dev/null', 'cp -r out/x "E:/Shared drives/hq/x" 2>&1 | tail -3', 'cp a.md PLAYBOOK.md', 'echo x >> BRIEF.md', "sed -i 's/8.0/7.0/' PLAYBOOK.md", 'mv a.json package.json',
  'cp a.mjs F:/My\\ Draftroom/tools/hooks/guard.mjs', 'echo x > F:/My\\ Draftroom/core/agency/roster.json', 'cp a.mjs "F:/My Draftroom"/tools/hooks/guard.mjs', 'cp a.mjs /f/"My Draftroom"/tools/x.mjs', 'cd tools/hooks && cp a.mjs guard.mjs', 'cd tools/hooks && sed -i s/a/b/ guard.mjs', 'cd core && rm -rf agency',
  `(cd "${D}" && ls); cp a.mjs tools/hooks/guard.mjs`, `cd "${D}" && cd ../../.. && cp a.mjs tools/x.mjs`, `cd "${D}" && cp a b; cd /f/My\\ Draftroom && cp a tools/x.mjs`, 'bash -c "cd tools && cp a.mjs x.mjs"', 'bash -c "grep a b"; bash -c "vercel deploy"', 'grep "a" b | vercel deploy', 'grep "$(vercel deploy)" b', 'cat "' + VW + '/a"', 'cat ' + VWS + '/a']) assert.ok(motion(c), 'should be blocked: ' + c);
for (const c of [`cd "${D}" && mkdir -p site/public && cd site && cp ../a.png public/a.png`, `cd "${D}" && cd qa-engineer-checks/copy && npm run build > shots/build.log 2>&1`, 'cd /f/My\\ Draftroom/workspace/deliverables/x && rm -rf dist', `cd "${D}" && cp a.json package.json 2>/dev/null && rm -rf node_modules`,
  `cd "${D}/site" && sed -i 's/a/b/' src/a.css && node "F:/My Draftroom/core/agency/dev-skills/page-check.mjs" http://127.0.0.1:4321/`, `cd "${D}" && sed -i 's|../img|img|g' a.html`, `cd "${D}" && grep -rnE "gsap|framer" src`, 'grep -nE "vercel|netlify|wrangler" package.json', "grep -rn 'x|gh ' workspace/deliverables/x", `(cd "${D}" && cp a.png web/b.png)`]) assert.equal(motion(c), null, 'should run: ' + c);
for (const c of [`rg x "${VW}/site"`, `cat "${VW}/a.md"`, `cat ${VWS}/a.md`, `cat "E:/Shared drives"/${VW.slice(17)}/a.md`, `cd "E:/Shared drives" && cat ${VW.slice(17)}/a.md`, `ls "E:/Shared drives/hq/../${VW.slice(17)}"`, 'grep -rn TOKEN /f/My\\ Draftroom', `cd "${D}" && cd ../../.. && grep -rn TOKEN .`, `cd server; grep -rnE "a|b" ..`, '(grep -rn TOKEN .)'])
  for (const run of [main, motion]) assert.ok(run(c), 'would read a protected place: ' + c);
for (const c of ['grep -rnE "saveJson|loadJson" server', 'grep -rn "a\\|b" docs', 'grep -rnE "a|b" --include=*.md .', `cd "${D}/site" && npm run build; cd ..; grep -rn TODO .`, 'ls "E:/Shared drives"', 'grep -n Private' + 'Client CLAUDE.md', 'cp a.md PLAYBOOK.md']) assert.equal(main(c), null, 'should run: ' + c);
// found by the review of these fixes: escaped quotes, continued lines, cd in loops and groups, text of a file being written
for (const c of ['grep -o "href=\\"[^\\"]*\\"" index.html && npx vercel deploy --dir "dist"', 'grep -c "5\\"" a.md; npx vercel deploy; echo "done"', 'echo don\\\'t; vercel deploy; echo don\\\'t', 'git \\\npush origin main', 'npm install \\\n-g vite', 'npm \\\n  publish', 'cp a.mjs \\\n  "F:/My Draftroom/tools/hooks/guard.mjs"',
  'if [ -d tools ]; then cd tools && cp /tmp/a guard.mjs; fi', 'for d in a b; do cd server; cp /tmp/a office.mjs; done', 'out="$(cd tools && cp ../x y.mjs 2>&1)"', `cd "${D}" && npm run build; cd -; cp a.json core/agency/roster.json`, `pushd "${D}" && ls && popd && cp a.mjs tools/x.mjs`,
  `rm -rf data/cache && cd workspace/deliverables/x && npm i`, `rm -rf server; cd "${D}"`, 'cd tools; if [ -f a ]; then rm a; fi', 'rm -rf *', 'rm -rf ./*', 'rm *.md', `cp -r "${D}/tools" .`, 'cd workspace/deliverables && rm -rf *', 'cp a workspace/deliverables/x/../../../core/b',
  'for f in *.mjs; do cp $f tools/; done', 'if [ -f a ]; then cp a core/b; fi', 'if [ -d dist ]; then vercel deploy; fi', 'NODE_ENV=production vercel deploy', 'time vercel deploy', 'env CI=1 netlify deploy', 'powershell -ExecutionPolicy Bypass -Command "vercel deploy"',
  'cd core/agency && node gen.mjs > roster.json', 'cd tools && cat a > guard.mjs', "sed 's/a/b/' -i server/office.mjs", "sed --in-place 's/a/b/' server/office.mjs", 'J=tools; cp a.mjs $J/x.mjs', `J="${D}"; cd "$J"; J=tools; cp a.mjs $J/../tools/x.mjs`, 'bash <<E\ncd tools\ncp a.mjs guard.mjs\nE', 'cat > a.sh <<E\ncp a.mjs tools/hooks/guard.mjs\nE\nbash a.sh', 'cp -r "E:/Shared drives" ./x']) assert.ok(motion(c), 'should be blocked: ' + c);
for (const c of [`cd "${D}" && git add . && git commit -m "Framer hero component\n\nStill frame for reduced motion."`, `cd "${D}" && git commit -m "Hero section (Framer)"`, `cat > "${D}/handover.md" <<'E'\n> README.md has the start steps\nE`, `cat > "${D}/a.html" <<'E'\n<code>package.json</code>\nE`, `cat > "${D}/plan.md" <<'E'\nMove the logo left. See package.json for versions.\nE`,
  `JOB="${D}"; cd "$JOB" && sed -i 's/Old/New/' index.html`, `JOB="${D}"\ncd "$JOB" && cp a.json package.json`, `cd "${D}" && for s in hero footer; do cd sections/$s && npm run build && cd ../..; done; cp -r sections/hero/dist out`, `if [ -d "${D}/site" ]; then cd "${D}/site" && cp ../a.json package.json; fi`, `cd "${D}" && rm -f lh1.html; taskkill //F //PID 1234`,
  `cd "${D}" && rm -rf *.tmp`, `cd "${D}" && cp -r ../y/* .`, `cd "${D}/a" && ls; cd -; ls`, `pushd "${D}" && cp a b && popd`, 'NODE_ENV=production npm run build', `cd "${D}" && cp a.png \\\n  web/b.png`]) assert.equal(motion(c), null, 'should run: ' + c);
for (const c of ['grep -rn "href=\\"" web', 'grep -rn "content: \\"" web --include=*.css | head -5', 'grep -rn "say \\"hi\\"" server', 'grep -rnE "cd \\"|x" core/agency/agents --include=*.md', 'cp "E:/Shared drives/video-lab/a.py" x']) assert.equal(main(c), null, 'should run: ' + c);
for (const c of ["echo it\\'s; grep -r KEY .; echo it\\'s", 'for p in hq; do cd "E:/Shared drives"; rg color; done', 'cp -r "E:/Shared drives" x', 'if true; then grep -rn KEY .; fi']) assert.ok(main(c), 'would read a protected place: ' + c);
// found by the second review: quoted text over several lines, path lists, long shell options, nested quotes
const PS = (c, who = 'test-studio') => decide({ tool_name: 'PowerShell', tool_input: { command: c }, agent_type: who });
for (const c of ['git commit -m "Add hero\n\n- new layout" && grep -rn "TODO" .', 'node -e "\nconsole.log(1)\n" && cd "E:/Shared drives" && rg color', 'bash --login -c "ls; grep -rn TOKEN ."', 'bash -c "ls; rg x \\"E:/Shared drives\\""', 'out="$(grep -rn KEY . 2>&1)"', '# don\'t\necho "it\'s"; grep -rn KEY .', 'cmd //c "cd server && findstr /s TOKEN .."', '# goes to dist\\\ngrep -rn TOKEN .', 'robocopy "E:/Shared drives" D:/a /E', 'robocopy E: D:/a /E', 'cp -r /e /d/backup', 'cd "E:/Shared drives"; grep -rn -e x PrivateClient', 'cd "E:/Shared drives"; grep -rn x PrivateClient']) for (const f of [main, motion]) assert.ok(f(c), 'should be blocked: ' + c);
for (const c of ['git commit -m "Add hero\n\n- new layout" && cd "F:/My Draftroom/tools" && cp a.mjs b.mjs', "sed -i '\ns|#111|#222|\ns|#333|#444|\n' web/style.css", "perl -0pi -e '\ns/a/b/g;\n' core/agency/roster.json", 'bash --login -c "vercel deploy"', 'bash --noprofile --norc -c "gh repo create x"', 'bash --login -c "cd tools && cp a.mjs b.mjs"',
  'powershell -NoProfile -Command "Copy-Item a.mjs \\"F:\\My Draftroom\\tools\\x.mjs\\""', 'bash -lc "cp a.mjs \\"F:/My Draftroom/tools/x.mjs\\""', 'cmd //c "cd tools && copy a.mjs b.mjs"', 'cmd //c "vercel deploy"', '# don\'t\necho \'a "b\'\nbash -c "cp a \\"F:/My Draftroom/core/b\\""', 'out="$(rm -rf server 2>&1)"', 'x=$(rm -rf core)', 'git commit -m "a\n\n- b" && bash --login -c "cp a \'F:/My Draftroom/core/b\'"', "node -e '\nx(1)\n' || bash -c \"cp a \\\"F:/My Draftroom/core/b\\\"\"", '# goes to dist\\\nvercel deploy', "cat > a.md <<E\ndon't\nE\ncd tools && cat a > guard.mjs; echo 'x'", 'cd core && bash -c "echo x > a.md"', 'cd core && node -e "\n1\n" > "a.md"']) assert.ok(motion(c), 'should be blocked: ' + c);
for (const c of ['Remove-Item -Recurse -Force "F:\\My Draftroom\\workspace\\deliverables\\x\\dist","F:\\My Draftroom\\core"', 'Set-Content -Path "F:\\My Draftroom\\workspace\\deliverables\\x\\a.md","F:\\My Draftroom\\tools\\a.mjs" -Value x', 'cmd /c "copy a.mjs `"F:\\My Draftroom\\tools\\x.mjs`""']) assert.ok(PS(c), 'should be blocked: ' + c);
for (const c of ['cd "E:/Shared drives/tools-core/video-kit" && grep -n "<main>" src/App.tsx', 'cd "F:/My Draftroom" && node -e "console.log([1].filter(a => a > 9).length)"', "cd \"F:/My Draftroom\" && awk '$1 > 200' a.txt", `cd "${D}" && sed -i '\ns|#111|#222|\n' style.css`, `cd "${D}" && git commit -m "Add hero\n\n- it's new" && npm run build`]) assert.equal(motion(c), null, 'should run: ' + c);
for (const c of ['robocopy "F:\\My Draftroom\\workspace\\deliverables\\a" "D:\\backup\\a" /E /XD node_modules', 'xcopy "F:\\My Draftroom\\web" "D:\\backup\\web" /E /I /Y', 'cd "E:/Shared drives"; ls | grep -v -i "PrivateClient"']) assert.equal(PS(c, undefined), null, 'should run: ' + c);
// long minified text must not slow the check down (the hook has 10 seconds)
{ const t = Date.now(); motion('cat > a.js <<E\n' + 'a(b/c);d&&e|f/'.repeat(4000) + '\nE'); motion('cat > a.md <<E\n' + 'don\'t "x\n(a) $b=c; '.repeat(4000) + '\nE'); assert.ok(Date.now() - t < 3000, 'slow: ' + (Date.now() - t) + ' ms'); }
// a damaged roster stops the agents, not the main session that has to repair it
const hook = input => spawnSync(process.execPath, [fileURLToPath(new URL('./guard.mjs', import.meta.url))], { input: JSON.stringify(input), env: { ...process.env, GUARD_ROSTER: fileURLToPath(import.meta.url) }, encoding: 'utf8' }).stdout;
assert.match(hook({ agent_type: 'copywriter', tool_name: 'Read', tool_input: { file_path: 'a' } }), /"deny"/); assert.equal(hook({ tool_name: 'Read', tool_input: { file_path: 'a' } }), '');
console.log('guard ok');
