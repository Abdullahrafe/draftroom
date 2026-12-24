// Appends one short line per agent event to data/events.jsonl for the live office page.
// Never stores file contents, prompts or tool outputs: only who, what kind of action and a short label.
import { appendFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'data', 'events.jsonl');

export function summarize(i) {
  const ti = i.tool_input || {};
  const base = p => String(p || '').split(/[\\/]/).pop();
  const t = i.tool_name || '';
  if (t === 'WebSearch') return 'searching: ' + String(ti.query || '').slice(0, 60);
  if (t === 'WebFetch') { try { return 'reading ' + new URL(ti.url).hostname; } catch { return 'reading a page'; } }
  if (t === 'Write' || t === 'Edit' || t === 'MultiEdit') return 'writing ' + base(ti.file_path);
  if (t === 'Read') return 'reading ' + base(ti.file_path);
  if (t === 'Glob' || t === 'Grep') return 'searching files';
  if (t === 'Skill') return 'using skill ' + String(ti.skill || ti.command || '').slice(0, 40);
  if (t === 'Bash' || t === 'PowerShell') return 'running a command';
  if (t === 'Agent') return 'briefing ' + String(ti.subagent_type || 'an agent');
  if (t === 'Workflow') return 'starting a workflow';
  if (t.startsWith('mcp__')) return (/figma/i.test(t) ? 'Figma: ' : /Claude_Browser/.test(t) ? 'browser: ' : 'tool: ') + t.split('__').pop().replace(/_/g, ' ');
  return t;
}

// window: 'desk' or a project slug, set by tools/session.mjs for the windows the office opens.
export function toEvent(i, window = process.env.OFFICE_WINDOW) {
  if (i.hook_event_name === 'SubagentStop' && !i.agent_type) return null;   // the app sends one after a finished turn; it would look like the Agency Head working again
  if (i.hook_event_name === 'Notification') {                               // the matcher in .claude/settings.json: permission_prompt only
    if (!window) return null;
    return { ts: new Date().toISOString(), ev: 'DeskStatus', agent: 'head', session: String(i.session_id || '').slice(0, 8), project: window === 'desk' ? '' : window, waiting: true, text: 'Waiting for your OK: answer the permission question in its terminal window.' };
  }
  const e = { ts: new Date().toISOString(), ev: i.hook_event_name, agent: i.agent_type || 'head', id: i.agent_id || null, session: String(i.session_id || '').slice(0, 8) };
  if (i.tool_name) { e.tool = i.tool_name; e.label = summarize(i); }
  if (i.tool_name && /^(Write|Edit|MultiEdit)$/.test(i.tool_name)) e.file = String(i.tool_input?.file_path || '').replace(/\\/g, '/');
  if (i.hook_event_name === 'PostToolUse' && i.tool_response && typeof i.tool_response === 'object' && i.tool_response.is_error) e.error = true;
  return e;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let raw = '';
  process.stdin.on('data', d => raw += d);
  process.stdin.on('end', () => {
    try {
      const e = toEvent(JSON.parse(raw || '{}'));
      mkdirSync(path.dirname(FILE), { recursive: true });
      if (e) appendFileSync(FILE, JSON.stringify(e) + '\n');
    } catch {}
    process.exit(0);
  });
}
