// Offline check for the model names on the office page: node server/models.check.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { newest, label, labels } from './models.mjs';

const line = id => `{"type":"assistant","message":{"model":"${id}","id":"msg_1"}}\n`;
const seen = newest(['claude-opus-5-6', 'claude-opus-5-5', 'claude-haiku-4-5-20251001', 'claude-sonnet-6', 'claude-sonnet-5-6'].map(line).join(''));
assert.deepEqual(seen, { opus: [5, 6], haiku: [4, 5], sonnet: [6, 0] });
assert.deepEqual(['opus', 'sonnet', 'fable'].map(n => label(n, seen[n])), ['Opus 5.6', 'Sonnet 6', 'Fable']);
// an id quoted inside a message is escaped in the log, so it does not count
assert.deepEqual(newest(JSON.stringify({ text: line('claude-opus-9-9') })), {});
// with another Claude settings folder (CLAUDE_CONFIG_DIR), the logs in it are read
const T = mkdtempSync(path.join(os.tmpdir(), 'models-check-'));
mkdirSync(path.join(T, 'projects', 'p'), { recursive: true }); writeFileSync(path.join(T, 'projects', 'p', 's.jsonl'), line('claude-fable-9-1'));
process.env.CLAUDE_CONFIG_DIR = T;
assert.equal(labels(path.join(T, 'models.json')).fable, 'Fable 9.1');
rmSync(T, { recursive: true, force: true });
console.log('models ok');
