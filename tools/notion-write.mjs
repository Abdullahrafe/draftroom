// CLI the Agency Head runs to write to Notion. The token stays inside this process.
//   node tools/notion-write.mjs task --job <job folder name>        (reads workspace/deliverables/<job>/job.json)
//   node tools/notion-write.mjs lead --lead "Name" --source Upwork --link URL --need "..." --value 1500 [--company] [--notes]
//   node tools/notion-write.mjs move --lead "Acme" --action sent [--channel email]   (moves the card and counts it)
//   node tools/notion-write.mjs todo --title "..." [--due 2026-12-24] [--notes "..."]   (a task for the owner's own list)
//   node tools/notion-write.mjs tasks                                                   (prints their list)
//   node tools/notion-write.mjs done --title "part of the title"                        (ticks one of their tasks)
//   node tools/notion-write.mjs change --title "part" [--to "new title"] [--due 2026-12-24|none] [--notes "..."]
//   node tools/notion-write.mjs guide --title "part" --guide "..."                      (new step guide; `todo` takes --guide too)
//     Guide text, one per line: "Why: ...", 3-7 steps as "- ...", "Done when: ...", "Ask Claude: ..." (what the help button writes in their chat).
//     Simple English for a beginner: where to click, sizes, exact links, what to choose and how to choose it.
//   node tools/notion-write.mjs drop --title "part"                                     (Status On hold, so it leaves the list)
//   node tools/notion-write.mjs habit --add "..." | --remove "part"                     (the "Every day" lines)
// Prints only the new page id and URL.
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTask, createLead, allLeads } from '../server/notion.mjs';
import * as todo from '../server/todo.mjs';
import { act, ACTIONS, person } from '../server/crm.mjs';
import { saveJson } from '../server/safe-file.mjs';
import { authors } from '../server/decisions.mjs';
import { optedOut } from './outreach-log.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [cmd, ...rest] = process.argv.slice(2);
const arg = {};
for (let i = 0; i < rest.length; i += 2) arg[rest[i].replace(/^--/, '')] = rest[i + 1];

// Tells the open office page to reload the list at once.
const show = t => { console.log(t); appendFileSync(process.env.OFFICE_EVENTS || path.join(ROOT, 'data', 'events.jsonl'), JSON.stringify({ ts: new Date().toISOString(), ev: 'Todo', text: t }) + '\n'); };
try {
  if (cmd === 'task') {
    const dir = path.join(ROOT, 'workspace', 'deliverables', arg.job || '');
    const jf = path.join(dir, 'job.json');
    if (!arg.job || !existsSync(jf)) throw new Error('job.json not found for --job ' + arg.job);
    const job = JSON.parse(readFileSync(jf, 'utf8'));
    if (job.notion?.id) { console.log('already written', job.notion.url); process.exit(0); }
    const output = 'http://127.0.0.1:8780/?job=' + encodeURIComponent(arg.job);
    const r = await createTask({ title: job.title, agent: authors(job.agents).join(', '),output, notes: `Score ${job.score ?? 'n/a'} · ${dir}` });
    saveJson(jf, { ...JSON.parse(readFileSync(jf, 'utf8')), notion: r });   // read again: they may have approved it meanwhile
    console.log('task', r.id, r.url);
  } else if (cmd === 'lead') {
    if (!arg.lead) throw new Error('--lead is required');
    if (optedOut([arg.lead, arg.company], arg.link)) throw new Error(`${arg.lead} opted out: never contact them again, so no new lead was added`);
    const r = await createLead(arg);
    console.log('lead', r.id, r.url);
  } else if (cmd === 'move') {
    const q = String(arg.lead || '').toLowerCase(), open = await allLeads(), by = f => open.filter(l => q && [l.lead, person(l)].some(n => f(n.toLowerCase())));
    const exact = by(n => n === q), hits = exact.length ? exact : by(n => n.includes(q));   // an exact name wins, as in the to-do list
    if (hits.length !== 1) throw new Error(hits.length ? 'several leads match: ' + hits.map(l => l.lead).join(' | ') : 'no lead matches --lead ' + arg.lead);
    const r = await act(hits[0].id, arg.action, arg.channel);
    console.log(`${r.lead} is at ${r.stage}`);
  } else if (cmd === 'todo') {
    const r = await todo.add(arg); console.log(r.url); show(`Added: ${arg.title}${arg.due ? ', ' + arg.due : ''}`);
  } else if (cmd === 'tasks') {
    const v = await todo.view(true);
    for (const t of v.tasks) console.log(`${t.done ? 'done' : t.group} | ${t.due || 'no date'} | ${t.title}`);
    for (const h of v.daily) console.log(`daily | ${h.done ? 'done' : 'open'} | ${h.text}`);
  } else if (cmd === 'done') {
    const t = todo.find((await todo.view(true)).tasks, arg.title); await todo.tick(t.id, true); show('Ticked: ' + t.title);
  } else if (cmd === 'change') {
    const t = await todo.change(arg.title, arg); show(`Changed: ${arg.to || t.title}${arg.due && arg.due !== 'none' ? ', now ' + arg.due : ''}`);
  } else if (cmd === 'guide') {
    const t = await todo.setGuide(arg.title, arg.guide); show('Guide ready: ' + t.title);
  } else if (cmd === 'drop') {
    const t = await todo.change(arg.title, { hold: true }); show('Taken off your list: ' + t.title);
  } else if (cmd === 'habit') {
    todo.habit(arg.add, arg.remove); show('Daily habits updated');
  } else {
    console.log('usage: tasks | todo --title <text> [--due YYYY-MM-DD --notes --guide] | guide --title <part> --guide <text> | done --title <part> | change --title <part> [--to --due --notes] | drop --title <part> | habit --add <text> or --remove <part>');
    console.log('usage: move --lead <name> --action <' + Object.keys(ACTIONS).join('|') + '>');
    console.log('usage: task --job <folder> | lead --lead <name> [--source --link --need --value --company --email --notes]');
    process.exit(1);
  }
} catch (e) {
  console.error('notion-write failed:', e.message);
  process.exit(1);
}
