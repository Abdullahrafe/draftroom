// Offline check for the model names on the office page: node server/models.check.mjs
import assert from 'node:assert/strict';
import { newest, label } from './models.mjs';

const line = id => `{"type":"assistant","message":{"model":"${id}","id":"msg_1"}}\n`;
const seen = newest(['claude-opus-5-6', 'claude-opus-5-5', 'claude-haiku-4-5-20251001', 'claude-sonnet-6', 'claude-sonnet-5-6'].map(line).join(''));
assert.deepEqual(seen, { opus: [5, 6], haiku: [4, 5], sonnet: [6, 0] });
assert.deepEqual(['opus', 'sonnet', 'fable'].map(n => label(n, seen[n])), ['Opus 5.6', 'Sonnet 6', 'Fable']);
// an id quoted inside a message is escaped in the log, so it does not count
assert.deepEqual(newest(JSON.stringify({ text: line('claude-opus-9-9') })), {});
console.log('models ok');
