// Long-polls the owner's Telegram bot and saves shared X posts to data/inbox/. Outbound requests only; nothing public.
// Run: npm run telegram   (reads TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_ID from .env)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {phone} from './phone.mjs';
import {beating, saveJson} from './safe-file.mjs';
import {extractPostUrls, classify, fetchPost, isCutOff} from '../core/intake/telegram.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INBOX = path.join(ROOT, 'data', 'inbox');
const MEDIA = path.join(INBOX, 'media');
const POSTS = path.join(INBOX, 'posts.jsonl');
const OFFSET = path.join(INBOX, 'telegram.offset');
const TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim();
const OWNER = process.env.TELEGRAM_OWNER_ID?.trim();

if (!TOKEN) { console.error('TELEGRAM_BOT_TOKEN is not set in .env (see .env.example).'); process.exit(1); }
fs.mkdirSync(MEDIA, {recursive: true});
// One bot at a time (two would fight over the messages). The office page shows it is on from this file.
const BEAT = path.join(ROOT, 'data', 'phone-bot.json');
if (beating(BEAT)) { console.error('The phone bot is already running. npm run stop ends it.'); process.exit(1); }
const beat = () => saveJson(BEAT, {pid: process.pid, at: new Date().toISOString()});
beat(); setInterval(beat, 20000);
process.on('SIGINT', () => { fs.rmSync(BEAT, {force: true}); process.exit(); });

const TG = process.env.TELEGRAM_TEST_API || 'https://api.telegram.org'; // TELEGRAM_TEST_API: tests only, points at a mock. Leave it unset.
const API = `${TG}/bot${TOKEN}`;
const scrub = s => String(s).replaceAll(TOKEN, '***'); // the token must never reach a log
const log = (...a) => console.log(new Date().toISOString(), ...a.map(scrub));

async function tg(method, params = {}, timeoutMs = 70000) {
  const r = await fetch(`${API}/${method}`, {method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify(params), signal: AbortSignal.timeout(timeoutMs)});
  const j = await r.json().catch(() => ({ok: false, description: `HTTP ${r.status}`}));
  const wait = j.parameters?.retry_after;                       // too many messages at once: Telegram says how long to wait
  if (wait && wait <= 60) { await new Promise(r => setTimeout(r, wait * 1000 + 500)); return tg(method, params, timeoutMs); }
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}
const reply = (chat_id, text, reply_to) => tg('sendMessage', {chat_id, text, disable_notification: true, ...(reply_to && {reply_parameters: {message_id: reply_to, allow_sending_without_reply: true}})}, 15000);

async function savePhoto(photo) {
  const f = await tg('getFile', {file_id: photo.file_id}, 15000);
  const ext = path.extname(f.file_path || '') || '.jpg';
  const dest = path.join(MEDIA, `${photo.file_unique_id}${ext}`);
  const r = await fetch(`${TG}/file/bot${TOKEN}/${f.file_path}`, {signal: AbortSignal.timeout(30000)});
  if (!r.ok) throw new Error(`photo download ${r.status}`);
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
  return path.relative(ROOT, dest).replaceAll('\\', '/');
}

// A card (buttons given) shows the picture in the chat; an mp4 plays there; the rest goes as a file, because Telegram shrinks photos.
async function sendPhoto(file, caption, buttons) {
  const video = /\.mp4$/i.test(file), [method, field] = buttons ? ['sendPhoto', 'photo'] : video ? ['sendVideo', 'video'] : ['sendDocument', 'document'];
  const f = new FormData(); f.set('chat_id', OWNER); f.set('caption', caption); f.set(field, new Blob([fs.readFileSync(file)]), path.basename(file));
  if (buttons) { f.set('reply_markup', JSON.stringify(buttons)); f.set('disable_notification', 'true'); }
  const j = await (await fetch(`${API}/${method}`, {method: 'POST', body: f, signal: AbortSignal.timeout(video ? 300000 : 60000)})).json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}
const desk = OWNER ? phone({tg, sendPhoto, savePhoto, owner: OWNER, log}) : null;

async function handle(update) {
  if (update.callback_query) { await desk?.onTap(update.callback_query); return; }
  const c = classify(update, OWNER);
  if (c.kind === 'pair') {
    log(`pairing: message from id ${c.from}; put TELEGRAM_OWNER_ID=${c.from} in .env and restart`);
    await reply(c.chatId, `Your Telegram id is ${c.from}. Put TELEGRAM_OWNER_ID=${c.from} in .env and restart. Nothing is saved until then.`);
    return;
  }
  if (c.kind === 'ignore') { log(`ignored a message from id ${c.from}`); return; }
  if (c.kind !== 'owner') return;
  if (await desk?.onReply(update.message)) return;
  const said = await desk?.onChat(update.message);
  if (said === true) return;
  if (said?.teach) { c.text = said.teach; c.urls = extractPostUrls(said.teach); }

  const base = {received: new Date().toISOString(), telegram_message_id: c.messageId, shared_at: new Date(c.date * 1000).toISOString(), note: c.text};
  const items = [], failed = [];
  for (const url of c.urls) {
    try { items.push({...base, source: 'x', ...(await fetchPost(url))}); }
    catch (e) { failed.push(url); items.push({...base, source: 'x', url, text: '', error: e.message}); }
  }
  if (c.photo) {
    try { items.push({...base, source: 'screenshot', image: await savePhoto(c.photo), ...((c.about || c.urls[0]) && {about: c.about || c.urls[0]})}); }
    catch (e) { failed.push('screenshot'); log('photo failed:', e.message); }
  }
  if (!items.length && c.text.trim()) items.push({...base, source: 'note'}); // plain text the owner typed
  if (!items.length) { await reply(c.chatId, 'Nothing to save: send an X post link, a screenshot or text.', c.messageId); return; }

  fs.appendFileSync(POSTS, '\n' + items.map(i => JSON.stringify(i)).join('\n') + '\n');   // starts on a new line: a freeze can leave half a line without an end
  const ok = items.filter(i => !i.error).length;
  log(`saved ${ok}/${items.length}`, failed.length ? `failed: ${failed.join(', ')}` : '');
  const cutUrls = items.filter(i => i.source === 'x' && isCutOff(i.text)).map(i => i.url).join(' '); // the link in our reply ties the screenshots to the post
  const cut = cutUrls ? cutUrls.split(' ').length : 0;
  const cutNote = cut && !c.photo ? `\n⚠ ${cut === 1 && items.length === 1 ? 'This post is' : `${cut} of these posts ${cut === 1 ? 'is' : 'are'}`} cut off: X only shares the first lines of long posts. Reply to this message with screenshots of the full text (${cutUrls}) so the Teacher can study all of it.` : '';
  await reply(c.chatId, (failed.length
    ? `Saved ${ok}. Could not read: ${failed.join(', ')} (deleted, private or protected post?). A screenshot works instead.`
    : `✓ Saved ${ok} ${ok === 1 ? 'item' : 'items'}.`) + cutNote, c.messageId);
}

let offset = fs.existsSync(OFFSET) ? Number(fs.readFileSync(OFFSET, 'utf8')) || 0 : 0;
let backoff = 1000;
let me;
while (!me) {
  try { me = await tg('getMe', {}, 15000); }
  catch (e) {
    if (/Unauthorized|Not Found/i.test(e.message)) { console.error(scrub(e.message)); process.exit(1); } // wrong token: retrying cannot help
    log('not online yet:', e.message, `retry in ${backoff / 1000}s`); // started at login, before the network is up
    await new Promise(r => setTimeout(r, backoff));
    backoff = Math.min(backoff * 2, 60000);
  }
}
log(`listening as @${me.username}${OWNER ? '' : ' (pairing mode: TELEGRAM_OWNER_ID not set)'}`);
tg('setMyCommands', {commands: [{command: 'menu', description: 'Show the menu buttons'}, {command: 'status', description: 'Who is working and on what'}, {command: 'ask', description: 'Give the agency a task or question'},
  {command: 'teach', description: 'Save an idea for the Teacher'}, {command: 'help', description: 'How this works'}]}, 15000).catch(e => log('menu failed:', e.message));
(async () => {
  let down = false;
  for (;;) {
    try { await desk?.relay(); down = false; } catch (e) { if (!down) log('relay failed, trying again until it works:', e.message); down = true; }
    await new Promise(r => setTimeout(r, down ? 10000 : 2000));
  }
})();
// New lessons, drafts and job news go to the phone every 20 seconds, beside the long poll.
(async () => {
  for (;;) {
    try { await desk?.check(); } catch (e) { log('phone update failed:', e.message); }
    await new Promise(r => setTimeout(r, 20000));
  }
})();
for (;;) {
  try {
    const updates = await tg('getUpdates', {offset, timeout: 50, allowed_updates: ['message', 'callback_query']});
    for (const u of updates) {
      try { await handle(u); } catch (e) { log('update failed:', e.message); }
      offset = u.update_id + 1;
      fs.writeFileSync(OFFSET, String(offset)); // saved per update: a restart neither loses nor repeats posts
    }
    backoff = 1000;
  } catch (e) {
    log('poll error:', e.message, `retry in ${backoff / 1000}s`);
    await new Promise(r => setTimeout(r, backoff));
    backoff = Math.min(backoff * 2, 60000);
  }
}
