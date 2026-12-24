// Self-check for the Telegram intake: node server/telegram.check.mjs
// Add --live to also ask X's real server. It is off by default, so the tests run without internet.
import assert from 'node:assert/strict';
import {extractPostUrls, oembedHtmlToText, classify, fetchPost, isCutOff} from '../core/intake/telegram.mjs';

// links: x.com, twitter.com, mobile, share-tracking query, duplicates, non-post links
assert.deepEqual(extractPostUrls('look https://x.com/theroborourke/status/1869999?s=46&t=abc and https://twitter.com/theroborourke/status/1869999'),
  ['https://twitter.com/theroborourke/status/1869999']);
assert.deepEqual(extractPostUrls('https://mobile.twitter.com/a_b/status/12 https://x.com/home https://x.com/c/status/34/photo/1'),
  ['https://twitter.com/a_b/status/12', 'https://twitter.com/c/status/34']);
assert.deepEqual(extractPostUrls('no links'), []);

// oEmbed html -> text
assert.equal(oembedHtmlToText('<blockquote class="twitter-tweet"><p lang="en" dir="ltr">Line 1<br>Tom &amp; Jerry &#39;x&#39; <a href="https://t.co/z">pic.twitter.com/z</a></p>&mdash; Rob (@r) <a>Dec 1</a></blockquote>'),
  "Line 1\nTom & Jerry 'x' pic.twitter.com/z");
assert.equal(oembedHtmlToText('<div>none</div>'), '');

// long posts cut by oEmbed
const long = 'word '.repeat(50);
for (const end of ['on…', 'create… https://t.co/s2sX2ztDDS', '4.… pic.twitter.com/JBejTWaFVH']) assert.ok(isCutOff(long + end), end);
for (const t of [long + 'done. https://t.co/a1', 'wait for it…', '']) assert.ok(!isCutOff(t), t);

// owner lock
const msg = (fromId, extra = {}) => ({update_id: 1, message: {message_id: 9, date: 1, chat: {id: fromId, type: 'private'}, from: {id: fromId}, text: 'https://x.com/a/status/1', ...extra}});
assert.equal(classify(msg(5), '').kind, 'pair');
assert.equal(classify(msg(6), '5').kind, 'ignore');
assert.equal(classify({update_id: 2, message: {message_id: 1, date: 1, chat: {id: -100, type: 'group'}, from: {id: 5}, text: 'hi'}}, '5').kind, 'ignore');
const own = classify(msg(5, {photo: [{file_id: 's'}, {file_id: 'L'}], caption: 'see', text: undefined}), '5');
assert.equal(own.kind, 'owner'); assert.equal(own.photo.file_id, 'L'); assert.equal(own.text, 'see');
const re = classify(msg(5, {text: undefined, photo: [{file_id: 'L'}], reply_to_message: {text: 'cut off https://x.com/a/status/77'}}), '5');
assert.equal(re.about, 'https://twitter.com/a/status/77');
assert.equal(classify({update_id: 3}, '5').kind, 'skip');
console.log('offline checks: ok');

// live: X's public oEmbed endpoint on a long-standing public post
if (process.argv.includes('--live')) try {
  const p = await fetchPost('https://twitter.com/jack/status/20');
  assert.ok(p.text.length > 5 && p.author, `empty oEmbed result: ${JSON.stringify(p)}`);
  console.log(`live oEmbed: ok (${p.author}: "${p.text}")`);
} catch (e) { console.log(`live oEmbed: FAILED (${e.message})`); process.exitCode = 1; }
