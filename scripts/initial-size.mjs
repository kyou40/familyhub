// NFR-02 check: gzip size of the JavaScript loaded for the first screen
// (the entry chunk plus everything it imports statically). Run after `npm run build`.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dir = new URL('../dist/assets/', import.meta.url);
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const entry = /assets\/(index-[^"]+\.js)/.exec(html)?.[1];
if (!entry) throw new Error('entry chunk not found');
const files = new Set(readdirSync(dir));

const seen = new Set();
function walk(name) {
  if (seen.has(name) || !files.has(name)) return;
  seen.add(name);
  const code = readFileSync(new URL(name, dir), 'utf8');
  // Static imports only: `import ... from "./x.js"` and bare `import "./x.js"`, not import().
  for (const m of code.matchAll(/(?:^|[;}\s])import\s*(?:[^'"()]*?from\s*)?["']\.\/([^"']+\.js)["']/g)) walk(m[1]);
}
walk(entry);
let total = 0;
for (const f of seen) total += gzipSync(readFileSync(new URL(f, dir))).length;
const css = [...files].filter((f) => f.endsWith('.css'));
const cssGz = css.reduce((n, f) => n + gzipSync(readFileSync(new URL(f, dir))).length, 0);
console.log(`initial JS: ${seen.size} files, ${(total / 1024).toFixed(1)} KB gzip; CSS ${(cssGz / 1024).toFixed(1)} KB gzip`);
