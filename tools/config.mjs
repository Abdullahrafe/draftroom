// The office's own settings: office.config.json in the project folder.
import { readFileSync } from 'node:fs';

const KNOWN = ['studio', 'about', 'blockedFolders', 'protectedFolders', 'figmaConnectorIds', 'country', 'ffmpeg', 'python', 'chrome'];
// problem: '' when the file is fine or simply not there. A broken file or a misspelled name would drop a blocked folder without a word.
export function readConfig(file) {
  try {
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const odd = Object.keys(config).filter(k => !KNOWN.includes(k));
    return { config, problem: odd.length ? 'has a setting name the office does not know: ' + odd.join(', ') : '' };
  } catch (e) { return { config: {}, problem: e.code === 'ENOENT' ? '' : 'cannot be read (use forward slashes in paths): ' + e.message }; }
}
export const { config, problem } = readConfig(new URL('../office.config.json', import.meta.url));
