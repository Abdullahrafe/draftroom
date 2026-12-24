// Offline check of the next-step hints. Run: node server/crm.check.mjs
import assert from 'node:assert/strict';
import { hint, ACTIONS } from './crm.mjs';
const now = new Date(2026, 11, 19, 15).getTime(), day = n => new Date(now + n * 86400000).toISOString(), d = n => new Date(now + n * 86400000).toLocaleDateString('en-CA');
const L = (stage, o = {}) => ({ lead: 'Acme: site', company: 'Acme', stage, source: 'X', notes: '', created: day(0), edited: day(0), nextDate: null, ...o });
const sent = { lead: 'acme', result: 'sent' }, reply = { lead: 'Acme', result: 'reply' };
assert.equal(hint(L('New'), [], now).due, 2);
assert.match(hint(L('New', { notes: '8/10, route apply' }), [], now).todo, /application/);
assert.match(hint(L('Contacted', { nextDate: d(3) }), [sent], now).todo, /Wait/);
assert.match(hint(L('Contacted', { nextDate: d(0) }), [sent], now).todo, /^Send a follow-up/);
assert.equal(hint(L('Contacted', { nextDate: d(-2) }), [sent, sent], now).due, -2);
assert.match(hint(L('Contacted', { nextDate: d(0) }), [sent, sent], now).todo, /last/);
assert.match(hint(L('Contacted', { nextDate: d(0) }), [sent, sent, sent], now).todo, /Close/);
assert.match(hint(L('Contacted', { nextDate: d(0) }), [sent, reply], now).todo, /Answer/);
assert.match(hint(L('Contacted', { nextDate: d(0) }), [sent, sent, reply, sent], now).todo, /^Send a follow-up/, 'someone who answered is not closed');
for (const s of ['New', 'Contacted', 'Call booked', 'Proposal sent', 'Won', 'Lost']) for (const a of hint(L(s), [sent], now).acts) assert.ok(ACTIONS[a].from.includes(s), `${a} must work at ${s}`);
for (const a of hint(L('Contacted'), [sent, reply], now).acts) assert.ok(ACTIONS[a].from.includes('Contacted'));
for (const s of ['New', 'Contacted', 'Call booked', 'Proposal sent', 'Won']) { const h = hint(L(s), [sent, { lead: 'acme', result: 'optout' }], now); assert.match(h.todo, /Do not contact/); assert.ok(!h.draft); for (const a of h.acts) assert.ok(ACTIONS[a].from.includes(s)); }
assert.match(hint(L('Contacted', { link: 'https://acme.dev/x' }), [{ lead: 'Other name', site: 'acme.dev', result: 'optout' }], now).todo, /Do not contact/);
for (const s of ['Contacted', 'Call booked', 'Proposal sent']) assert.ok(hint(L(s), [sent], now).acts.includes('optout'), s + ': they must be able to record a no');
assert.doesNotMatch(hint(L('New', { link: 'https://www.producthunt.com/posts/bar' }), [{ lead: 'Foo', site: 'producthunt.com', result: 'optout' }], now).todo, /Do not contact/, 'a shared site is not the lead');
console.log('crm ok');
