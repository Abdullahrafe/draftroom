// Minimal Notion client for Draftroom. Only the server and tools/notion-write.mjs use it; agents never
// see the token. The token is read from .env at call time and never logged.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// A value from .env, read when needed and never logged.
function fromEnv(name) {
  let env = '';
  try { env = readFileSync(path.join(ROOT, '.env'), 'utf8'); } catch {}
  return (env.match(new RegExp(`^${name}=(.*)$`, 'm')) || [])[1]?.trim() || process.env[name] || '';
}
const need = name => { const v = fromEnv(name); if (!v) throw new Error('Notion is not set up. It is optional: see README.'); return v; };
export const DS = { get leads() { return need('NOTION_LEADS_DB'); }, get tasks() { return need('NOTION_TASKS_DB'); } };
const token = () => need('NOTION_TOKEN');

export async function notion(method, url, body) {
  const r = await fetch('https://api.notion.com/v1/' + url, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Notion ${r.status}: ${j.message || 'error'}`);
  return j;
}

const text = s => [{ type: 'text', text: { content: String(s).slice(0, 1900) } }];
const today = () => new Date().toLocaleDateString('en-CA');

// A finished deliverable: Owner Claude, Status Done, Needs my review ticked, Output link.
export async function createTask({ title, agent, output, notes }) {
  const properties = {
    Task: { title: text(title) },
    Owner: { select: { name: 'Claude' } },
    Status: { status: { name: 'Done' } },
    'Needs my review': { checkbox: true },
    'Done on': { date: { start: today() } },
  };
  if (agent) properties.Agent = { rich_text: text(agent) };
  if (output) properties.Output = { url: output };
  if (notes) properties.Notes = { rich_text: text(notes) };
  const p = await notion('POST', 'pages', { parent: { type: 'data_source_id', data_source_id: DS.tasks }, properties });
  return { id: p.id, url: p.url };
}

// A new lead from the Client Hunter, at Stage New.
export async function createLead({ lead, company, source, link, need, value, email, notes }) {
  if (value != null && value !== '' && !Number.isFinite(Number(value))) throw new Error('value must be a plain number, for example 1500');
  const properties = { Lead: { title: text(lead) }, Stage: { status: { name: 'New' } } };
  if (company) properties.Company = { rich_text: text(company) };
  if (source) properties.Source = { select: { name: source } };
  if (link) properties.Link = { url: link };
  // Need on the board is a fixed set of tags; the full sentence goes first in Notes.
  const tags = Object.entries({ Website: /web|site|landing|framer|webflow/i, Product: /product|app\b|ui\b|ux\b|dashboard/i, Motion: /motion|video|animat/i, Design: /brand|logo|graphic|design/i }).filter(([, r]) => r.test(need || '')).map(([name]) => ({ name }));
  if (tags.length) properties.Need = { multi_select: tags };
  notes = [need, notes].filter(Boolean).join('. ');
  if (value != null && value !== '') properties['Deal value'] = { number: Number(value) };
  if (email) properties.Email = { email };
  if (notes) properties.Notes = { rich_text: text(notes) };
  const p = await notion('POST', 'pages', { parent: { type: 'data_source_id', data_source_id: DS.leads }, properties });
  return { id: p.id, url: p.url };
}

export async function reviewTask(id, approved, reason) {
  const properties = { 'Needs my review': { checkbox: false } };
  if (!approved) properties.Status = { status: { name: 'To do' } };
  if (reason) properties.Notes = { rich_text: text((approved ? 'Approved: ' : 'Rejected: ') + reason) };
  await notion('PATCH', `pages/${id}`, { properties });
}

const plain = p => (p?.title || p?.rich_text || []).map(t => t.plain_text).join('');
export async function allLeads() {
  const out = []; let cursor;
  do {
    const j = await notion('POST', `data_sources/${DS.leads}/query`, { page_size: 100, start_cursor: cursor });
    for (const p of j.results) {
      const pr = p.properties;
      out.push({ id: p.id, url: p.url, created: p.created_time, edited: p.last_edited_time, lead: plain(pr.Lead) || '(untitled)', company: plain(pr.Company), stage: pr.Stage?.status?.name || 'New',
        source: pr.Source?.select?.name || '', link: pr.Link?.url || '', email: pr.Email?.email || '', notes: plain(pr.Notes), value: pr['Deal value']?.number ?? null, next: plain(pr['Next step']), nextDate: pr['Next step date']?.date?.start || null });
    }
    cursor = j.has_more ? j.next_cursor : undefined;
  } while (cursor);
  return out;
}

export async function leadsByStage() {
  const out = {};
  for (const l of await allLeads()) (out[l.stage] ||= []).push({ lead: l.lead, source: l.source, value: l.value, url: l.url });
  return out;
}

export async function updateLead(id, { stage, next, nextDate }) {
  const properties = { 'Next step': { rich_text: next ? text(next) : [] }, 'Next step date': { date: nextDate ? { start: nextDate } : null } };
  if (stage) properties.Stage = { status: { name: stage } };
  await notion('PATCH', `pages/${id}`, { properties });
}

// The owner's own tasks (Owner "Me"): everything open, plus what they ticked today. On hold stays hidden.
export async function myTasks(day) {
  const out = []; let cursor;
  const st = n => ({ property: 'Status', status: { equals: n } });
  const filter = { and: [{ property: 'Owner', select: { equals: 'Me' } },
    { or: [st('To do'), st('Doing'), st('Blocked'), { property: 'Done on', date: { equals: day } }] }] };
  do {
    const j = await notion('POST', `data_sources/${DS.tasks}/query`, { page_size: 100, start_cursor: cursor, filter });
    for (const p of j.results) {
      const pr = p.properties;
      out.push({ id: p.id, url: p.url, title: plain(pr.Task) || '(untitled)', due: pr.Due?.date?.start?.slice(0, 10) || null, notes: plain(pr.Notes), done: pr.Status?.status?.name === 'Done' });
    }
    cursor = j.has_more ? j.next_cursor : undefined;
  } while (cursor);
  return out;
}

// A task's guide is the body of its Notion page: plain lines plus to-do boxes for the steps.
export async function readBlocks(id) {
  const j = await notion('GET', `blocks/${id}/children?page_size=100`);
  return j.results.map(b => ({ id: b.id, step: b.type === 'to_do', done: Boolean(b.to_do?.checked), text: (b[b.type]?.rich_text || []).map(t => t.plain_text).join('') })).filter(b => b.text);
}
const toBlock = l => l.step ? { object: 'block', type: 'to_do', to_do: { rich_text: text(l.text), checked: false } } : { object: 'block', type: 'paragraph', paragraph: { rich_text: text(l.text) } };
export const writeBlocks = (id, lines) => notion('PATCH', `blocks/${id}/children`, { children: lines.map(toBlock) });
export const trashBlock = id => notion('DELETE', `blocks/${id}`);
export const tickBlock = (id, done) => notion('PATCH', `blocks/${id}`, { to_do: { checked: done } });

export async function addMyTask({ title, due, notes, lines = [] }) {
  const properties = { Task: { title: text(title) }, Owner: { select: { name: 'Me' } }, Status: { status: { name: 'To do' } } };
  if (due) properties.Due = { date: { start: due } };
  if (notes) properties.Notes = { rich_text: text(notes) };
  const p = await notion('POST', 'pages', { parent: { type: 'data_source_id', data_source_id: DS.tasks }, properties, children: lines.map(toBlock) });
  return { id: p.id, url: p.url };
}

export async function editMyTask(id, { title, due, notes, hold }) {
  const properties = {};
  if (title) properties.Task = { title: text(title) };
  if (due !== undefined) properties.Due = { date: due ? { start: due } : null };
  if (notes !== undefined) properties.Notes = { rich_text: notes ? text(notes) : [] };
  if (hold) properties.Status = { status: { name: 'On hold' } };
  await notion('PATCH', `pages/${id}`, { properties });
}

export async function setTaskDone(id, done, day) {
  await notion('PATCH', `pages/${id}`, { properties: { Status: { status: { name: done ? 'Done' : 'To do' } }, 'Done on': { date: done ? { start: day } : null } } });
}
