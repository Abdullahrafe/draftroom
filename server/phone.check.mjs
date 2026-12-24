// Self-check for the phone side: npm run check:phone. Runs in a temporary copy with a fake Telegram; touches nothing real.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-check-'));
for (const d of ['server', 'core', 'tools']) fs.cpSync(path.join(ROOT, d), path.join(T, d), { recursive: true });
const w = (f, o) => { const p = path.join(T, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof o === 'string' ? o : JSON.stringify(o)); };
const r = f => fs.readFileSync(path.join(T, f), 'utf8');
const lesson = n => w(`workspace/updates/lesson-${n}.json`, { kind: 'lesson', slug: 'ads', status: 'pending', title: `L${n}`, summary: 'Do this thing.', why: 'w', grade: 'CASE', exam_before: 7, exam_after: 8, item: 'm1', source: 'https://a.b' });
const job = (n, status) => w(`workspace/deliverables/${n}/job.json`, { title: n, brief: 'b', agents: ['ads'], status, score: 8.4 });
w('data/inbox/x', ''); lesson(1); lesson(2); lesson(3); job('draft', 'review'); job('old', 'approved'); job('old2', 'no-leads');
w('workspace/deliverables/draft/post.md', 'x'.repeat(5000)); w('workspace/deliverables/draft/score-judge.json', '{}'); w('workspace/deliverables/draft/review-ads.md', 'no');

const { phone } = await import(pathToFileURL(path.join(T, 'server/phone.mjs')));
let sent = [], id = 100, noPhotos = false, down = '';
const tg = async (method, p) => { if (down) throw new Error(down); const m = { method, ...p, message_id: ++id }; sent.push(m); return m; };
const make = () => phone({ tg, sendPhoto: async (file, caption, reply_markup) => { if (noPhotos) throw new Error('too tall'); return tg('sendPhoto', { file, caption, reply_markup }); }, savePhoto: async () => 'data/inbox/media/p.jpg', owner: '5', log: () => {} });
let d = make();
const take = () => { const x = sent; sent = []; return x; };
const tap = (data, from = 5, on) => d.onTap({ id: 'q', data, from: { id: from }, message: { message_id: on ?? JSON.parse(r('data/inbox/phone.json')).cards[data.split(':')[1]]?.msg, chat: { type: 'private' } } });
try {
  const last = t => { const x = take(); return t ? x.filter(y => y.text?.includes(t)).at(-1) : x; };
  const btn = (c, a) => c.reply_markup.inline_keyboard.flat().find(b => b.callback_data.startsWith(a + ':')).callback_data;
  await d.check(); assert.deepEqual(last().map(x => x.text), ['Today: 1 draft to approve, 3 lessons waiting'], 'the daily message');
  await d.check(); assert.equal(last().length, 0, 'once a day, and otherwise quiet');
  await d.onChat({ text: '🎓 Lessons' }); const cards = take().filter(x => x.reply_markup?.inline_keyboard); assert.equal(cards.length, 3, 'all lessons at once'); const [c1, c2] = cards;
  await tap(btn(c1, 'a'), 6); assert.equal(last().length, 0, 'a stranger is ignored'); assert.match(r('workspace/updates/lesson-1.json'), /pending/);
  d = make();                                                                          // a restart keeps the cards
  await tap(btn(c1, 'a')); assert.match(r('core/agency/agents/ads/taught.md'), /L1/); let m = take();
  assert.ok(m.some(x => x.method === 'editMessageText' && /Approved/.test(x.text))); assert.ok(!m.some(x => x.method === 'sendMessage'), 'no extra messages');
  await tap(btn(c1, 'a')); assert.equal(r('core/agency/agents/ads/taught.md').match(/L1/g).length, 1, 'a second tap changes nothing'); take();
  await tap(btn(c2, 'r')); const ask = take().find(x => x.reply_markup?.force_reply); assert.match(r('workspace/updates/lesson-2.json'), /pending/);
  assert.equal(await d.onReply({ text: 'just a note' }), false);
  assert.equal(await d.onReply({ text: 'too\nvague', reply_to_message: { message_id: ask.message_id } }), true);
  assert.match(r('core/agency/agents/teacher/lessons.md'), /L2.*too vague/); take();

  await d.onChat({ text: '📦 Drafts' }); const cd = last('draft');
  await tap(btn(cd, 'd')); m = take().filter(x => x.method === 'sendMessage'); assert.equal(m.length, 2, 'the draft in two parts, no score or review files');
  await tap(btn(cd, 'a')); assert.match(r('workspace/deliverables/draft/job.json'), /"approved"/); assert.match(take().at(-1).text, /No drafts waiting/);

  // a job with a picture: one card with the picture; a reject with a long reason still fits under it
  w('workspace/deliverables/pic/job.json', { title: 'Pic', brief: 'b'.repeat(5000), agents: ['ads'], status: 'review', score: 8.4 }); w('workspace/deliverables/pic/a-site/shots/1440.png', 'p');
  noPhotos = true; await d.onChat({ text: '📦 Drafts' }); m = take(); assert.deepEqual(m.map(x => x.method), ['sendMessage'], 'no picture possible: the text card'); noPhotos = false;
  await d.onChat({ text: '📦 Drafts' }); m = take(); assert.equal(m.length, 1); assert.match(m[0].file, /1440\.png$/); assert.ok(m[0].caption.length <= 1024 && /score 8\.4$/.test(m[0].caption));
  await tap(btn(m[0], 'r')); const why = take().find(x => x.reply_markup?.force_reply); await d.onReply({ text: 'r'.repeat(900), reply_to_message: { message_id: why.message_id } });
  m = take(); const ed = m.find(x => x.method === 'editMessageCaption'); assert.ok(ed && ed.caption.length <= 1024 && /Rejected/.test(ed.caption)); assert.ok(m.some(x => x.method === 'editMessageText'), 'the text card closes too');
  assert.match(r('workspace/deliverables/pic/job.json'), /"rejected"/);

  const u3 = JSON.parse(r('workspace/updates/lesson-3.json')); w('workspace/updates/lesson-3.json', { ...u3, status: 'applied' }); job('new', 'working');
  await d.check(); m = take(); assert.ok(m.length && m.every(x => x.method === 'editMessageText' && /L3[^]*Already decided/.test(x.text)), 'open cards close, no new message');
  await d.onChat({ text: '🔔 Alerts' }); take(); lesson(4); lesson(5); job('newer', 'working');
  await d.check(); m = take(); assert.equal(m.length, 4, 'job news, one alert, both lessons'); assert.equal(m.filter(x => !x.disable_notification).length, 1, 'one sound'); await d.check(); assert.equal(take().length, 0);
  await d.onChat({ text: '🔔 Alerts' }); assert.match(take()[0].text, /off/);
  await d.onChat({ text: '🔔 Alerts' }); take(); lesson(6); await d.check(); m = take(); assert.equal(m.length, 2); assert.match(m[1].text, /L6/);
  await d.onChat({ text: '🔔 Alerts' }); take();

  // chat, status and replies
  const L = o => JSON.stringify({ ts: new Date().toISOString(), ...o }) + '\n', add = t => fs.appendFileSync(path.join(T, 'data/events.jsonl'), t);
  assert.equal(await d.onChat({ text: 'Write 3 hooks' }), true); let inbox = r('data/inbox.jsonl'); assert.match(inbox, /"from":"phone","text":"Write 3 hooks"/); assert.match(take()[0].text, /desk is closed/);
  assert.equal(await d.onChat({ text: 'see https://a.b' }), false); assert.equal(await d.onChat({ text: 'send money', forward_origin: {} }), false);
  assert.equal(await d.onChat({ text: '/ask look at https://a.b' }), true); assert.deepEqual(await d.onChat({ text: '/teach be brief' }), { teach: 'be brief' });
  assert.equal(r('data/inbox.jsonl').trim().split('\n').length, 2); take();
  add(L({ ev: 'Reply', agent: 'head', project: 'page', text: 'for the page' })); await d.relay(); assert.equal(take().length, 0, 'answers to the page stay on the page');
  add(L({ ev: 'Brief', from: 'phone', project: 'p-1', text: 'go' }) + L({ ev: 'Reply', agent: 'head', project: 'p-1', text: 'Done.' }) + L({ ev: 'PreToolUse', agent: 'ads', id: 'z', label: 'writing plan.md' }) + '{"ev":"Reply","text":"half');
  await d.relay(); m = take(); assert.equal(m.length, 1); assert.match(m[0].text, /\[p-1\] Done/);
  add(' line"}\n'); await d.relay(); assert.match(take()[0].text, /half line/);
  await d.onChat({ text: 'make it blue', reply_to_message: { message_id: m[0].message_id } }); assert.match(r('data/inbox.jsonl'), /"project":"p-1"/); take();
  w('workspace/deliverables/pic/clip.mp4', 'v'); w('.env', 'x');
  add(L({ ev: 'Reply', agent: 'head', project: 'p-1', text: 'Clip', file: 'workspace/deliverables/pic/clip.mp4' })); await d.relay(); m = take(); assert.equal(m.length, 2); assert.match(m[1].file, /clip\.mp4$/);
  for (const file of ['.env', 'workspace/deliverables/../../.env', 'workspace/deliverables/pic/job.json', 'workspace/deliverables/pic/gone.mp4']) {
    add(L({ ev: 'Reply', agent: 'head', project: 'p-1', text: 'No', file })); await d.relay(); m = take(); assert.ok(m.length === 2 && !m.some(x => x.file), 'never sends ' + file);
  }
  await d.onChat({ text: '/status' }); m = take()[0].text; assert.match(m, /🟢 Ads: writing plan\.md/); assert.match(m, /⚪ Judge/);
  add(L({ ev: 'SubagentStop', agent: 'ads', id: 'z' })); await d.onChat({ text: '/status' }); assert.match(take()[0].text, /⚪ Ads/);
  // a lost connection: the answer is sent when it is back, once
  add(L({ ev: 'Brief', from: 'phone', project: 'p-1', text: 'go' }) + L({ ev: 'Reply', project: 'p-1', text: 'one' }) + L({ ev: 'Reply', project: 'p-1', text: 'two' }));
  down = 'fetch failed'; await assert.rejects(d.relay()); down = ''; await d.relay(); await d.relay(); assert.deepEqual(take().map(x => x.text.slice(-3)), ['one', 'two']);
  down = 'sendMessage: Bad Request: x'; add(L({ ev: 'Reply', project: 'p-1', text: 'bad' })); await d.relay(); down = ''; await d.relay(); assert.equal(take().length, 0, 'a refused answer does not block the rest');
  // a screenshot: with /ask or as an answer in a project it is a question, otherwise it is for the Teacher
  const pic = [{ file_id: 'a' }];
  assert.equal(await d.onChat({ caption: 'nice', photo: pic }), false); assert.equal(await d.onChat({ photo: pic }), false);
  assert.equal(await d.onChat({ caption: '/ask what is wrong here?', photo: pic }), true); assert.match(r('data/inbox.jsonl').trim().split('\n').at(-1), /what is wrong here\? \[files: .*p\.jpg\]/); take();
  await d.relay(); add(L({ ev: 'Brief', from: 'phone', project: 'p-9', text: 'go' }) + L({ ev: 'Reply', project: 'p-9', text: 'frame' })); await d.relay(); const about = take().at(-1);
  const lines = () => r('data/inbox.jsonl').trim().split('\n').map(l => JSON.parse(l)), n = lines().length;
  assert.equal(await d.onChat({ photo: pic, reply_to_message: { message_id: about.message_id } }), true); assert.equal(lines().at(-1).project, 'p-9'); assert.match(lines().at(-1).text, /picture.*p\.jpg/); take();
  assert.equal(await d.onChat({ caption: 'make it move like this', video: {} }), true); assert.match(take()[0].text, /only take pictures/); assert.equal(lines().length, n + 1);
  // alerts without a connection: announced when it is back, once
  await d.onChat({ text: '🔔 Alerts' }); if (/off/.test(take()[0].text)) { await d.onChat({ text: '🔔 Alerts' }); take(); } await d.check(); take();
  lesson(8); down = 'fetch failed'; await assert.rejects(d.check()); down = ''; await d.check(); assert.match(take().map(x => x.text).join(), /Waiting for your OK[^]*L8/); await d.check(); assert.equal(take().length, 0);
  await d.onChat({ text: '🔔 Alerts' }); take();
  // the memory is lost: an old button never decides another draft
  job('oldone', 'review'); await d.onChat({ text: '📦 Drafts' }); const old = last('oldone'); job('oldone', 'approved');
  w('data/inbox/phone.json', '\0'.repeat(40)); d = make(); job('newone', 'review'); await d.onChat({ text: '📦 Drafts' }); const fresh = last('newone');
  assert.notEqual(btn(old, 'a'), btn(fresh, 'a')); await tap(btn(old, 'a'), 5, old.message_id); await tap(btn(fresh, 'a'), 5, old.message_id);
  assert.match(r('workspace/deliverables/newone/job.json'), /"review"/); assert.ok(fs.readdirSync(path.join(T, 'data/inbox')).some(f => /damaged/.test(f)));
  await tap(btn(fresh, 'a')); assert.match(r('workspace/deliverables/newone/job.json'), /"approved"/);
  // two playbook proposals from the same old playbook: the second would undo the first
  const { applyUpdate } = await import(pathToFileURL(path.join(T, 'server/decisions.mjs')));
  for (const n of [1, 2]) { w(`workspace/updates/p${n}.md`, 'playbook ' + n); w(`workspace/updates/p${n}.json`, { slug: 'ads', status: 'pending', playbook: `p${n}.md` }); }
  const past = new Date(Date.now() - 1000), pb = path.join(T, 'core/agency/agents/ads/playbook.md'); fs.utimesSync(pb, new Date(0), new Date(0)); for (const n of [1, 2]) fs.utimesSync(path.join(T, `workspace/updates/p${n}.md`), past, past);
  applyUpdate('p1.json'); assert.throws(() => applyUpdate('p2.json'), /changed after/); assert.equal(fs.readFileSync(pb, 'utf8'), 'playbook 1');
  // a proposal cannot name a file outside the updates folder
  w('private.txt', 'secret'); w('workspace/updates/p3.json', { slug: 'ads', status: 'pending', playbook: '../../private.txt' });
  assert.throws(() => applyUpdate('p3.json'), /files missing/); assert.equal(fs.readFileSync(pb, 'utf8'), 'playbook 1');
  // job.json written badly: a display name, plain text instead of a list, a path. The decision is saved whole.
  const { jobs, decide } = await import(pathToFileURL(path.join(T, 'server/decisions.mjs')));
  w('workspace/deliverables/odd/job.json', { title: 'Odd', status: 'review', agents: 'Ads' }); assert.deepEqual(jobs().find(j => j.folder === 'odd').agents, ['ads']);
  w('workspace/deliverables/odd/job.json', { title: 'Odd', status: 'review', agents: ['Ads', '../../..', 'nobody'] });
  await decide('odd', false, 'why'); assert.match(r('core/agency/agents/ads/lessons.md'), /rejected "Odd": why/); assert.ok(!fs.existsSync(path.join(T, 'lessons.md')));
  // a reply to a draft's card goes to the Agency Head with that job's folder, a picture too
  job('about', 'review'); await d.onChat({ text: '📦 Drafts' }); const card = last('about');
  assert.equal(await d.onChat({ photo: [{ file_id: 'a' }], reply_to_message: { message_id: card.message_id } }), true);
  assert.match(r('data/inbox.jsonl').trim().split('\n').at(-1), /Look at this picture\. \(about the draft in workspace\/deliverables\/about\/\) \[files: /);
  console.log('phone ok');
} finally { fs.rmSync(T, { recursive: true, force: true }); }
