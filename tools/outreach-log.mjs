// Every message the owner sends and what came back, so the studio learns its own numbers.
// Leads and deal stages stay in Notion (Notion). This file only counts contacts and replies.
//   node tools/outreach-log.mjs add --lead "Acme" --channel upwork --result sent [--site acme.com] [--signal "Product Hunt"] [--note "..."]
//   node tools/outreach-log.mjs report        node tools/outreach-log.mjs --check
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLines } from '../server/safe-file.mjs';

const FILE = process.env.OUTREACH_LOG || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'outreach.jsonl');
export const CHANNELS = ['warm', 'partner', 'upwork', 'email', 'dm', 'other'];
export const RESULTS = ['sent', 'reply', 'positive', 'meeting', 'won', 'lost', 'optout'];
const line = x => '\n' + JSON.stringify(x) + '\n';                  // starts on a new line: a freeze can leave half a line without an end
export const append = x => appendFileSync(FILE, line(x));
// A crash can leave zero bytes or half a line: those are skipped, the rest of the list still counts.
export const parse = t => parseLines(t, l => console.error('outreach.jsonl: skipped a damaged line, please check it:', l.slice(0, 200)));
export const rows = () => existsSync(FILE) ? parse(readFileSync(FILE, 'utf8')) : [];
// The lead's own website. Shared sites count as none, or one opt-out there would close every lead from that site.
export const host = u => { const h = String(u || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#:]/)[0].toLowerCase(); return !/^[\w.-]+\.\w+$/.test(h) || /linkedin|(^|\.)x\.com|twitter|upwork|contra|himalayas|dribbble|behance|facebook|instagram|notion|producthunt|ycombinator|reddit/.test(h) ? '' : h; };
export const optedOut = (names, site, r = rows()) => { const n = names.filter(Boolean).map(x => String(x).trim().toLowerCase()), s = host(site); return r.some(x => x.result === 'optout' && (n.includes(x.lead.toLowerCase()) || (s && x.site === s))); };

// Names and sites already contacted or opted out: the lead feed skips them. This is also the suppression list.
export const known = (r = rows()) => new Set(r.flatMap(x => [x.lead.toLowerCase(), x.site].filter(Boolean)));

// One lead counts once per channel and step. A later step implies the earlier ones (a meeting means they replied).
export function report(r) {
  const by = {};
  for (const x of r) {
    const c = by[x.channel] ||= Object.fromEntries(RESULTS.map(k => [k, new Set()])), id = x.lead.toLowerCase();
    c[x.result].add(id); c.sent.add(id);
    if (['reply', 'positive', 'meeting', 'won', 'optout'].includes(x.result)) c.reply.add(id);
    if (['positive', 'meeting', 'won'].includes(x.result)) c.positive.add(id);
  }
  const lines = CHANNELS.filter(c => by[c]).map(c => { const n = k => by[c][k].size; return `${c}: ${n('sent')} contacted, ${n('reply')} replied (${Math.round(100 * n('reply') / n('sent'))}%), ${n('positive')} positive, ${n('meeting')} meetings, ${n('won')} won${n('optout') ? `, ${n('optout')} opted out` : ''}`; });
  return lines.length ? lines.join('\n') : 'Nothing logged yet.';
}

export function entry(a) {
  const lead = String(a.lead || '').trim(), channel = String(a.channel || '').toLowerCase(), result = String(a.result || 'sent').toLowerCase();
  if (!lead) throw new Error('--lead is required');
  if (!CHANNELS.includes(channel)) throw new Error('--channel must be one of: ' + CHANNELS.join(', '));
  if (!RESULTS.includes(result)) throw new Error('--result must be one of: ' + RESULTS.join(', '));
  return { ts: new Date().toISOString(), lead, site: host(a.site), channel, result, signal: a.signal || '', note: String(a.note || '').slice(0, 300) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, ...rest] = process.argv.slice(2), a = {};
  for (let i = 0; i < rest.length; i += 2) a[rest[i].replace(/^--/, '')] = rest[i + 1];
  if (cmd === '--check') {
    const e = (lead, channel, result, site) => entry({ lead, channel, result, site }), r = [e('A', 'upwork', 'sent', 'https://www.a.com/x'), e('a', 'upwork', 'won'), e('B', 'upwork', 'sent'), e('C', 'email', 'optout')];
    assert.match(report(r), /upwork: 2 contacted, 1 replied \(50%\), 1 positive, 0 meetings, 1 won/); assert.match(report(r), /email: 1 contacted.*1 opted out/);
    assert.ok(known(r).has('a.com') && known(r).has('c')); assert.throws(() => entry({ lead: 'x', channel: 'fax' }));
    assert.ok(optedOut(['c'], '', r) && optedOut(['x'], 'https://www.no.com/a', [e('D', 'email', 'optout', 'no.com')])); assert.ok(!optedOut(['A'], 'a.com', r));
    assert.equal(entry({ lead: 'J', channel: 'dm', result: 'optout', site: 'https://www.linkedin.com/in/j' }).site, ''); assert.equal(host('https://www.Acme.dev/x?y'), 'acme.dev'); assert.equal(host('see notes'), '');
    console.error = () => {}; assert.deepEqual(parse('\0\0{"lead":"A"}\n{"lead":"B' + line({ lead: 'C' })).map(x => x.lead), ['A', 'C']);
    console.log('outreach-log ok');
  } else if (cmd === 'add') {
    try { const x = entry(a); append(x); console.log(`logged: ${x.lead}, ${x.channel}, ${x.result}`); } catch (e) { console.error(e.message); process.exit(1); }
  } else if (cmd === 'report') console.log(report(rows()));
  else { console.error('usage: add --lead <name> --channel <' + CHANNELS.join('|') + '> --result <' + RESULTS.join('|') + '> | report'); process.exit(1); }
}
