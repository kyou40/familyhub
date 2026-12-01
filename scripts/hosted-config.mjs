// Writes a copy of supabase/config.jsonc that is safe to push to the hosted project:
// the local-only auth.sms.test_otp map is removed (a remotes override cannot clear
// a map, because maps merge). Usage:
//   node scripts/hosted-config.mjs <outDir>
//   supabase config diff --workdir <outDir> --remote=<ref>
//   supabase config push --workdir <outDir> --remote=<ref>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Strips // and block comments outside strings, then trailing commas. */
export function parseJsonc(text) {
  const noComments = text.replace(
    /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (_m, str) => str ?? '',
  );
  return JSON.parse(noComments.replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (m, str, end) => str ?? end));
}

export function hostedConfig(config) {
  const copy = structuredClone(config);
  if (copy.auth?.sms) delete copy.auth.sms.test_otp;
  return copy;
}

const outDir = process.argv[2];
if (outDir) {
  const config = parseJsonc(readFileSync('supabase/config.jsonc', 'utf8'));
  mkdirSync(join(outDir, 'supabase'), { recursive: true });
  writeFileSync(
    join(outDir, 'supabase', 'config.jsonc'),
    JSON.stringify(hostedConfig(config), null, 2) + '\n',
  );
  console.log(`wrote ${join(outDir, 'supabase', 'config.jsonc')}`);
}
