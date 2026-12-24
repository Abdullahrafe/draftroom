// Contact sheet of a video, so Claude can look at it: node tools/frames.mjs <video>
// Prints the length and the path of one picture with 12 moments (left to right, top to bottom).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { config } from './config.mjs';
import path from 'node:path';

const video = process.argv[2];
if (!video || !existsSync(video)) { console.error('usage: node tools/frames.mjs <video file>'); process.exit(1); }
const ffmpeg = config.ffmpeg || 'ffmpeg';
const run = (...a) => spawnSync(ffmpeg, ['-hide_banner', ...a], { encoding: 'utf8', windowsHide: true, timeout: 300000 });
const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(run('-i', path.resolve(video)).stderr || '');
const sec = m ? m[1] * 3600 + m[2] * 60 + Number(m[3]) : 0;
if (!sec) { console.error('This file cannot be read as a video. Is ffmpeg installed? See README.'); process.exit(1); }
const out = path.resolve(video) + '.frames.jpg';
const r = run('-v', 'error', '-y', '-i', path.resolve(video), '-vf', `fps=${12 / sec},scale=480:-2,tile=4x3:padding=6`, '-frames:v', '1', '-q:v', '4', out);
if (r.status !== 0 || !existsSync(out)) { console.error('No frames: ' + (r.stderr || '').slice(0, 300)); process.exit(1); }
console.log(`${sec.toFixed(1)} seconds, one frame every ${(sec / 12).toFixed(1)} s: ${out}`);
