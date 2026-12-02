// Merge keys into src/i18n/en.json: node scripts/i18n-set.mjs <patch.json>
// The patch is a nested object; existing keys are overwritten, order is kept.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../src/i18n/en.json', import.meta.url);
const target = JSON.parse(readFileSync(file, 'utf8'));
const patch = JSON.parse(readFileSync(process.argv[2], 'utf8'));

function merge(into, from) {
  for (const [k, v] of Object.entries(from)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      into[k] = into[k] && typeof into[k] === 'object' ? into[k] : {};
      merge(into[k], v);
    } else into[k] = v;
  }
}
merge(target, patch);
writeFileSync(file, JSON.stringify(target, null, 2) + '\n');
console.log('en.json updated');
