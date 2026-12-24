// The Clients page (http://127.0.0.1:8780/clients): what to do next for each lead, and the actions the owner reports.
// Leads live in Notion (Notion). Counts live in data/outreach.jsonl. Nothing here sends anything to a lead.
import { allLeads, createLead, updateLead } from './notion.mjs';
import { entry, append, rows, report, optedOut, host } from '../tools/outreach-log.mjs';

const DAY = 86400000;
const iso = t => new Date(t).toLocaleDateString('en-CA');
const site = l => host(l.link);
export const person = l => l.company || l.lead;                         // one name per company, the same one the lead feed skips
const channel = l => /route apply/i.test(l.notes) || l.source === 'Upwork' ? 'upwork' : ({ LinkedIn: 'dm', X: 'dm', Instagram: 'dm', Facebook: 'dm', Referral: 'warm' }[l.source] || 'email');

// Each action: new stage, what is logged, the next step and in how many days it is due.
export const ACTIONS = {
  sent: { from: ['New'], stage: 'Contacted', result: 'sent', next: 'Follow up if they have not answered', days: 4 },
  followed: { from: ['Contacted', 'Proposal sent'], result: 'sent', next: 'Check for an answer', days: 5 },
  replied: { from: ['Contacted'], result: 'reply', next: 'Answer their reply', days: 0 },
  call: { from: ['New', 'Contacted'], stage: 'Call booked', result: 'meeting', next: 'Prepare for the call', days: 0 },
  proposal: { from: ['Contacted', 'Call booked'], stage: 'Proposal sent', result: 'positive', next: 'Ask if they have questions', days: 3 },
  won: { from: ['Contacted', 'Call booked', 'Proposal sent'], stage: 'Won', result: 'won', next: 'Agree the start date and first payment', days: 0 },
  lost: { from: ['Contacted', 'Call booked', 'Proposal sent'], stage: 'Lost', result: 'lost', next: '', days: null },
  optout: { from: ['New', 'Contacted', 'Call booked', 'Proposal sent'], stage: 'Lost', result: 'optout', next: '', days: null },   // never contact again
  skip: { from: ['New'], stage: 'Lost', result: null, next: '', days: null },
};

// Plain words for someone new to selling: what to do, why, and which buttons fit. due: days from today, below 0 is late.
export function hint(l, log, now = Date.now()) {
  if (l.stage !== 'Lost' && optedOut([l.lead, l.company], site(l), log)) return { due: null, todo: 'Do not contact: they opted out', why: 'They asked for no more messages. Close this one and do not write again.', acts: l.stage === 'New' ? ['skip'] : l.stage === 'Won' ? [] : ['lost'] };
  const mine = log.filter(x => x.lead.toLowerCase() === person(l).toLowerCase()), last = mine.at(-1);
  const sent = mine.slice(mine.findLastIndex(x => ['reply', 'positive'].includes(x.result)) + 1).filter(x => x.result === 'sent').length;   // messages they have not answered
  const today = Date.parse(iso(now)), from = (d, n) => Math.round((Date.parse(iso(Date.parse(d) + n * DAY)) - today) / DAY);
  const due = l.nextDate ? Math.round((Date.parse(l.nextDate.slice(0, 10)) - today) / DAY) : null;
  if (l.stage === 'New') {
    const apply = /route apply/i.test(l.notes);
    return { due: Math.min(due ?? 99, from(l.created, 2)), todo: apply ? 'Finish the application and send it' : 'Look at their page, then send the first message',
      why: apply ? 'They asked for a designer, so early answers get read first.' : 'A lead goes cold fast. Write within two days, while their news is fresh.', acts: ['sent', 'call', 'skip'], draft: true };
  }
  if (l.stage === 'Contacted') {
    if (last && ['reply', 'positive'].includes(last.result)) return { due: due ?? 0, todo: 'Answer their reply', why: 'They are interested right now. Answer today with one helpful sentence and one question, then suggest a short call.', acts: ['followed', 'call', 'proposal', 'lost', 'optout'], draft: true };
    const d = due ?? from(l.edited, 4);
    if (sent >= 3) return { due: d, todo: d > 0 ? 'Wait for an answer' : 'Close this one', why: 'Three messages is enough. More than that annoys people. You can write again if they post something new.', acts: ['replied', 'lost', 'optout'] };
    return { due: d, todo: d > 0 ? 'Wait for an answer' : sent >= 2 ? 'Send the last short follow-up' : 'Send a follow-up', why: d > 0 ? 'Give them time. Most people are busy, not uninterested.' : 'Many answers come after the second message. Add one new useful point, never "just checking in".', acts: ['replied', 'followed', 'call', 'lost', 'optout'], draft: d <= 0 };
  }
  if (l.stage === 'Call booked') return { due: due ?? 0, todo: 'Prepare for the call, then send a price', why: 'Ask what must be true when the job is done, by when, and what it is worth to them. Send the price within one day after the call.', acts: ['proposal', 'won', 'lost', 'optout'], draft: true };
  if (l.stage === 'Proposal sent') { const d = due ?? from(l.edited, 3); return { due: d, todo: d > 0 ? 'Wait for their decision' : 'Ask if they have questions', why: d > 0 ? 'They may need to ask someone else.' : 'Ask one easy question: is anything unclear, or should the scope be smaller?', acts: ['won', 'followed', 'lost', 'optout'], draft: d <= 0 }; }
  if (l.stage === 'Won') return { due: null, todo: 'Deliver, then ask for a testimonial', why: 'One honest review makes the next client much easier to win.', acts: [] };
  return { due: null, todo: 'Closed', why: '', acts: [] };
}

let cache = { at: 0, leads: null };
async function load(fresh) { if (fresh || !cache.leads || Date.now() - cache.at > 60000) cache = { at: Date.now(), leads: await allLeads() }; return cache.leads; }
export async function view(fresh) {
  const log = rows(), leads = (await load(fresh)).map(l => ({ ...l, hint: hint(l, log) }));
  return { at: cache.at, leads, report: report(log) };
}

export async function act(id, action, how) {
  const a = ACTIONS[action]; if (!a) throw new Error('unknown action');
  const l = (await load(true)).find(x => x.id === id); if (!l) throw new Error('That lead is no longer on the board.');
  if (!a.from.includes(l.stage)) throw new Error(`"${l.lead}" is at ${l.stage} now. Reload the page.`);
  if (!['lost', 'skip', 'optout'].includes(action) && optedOut([l.lead, l.company], site(l))) throw new Error(`${l.lead} opted out. Do not contact them again; close this lead.`);
  const before = rows().filter(x => x.lead.toLowerCase() === person(l).toLowerCase()).at(-1);
  const line = a.result && entry({ lead: person(l), site: site(l), channel: how || before?.channel || channel(l), result: a.result, signal: l.source });   // checks the channel before Notion changes
  await updateLead(id, { stage: a.stage, next: a.next, nextDate: a.days == null ? null : iso(Date.now() + a.days * DAY) });
  if (line) append(line);
  cache.at = 0;
  return { lead: l.lead, stage: a.stage || l.stage };
}

// A lead the owner found by hand on LinkedIn or X and scored on the page.
export async function add(b) {
  const s = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n), name = s(b.name, 120), need = s(b.need, 200), post = s(b.post, 900);
  let link; try { link = new URL(s(b.link, 500)); } catch { throw new Error('Paste the full link to the post or profile, starting with https://'); }
  if (!/^https?:$/.test(link.protocol)) throw new Error('The link must start with https://');
  if (!name) throw new Error('Write the name of the person or company.');
  const scores = (Array.isArray(b.scores) ? b.scores : []).map(Number);
  if (scores.length !== 5 || scores.some(n => ![0, 1, 2].includes(n))) throw new Error('Answer all five checks first.');
  const total = scores.reduce((x, y) => x + y, 0), h = link.hostname, source = /(^|\.)linkedin\.com$/.test(h) ? 'LinkedIn' : /(^|\.)(x|twitter)\.com$/.test(h) ? 'X' : 'Other';
  if (optedOut([name], source === 'Other' ? link.href : '')) throw new Error(`${name} asked for no more messages, so they are not added again.`);
  const dup = (await load(true)).find(l => l.link === link.href || l.lead.toLowerCase() === name.toLowerCase() || l.company.toLowerCase() === name.toLowerCase());
  if (dup) throw new Error(`${dup.lead} is already on your board, at ${dup.stage}.`);
  const r = await createLead({ lead: name, company: name, source, link: link.href, need, notes: `${total}/10, route dm, found by hand (${scores.join('+')}). ${post ? 'They wrote: ' + post : ''}` });
  cache.at = 0;
  return { id: r.id, total };
}
