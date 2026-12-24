// Telegram post intake: pure logic, no Node-only or browser-only APIs (only fetch), so a hosted build can reuse it.
// The owner shares X posts to a private bot; nothing here ever automates x.com.

const POST_RE = /https?:\/\/(?:www\.|mobile\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{1,25})/gi;

// Every X post link in a message, normalised and de-duplicated.
export function extractPostUrls(text = '') {
  const seen = new Map();
  for (const m of String(text).matchAll(POST_RE)) seen.set(m[2], `https://twitter.com/${m[1]}/status/${m[2]}`);
  return [...seen.values()];
}

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…'};
export const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (all, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e.toLowerCase()] ?? all);

// The post text from oEmbed's blockquote HTML: first <p>, line breaks kept, tags dropped.
export function oembedHtmlToText(html = '') {
  const p = html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
  if (!p) return '';
  return decode(p[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
}

// oEmbed cuts long posts at about 280 characters: "…", then maybe a link or picture. The length check keeps a short post that really ends in "…".
export const isCutOff = (text = '') => text.length > 200 && /…\s*(?:(?:https:\/\/t\.co\/|pic\.twitter\.com\/)\S+\s*)*$/.test(text);

// X's official, free, no-login embed endpoint. Returns {url, author, author_url, text} or throws.
export async function fetchPost(url, fetchFn = fetch) {
  const q = new URL('https://publish.twitter.com/oembed');
  q.search = new URLSearchParams({url, omit_script: '1', dnt: 'true'}).toString();
  const r = await fetchFn(q, {signal: AbortSignal.timeout(15000)});
  if (!r.ok) throw new Error(`oEmbed ${r.status}`);
  const j = await r.json();
  return {url, author: j.author_name || '', author_url: j.author_url || '', text: oembedHtmlToText(j.html)};
}

// What to do with one Telegram update. ownerId unset: only tell the sender their id (pairing).
export function classify(update, ownerId) {
  const m = update.message || update.channel_post;
  if (!m || !m.chat) return {kind: 'skip'};
  const from = m.from?.id ?? m.chat.id;
  if (!ownerId) return {kind: 'pair', chatId: m.chat.id, from};
  if (String(from) !== String(ownerId) || m.chat.type !== 'private') return {kind: 'ignore', from};
  const text = m.text || m.caption || '';
  const photo = m.photo?.length ? m.photo[m.photo.length - 1] : null; // largest size is last
  return {kind: 'owner', chatId: m.chat.id, messageId: m.message_id, date: m.date, text, urls: extractPostUrls(text), photo,
    about: extractPostUrls(m.reply_to_message?.text || m.reply_to_message?.caption)[0] || ''}; // the post a reply is about
}
