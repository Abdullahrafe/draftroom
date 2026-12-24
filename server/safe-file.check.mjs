// Offline check: node server/safe-file.check.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { saveJson, loadJson, parseLines } from './safe-file.mjs';
const dir = mkdtempSync(path.join(os.tmpdir(), 'safe-')), f = path.join(dir, 'a.json');
try {
  assert.equal(loadJson(f, 'none'), 'none');
  saveJson(f, { n: 1 }); saveJson(f, { n: 2 }); assert.deepEqual(loadJson(f), { n: 2 }); assert.deepEqual(readdirSync(dir), ['a.json'], 'no leftovers');
  writeFileSync(f, '\0'.repeat(50)); assert.throws(() => loadJson(f, {}), /damaged/); assert.equal(readFileSync(f).length, 50, 'left as it was');
  let kept = ''; assert.deepEqual(loadJson(f, {}, k => { kept = k; }), {}); assert.equal(readFileSync(kept).length, 50); assert.equal(loadJson(f, 'gone'), 'gone');
  const bad = []; assert.deepEqual(parseLines('\0\0{"n":1}\n{"n":2\n\0\n{"n":3}\n', l => bad.push(l)).map(x => x.n), [1, 3]); assert.deepEqual(bad, ['{"n":2']);
  console.log('safe-file ok');
} finally { rmSync(dir, { recursive: true, force: true }); }
