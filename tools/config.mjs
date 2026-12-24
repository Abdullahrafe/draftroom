// The office's own settings: office.config.json in the project folder.
import { readFileSync } from 'node:fs';
export const config = (() => { try { return JSON.parse(readFileSync(new URL('../office.config.json', import.meta.url), 'utf8')); } catch { return {}; } })();
