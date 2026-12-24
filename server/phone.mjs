// Phone side of the office: sends new lessons, reviews and job updates to the owner's Telegram chat and takes the
// owner's Approve / Reject taps. Decisions run the same code as the office page (decisions.mjs); nothing is sent or posted.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobs, decide, updates, applyUpdate, rejectUpdate, roster, safeName, DELIV, UPDATES } from './decisions.mjs';
import { picture } from './preview.mjs';
import { saveJson, loadJson } from './safe-file.mjs';
import { view as leadView } from './crm.mjs';
import { view as todoView } from './todo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE = path.join(ROOT, 'data', 'inbox', 'phone.json');
const EVENTS = path.join(ROOT, 'data', 'events.jsonl'), INBOX = path.join(ROOT, 'data', 'inbox.jsonl'), ALIVE = path.join(ROOT, 'data', 'desk-alive');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return d; } };
const parse = t => t.split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
function slice(file, from, to) { const fd = fs.openSync(file, 'r'), b = Buffer.alloc(to - from); fs.readSync(fd, b, 0, b.length, from); fs.closeSync(fd); return b; }
const deskOn = () => { try { return Date.now() - Date.parse(fs.readFileSync(ALIVE, 'utf8')) < 180000; } catch { return false; } };
const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const score = v => v ?? '–';

export function lessonText(u, name) {
  return cut(u.kind === 'lesson'
    ? `🎓 Lesson for ${name}\n${u.title}\n\n${u.summary}\n\nWhy: ${u.why || '–'}\nProof: ${u.grade} · exam score ${score(u.exam_before)} to ${score(u.exam_after)}${u.source ? `\nFrom: ${u.source}` : ''}`
    : `📘 Playbook change for ${name}\n\n${u.summary || ''}\n\nExam score ${score(u.exam_before)} to ${score(u.exam_after)}`, 3500);
}
const CAPTION = 1024;                                             // Telegram's limit for text under a picture
export const jobText = (j, names, max = 3500) => `📦 Ready for your review\n${cut(j.title, 150)}\n\n${cut(j.about || j.brief, max - 400)}\n\nBy: ${cut(names, 150)} · score ${score(j.score)}`;
const jobNews = j => cut(`${j.status === 'working' ? '🛠 Started' : `ℹ️ ${j.status}`}: ${j.title}${j.note ? `\n${j.note}` : ''}`, 1000);
const drafts = j => j.files.filter(f => safeName(f) && !/^(review|score|grade|judge)[-.]/i.test(f));
// A file the desk sends to the phone (tools/reply.mjs --file): only clips and pictures from the deliverables folder.
export function sendable(file) {
  const f = fs.realpathSync(path.resolve(ROOT, file));
  if (!f.startsWith(fs.realpathSync(DELIV) + path.sep) || !/\.(mp4|png|jpe?g)$/i.test(f)) throw new Error('only an mp4, png or jpg inside workspace/deliverables');
  if (fs.statSync(f).size > 50e6) throw new Error('over 50 MB, the most a Telegram bot can send');
  return f;
}
const isText = f => /\.(md|txt|csv)$/i.test(f), isImage = f => /\.(png|jpe?g)$/i.test(f);

// Who is doing what, from the activity log the office page also uses. Costs no Claude usage.
export function agentStates(events, now = Date.now()) {
  const last = {}, out = {};
  for (const e of events) if (/^(Pre|Post)ToolUse$|^Subagent|^Stop$|^UserPromptSubmit$/.test(e.ev)) last[`${e.agent}|${e.agent === 'head' ? e.session : e.id}`] = { ...last[`${e.agent}|${e.agent === 'head' ? e.session : e.id}`], ...e };
  for (const e of Object.values(last)) {
    const at = Date.parse(e.ts), working = !/Stop$/.test(e.ev) && now - at < 10 * 60000, o = out[e.agent];
    if (!o || working > o.working || (working === o.working && at > o.at)) out[e.agent] = { working, at, label: e.label || 'thinking' };
  }
  return out;
}
const ago = ms => ms < 60000 ? 'now' : ms < 3600000 ? `${Math.round(ms / 60000)} min ago` : ms < 86400000 ? `${Math.round(ms / 3600000)} h ago` : `${Math.round(ms / 86400000)} d ago`;
export function statusText() {
  const size = fs.existsSync(EVENTS) ? fs.statSync(EVENTS).size : 0;
  const st = agentStates(size ? parse(slice(EVENTS, Math.max(0, size - 1500000), size).toString('utf8')) : []), now = Date.now();
  const team = [{ slug: 'head', name: 'Agency Head' }, ...roster().agents.filter(a => a.status === 'active')];
  const busy = team.filter(a => st[a.slug]?.working), free = team.filter(a => !st[a.slug]?.working), js = jobs();
  const line = a => `⚪ ${a.name}${st[a.slug] ? ` · last active ${ago(now - st[a.slug].at)}` : ''}`;
  const review = js.filter(j => j.status === 'review').length, less = updates().length, running = js.filter(j => j.status === 'working');
  const use = readJson('data/usage.json', {}), week = use.windows?.find(w => /weekly/i.test(w.label));
  return cut(['🏢 Agency status', '', busy.length ? 'Working now' : 'Nobody is working right now.', ...busy.map(a => `🟢 ${a.name}: ${st[a.slug].label}`), '', 'Free', ...free.map(line), '',
    ...(running.length ? [`Jobs in progress: ${running.map(j => j.title).join('; ')}`] : []),
    `Waiting for you: ${review} drafts, ${less} lessons`, `Office desk (chat): ${deskOn() ? 'open' : 'closed'}`,
    ...(week ? [`Weekly usage: ${week.percentUsed}% (checked ${ago(now - Date.parse(use.at))})`] : [])].join('\n'), 4000);
}
// What waits today, counted in code: no Claude usage. The Notion parts are left out when it is not set up.
export async function daily() {
  const n = (count, one, many) => count ? `${count} ${count === 1 ? one : many}` : '';
  const count = async f => { try { return await f(); } catch { return 0; } };
  const leads = await count(async () => (await leadView()).leads.filter(l => l.hint.acts.length && l.hint.due !== null && l.hint.due <= 0).length);
  const tasks = await count(async () => (await todoView()).tasks.filter(t => t.group === 'now').length);
  return [n(jobs().filter(j => j.status === 'review').length, 'draft to approve', 'drafts to approve'), n(leads, 'lead to follow up today', 'leads to follow up today'),
    n(tasks, 'task due', 'tasks due'), n(updates().length, 'lesson waiting', 'lessons waiting')].filter(Boolean).join(', ');
}
export const HELP = `Talk to your agency here.

The bot stays quiet: once a day it says what waits for you, otherwise it only answers. Use the menu buttons:
📊 Status: who is working and on what
🎓 Lessons and 📦 Drafts: show everything that waits for your OK
🔔 Alerts: on = new lessons and drafts arrive by themselves

Type a message: it goes to the Agency Head, who answers here and hands work to the agents.
/ask: the same as typing, for messages with a link or a screenshot, for example "/ask review https://..."
/teach: save an idea for the Teacher, for example "/teach short headlines work better"

Links, screenshots and forwarded messages without a command go to the Teacher.
To continue one project, or ask about one draft, reply to its message.`;

const MENU = { reply_markup: { keyboard: [['📊 Status', '🎓 Lessons'], ['📦 Drafts', '🔔 Alerts']].map(r => r.map(text => ({ text }))), resize_keyboard: true, is_persistent: true } };

export function phone({ tg, sendPhoto, savePhoto, owner, log }) {
  const state = loadJson(STATE, null, kept => log('phone.json was damaged; starting fresh. The old file is kept as', path.basename(kept)));
  const s = state || { cards: {}, jobs: Object.fromEntries(jobs().filter(j => j.status !== 'review').map(j => [j.folder, j.status])) };   // first run: no news about old jobs
  if (!(s.next > 1e12)) s.next = Date.now();             // never reuse a card number: old buttons stay in the chat after the memory is lost
  s.threads ||= {}; s.via ||= {}; s.alerts ??= false;   // quiet unless the owner turns alerts on
  s.seen ??= fs.existsSync(EVENTS) ? fs.statSync(EVENTS).size : 0;
  const save = () => saveJson(STATE, s);
  const name = slug => roster().agents.find(a => a.slug === slug)?.name || slug;
  const say = (text, extra = {}) => tg('sendMessage', { chat_id: owner, text, link_preview_options: { is_disabled: true }, ...extra }, 15000);
  const open = () => Object.values(s.cards).filter(c => !c.done);

  async function card(kind, ref, text, title, canRead, pic) {
    const id = s.next++;
    const row = [{ text: '✅ Approve', callback_data: `a:${id}` }, { text: '❌ Reject', callback_data: `r:${id}` }];
    const reply_markup = { inline_keyboard: canRead ? [[{ text: '📄 Read it', callback_data: `d:${id}` }], row] : [row] };
    let m; if (pic) try { m = await sendPhoto(pic, text, reply_markup); } catch (e) { log('card picture failed, sending text:', e.message); }
    const photo = Boolean(m); m ||= await say(text, { disable_notification: true, reply_markup });
    s.cards[id] = { kind, ref, title, text, photo, msg: m.message_id }; save();
  }
  const jobCard = j => { const pic = picture(j.folder); return card('job', j.folder, jobText(j, (j.agents || []).map(name).join(', '), pic ? CAPTION : 3500), j.title, drafts(j).length > 0, pic); };
  const updateCard = u => card('update', u.file, lessonText(u, name(u.slug)), u.title || `${name(u.slug)} playbook change`, u.kind !== 'lesson' && safeName(u.playbook));
  const waiting = kind => kind === 'job' ? jobs().filter(j => j.status === 'review') : updates();
  // Every waiting lesson or draft at once, one card each.
  async function showAll(kind, items = waiting(kind)) {
    if (!items.length) return say(`No ${kind === 'job' ? 'drafts' : 'lessons'} waiting. All done.`, MENU);
    for (const x of items) await (kind === 'job' ? jobCard(x) : updateCard(x));
  }
  const doneNote = async kind => { if (!waiting(kind).length) await showAll(kind); };   // says "All done" after the last decision
  async function close(c, label) {
    c.done = label; save();
    const end = `\n\n${cut(label, 600)}`, where = { chat_id: owner, message_id: c.msg };
    await (c.photo ? tg('editMessageCaption', { ...where, caption: cut(c.text, CAPTION - end.length) + end }, 15000)
      : tg('editMessageText', { ...where, text: c.text + end, link_preview_options: { is_disabled: true } }, 15000)).catch(e => log('card edit failed:', e.message));
  }

  // Answers the Agency Head writes with tools/reply.mjs, from the desk or a project session.
  let part = 0;                                              // parts of the current answer already sent, so a retry does not repeat them
  async function pass(e) {
    const t = `${e.ev === 'Reply' ? '💬' : '⏳'} ${e.project ? `[${e.project}] ` : ''}${e.text}`;
    for (; part * 4000 < t.length; part++) {
      const m = await say(t.slice(part * 4000, (part + 1) * 4000), { disable_notification: e.ev !== 'Reply' });
      if (e.project) { s.threads[m.message_id] = e.project; save(); }
    }
    if (e.file) try { await sendPhoto(sendable(e.file), path.basename(e.file)); }
    catch (err) { log('file failed:', err.message); await say(`The file ${path.basename(e.file)} could not be sent here. It is in the office page.`); }
  }
  async function relay() {
    const size = fs.existsSync(EVENTS) ? fs.statSync(EVENTS).size : 0;
    if (size < s.seen) s.seen = 0;
    if (size === s.seen) return;
    const b = slice(EVENTS, s.seen, size);
    for (let from = 0, nl; (nl = b.indexOf(10, from)) >= 0; from = nl + 1) {            // whole lines only
      const [e] = parse(b.subarray(from, nl).toString('utf8').replace(/^\0+/, ''));
      if (e?.ev === 'Brief') s.via[e.project || ''] = e.from === 'phone' ? 'phone' : 'page';   // quiet: only answers to what was asked from the phone
      const wanted = e?.text && (e.ev === 'Reply' || (e.ev === 'DeskStatus' && s.alerts)) && (s.alerts || s.via[e.project || ''] === 'phone');
      if (wanted) try { await pass(e); }
      catch (err) {
        if (!/Bad Request|Forbidden/i.test(err.message)) { save(); throw err; }           // no network: this answer is tried again
        log('answer skipped, Telegram refused it:', err.message);
      }
      part = 0; s.seen += nl + 1 - from; if (wanted) save();
    }
    save();
  }

  // Text the owner types. Returns true when handled here, or {teach} when it is a note for the Teacher.
  async function onChat(m) {
    const text = String(m?.text || m?.caption || '').trim(), photo = m?.photo?.at(-1), [, cmd = '', rest = ''] = /^\/(\w+)(?:@\w+)?\s*([\s\S]*)$/.exec(text) || [];
    if (m.forward_origin || m.forward_date) return false;                               // forwarded text is somebody else's words: never an instruction
    const to = m.reply_to_message?.message_id, project = s.threads[to] || '';
    const job = to && Object.values(s.cards).find(c => c.kind === 'job' && c.msg === to)?.ref;   // a reply to a draft's card
    if (!text && !(photo && (project || job))) return false;
    if (photo && cmd !== 'ask' && !project && !job) return false;                       // a plain screenshot is for the Teacher
    if (['start', 'help', 'menu'].includes(cmd)) { await say(HELP, MENU); return true; }
    if (text === '🎓 Lessons') { await showAll('update'); return true; }
    if (text === '📦 Drafts') { await showAll('job'); return true; }
    if (text === '🔔 Alerts') {
      s.alerts = !s.alerts; if (s.alerts) s.told = []; save();                           // turned on: also announce what already waits
      await say(s.alerts ? '🔔 Alerts are on. New lessons and drafts arrive together with one sound, plus short job news.' : '🔕 Alerts are off. The bot only answers you.', MENU); return true;
    }
    if (cmd === 'status' || text === '📊 Status') { const today = await daily(); await say(statusText() + (today ? `\n\nToday: ${today}` : '')); return true; }
    if (cmd === 'teach') { if (rest) return { teach: rest }; await say('Write the idea after /teach.'); return true; }
    if (cmd !== 'ask' && !project && !job && /https?:\/\//i.test(text)) return false;   // a shared link is for the Teacher
    if (m.caption && !photo) { await say('I can only take pictures here, so I passed nothing on. Drop this file in the office page.'); return true; }
    const brief = (cmd === 'ask' ? rest : text) || (photo ? 'Look at this picture.' : '');
    if (!brief) { await say('Write your message after /ask.'); return true; }
    const msg = { id: Date.now().toString(36), ts: new Date().toISOString(), to: 'head', project, from: 'phone', text: brief.slice(0, 8000) };
    const shown = msg.text + (photo ? ' (with a picture)' : '');
    if (job) msg.text += ` (about the draft in workspace/deliverables/${job}/)`;
    if (photo) try { msg.text += ` [files: ${path.join(ROOT, await savePhoto(photo))}]`; }
    catch (e) { log('photo failed:', e.message); await say('The picture did not arrive, so I passed nothing on. Please send it again.'); return true; }
    fs.appendFileSync(INBOX, JSON.stringify(msg) + '\n');
    fs.appendFileSync(EVENTS, JSON.stringify({ ts: msg.ts, ev: 'Brief', agent: 'you', from: 'phone', to: 'head', project, id: msg.id, text: shown }) + '\n');
    await say(deskOn() ? '📨 Passed to the Agency Head.' : '📨 Saved. The Office desk is closed on the PC, so the answer comes when it opens.', { disable_notification: true });
    return true;
  }

  async function check() {
    const day = new Date().toLocaleDateString('en-CA');
    if (s.day !== day) {                                       // once a day, when the PC is on
      const today = await daily();
      if (today) await say(`Today: ${today}`, MENU);
      s.day = day; save();                                     // only now: without a connection the next check tries again
    }
    const ups = updates(), js = jobs(), known = new Set(open().map(c => c.ref));
    // decided on the PC: close the card here too
    for (const c of open()) {
      if (c.kind === 'job' ? js.find(j => j.folder === c.ref)?.status !== 'review' : !ups.some(u => u.file === c.ref)) await close(c, 'Already decided.');
    }
    const fresh = ups.filter(u => !known.has(u.file)), review = js.filter(j => j.status === 'review' && !known.has(j.folder));
    for (const j of js) if (j.status !== 'unreadable' && s.jobs[j.folder] !== j.status) {
      if (s.alerts && !['review', 'approved', 'rejected'].includes(j.status)) await say(jobNews(j), { disable_notification: true });
      s.jobs[j.folder] = j.status; save();
    }
    // Alerts on: one sound per batch, then all its cards silently. Off: nothing; the menu shows what waits.
    const all = [...fresh.map(u => u.file), ...review.map(j => j.folder)], isNew = all.some(x => !(s.told || []).includes(x));
    const note = () => { s.told = all; save(); };
    if (!s.alerts || !isNew) { if (isNew || all.length !== (s.told || []).length) note(); }
    else {
      await say(`🔔 Waiting for your OK: ${fresh.length} lessons, ${review.length} drafts.`, MENU);
      note();                                                  // only now: without a connection the next check tries again
      if (fresh.length) await showAll('update', fresh);
      if (review.length) await showAll('job', review);
    }
  }

  async function apply(c, approved, reason = '') {
    c.done = 'Saving…';                                        // keeps check() and a second tap away while Notion answers
    let notion = '';
    try {
      if (c.kind === 'job') notion = (await decide(c.ref, approved, reason)).notion;
      else if (approved) applyUpdate(c.ref); else rejectUpdate(c.ref, reason);
    } catch (e) { delete c.done; throw e; }
    const label = approved ? '✅ Approved' : `❌ Rejected${reason ? `: ${reason}` : ''}`, failed = /^failed/.test(notion);
    if (failed) log('Notion was not updated:', notion);
    await close(c, failed ? `${label}\nNotion was not updated: untick "Needs my review" there.` : label);
    for (const o of open()) if (o.ref === c.ref) await close(o, label);                 // the same item opened twice
    log(`phone: ${approved ? 'approved' : 'rejected'} ${c.ref}`);
  }

  async function read(c) {
    const dir = c.kind === 'job' ? path.join(DELIV, c.ref) : UPDATES;
    const files = c.kind === 'job' ? drafts(jobs().find(j => j.folder === c.ref) || { files: [] }) : [JSON.parse(fs.readFileSync(path.join(UPDATES, c.ref), 'utf8')).playbook].filter(safeName);
    for (const f of files.slice(0, 8)) {
      if (isImage(f)) { await sendPhoto(path.join(dir, f), f); continue; }
      if (!isText(f)) { await say(`${f}: open this one in the office page.`); continue; }
      const t = fs.readFileSync(path.join(dir, f), 'utf8');
      for (let i = 0; i < Math.min(t.length, 16000); i += 4000) await say((i ? '' : `📄 ${f}\n\n`) + t.slice(i, i + 4000));
      if (t.length > 16000) await say(`${f} is longer than this. Read the rest in the office page.`);
    }
    if (files.length > 8) await say(`${files.length - 8} more files are in the office page.`);
  }

  // A tap on a button. Only the owner, only in the private chat.
  async function onTap(q) {
    if (String(q.from?.id) !== String(owner) || q.message?.chat?.type !== 'private') { log(`ignored a tap from id ${q.from?.id}`); return; }
    const toast = text => tg('answerCallbackQuery', { callback_query_id: q.id, ...(text && { text }) }, 15000).catch(() => {});   // expires after a while; the decision still counts
    const [, act, id] = /^([ardl]):(\d+)$/.exec(q.data || '') || [], c = s.cards[id];
    if (!c || c.msg !== q.message.message_id) return toast('This card is too old. Open the menu for a new one.');   // the number alone could mean another draft
    if (act === 'd') { await toast(); return read(c); }
    if (act === 'l') { return toast('Kept for later'); }                                   // cards sent before 2026-12-19 evening
    if (c.done) return toast(c.done);
    try {
      if (act === 'a') { await apply(c, true); await toast('Approved'); return doneNote(c.kind); }
      await toast();
      const m = await say(`Why reject "${cut(c.title, 150)}"?\nReply with the reason so the agent learns from it, or send - for no reason.`, { reply_markup: { force_reply: true } });
      c.ask = m.message_id; save();
    } catch (e) {
      log('decision failed:', e.message);
      await say(`That did not work: ${cut(e.message, 200)}. Nothing was changed, or it was already decided.`);
    }
  }

  // The owner's reply to "Why reject ...?". Returns true when the message was that reply, so it is not saved as a note.
  async function onReply(m) {
    const ask = m?.reply_to_message?.message_id, c = ask && Object.values(s.cards).find(x => x.ask === ask);
    if (!c) return false;
    if (c.done) { await say(`Already decided. ${c.done}`); return true; }
    const why = String(m.text || '').replace(/\s+/g, ' ').trim();
    if (!why) { await say('Please reply with text, or - for no reason.'); return true; }
    try { await apply(c, false, why === '-' ? '' : why.slice(0, 500)); await doneNote(c.kind); }
    catch (e) { log('decision failed:', e.message); await say(`That did not work: ${cut(e.message, 200)}`); }
    return true;
  }
  return { check, relay, onTap, onReply, onChat };
}
