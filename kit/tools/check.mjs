// Checks that this copy of the RV Labs kit is exactly the one the skeleton released: node kit/tools/check.mjs [--json]
// Every file in kit/ must be listed in kit/MANIFEST.json with the same SHA-256, nothing may be missing or extra, and the
// version must agree in kit/VERSION, the manifest and Kit.VERSION in kit/core.js. An app's CI runs it: the app cannot see the
// skeleton, so the manifest that came with the copy is the proof. Never edit kit/ by hand in an app: change the skeleton, then sync.
//   import { verify, manifest } from './check.mjs'   (the skeleton's scripts/sync.mjs and audit.mjs use them)
//   node kit/tools/check.mjs --write                  the skeleton only: writes MANIFEST.json after a change to the kit
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KIT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = 'MANIFEST.json';

// Every file under dir, relative, with forward slashes, sorted. Dot files (.DS_Store) do not count.
export function files(dir) {
  const out = [];
  (function walk(d) {
    for (const f of readdirSync(d)) {
      if (f.startsWith('.')) continue;
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p); else out.push(relative(dir, p).split(sep).join('/'));
    }
  })(dir);
  return out.sort();
}
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

// The manifest the files in dir make now.
export function manifest(dir = KIT_DIR) {
  const version = readFileSync(join(dir, 'VERSION'), 'utf8').trim();
  return { kit: version, files: Object.fromEntries(files(dir).filter((f) => f !== MANIFEST).map((f) => [f, sha(join(dir, f))])) };
}

// { ok, version, problems: [] } for the kit copy in dir.
export function verify(dir = KIT_DIR) {
  const problems = [];
  if (!existsSync(join(dir, MANIFEST))) return { ok: false, version: null, problems: [`no ${MANIFEST}: not a kit copy (node scripts/sync.mjs <app> in the skeleton)`] };
  let m;
  try { m = JSON.parse(readFileSync(join(dir, MANIFEST), 'utf8')); } catch { return { ok: false, version: null, problems: [`${MANIFEST} is not valid JSON`] }; }
  const now = existsSync(join(dir, 'VERSION')) ? manifest(dir) : { kit: null, files: {} };
  if (now.kit !== m.kit) problems.push(`kit/VERSION ${now.kit} != MANIFEST.json ${m.kit}`);
  const core = existsSync(join(dir, 'core.js')) ? readFileSync(join(dir, 'core.js'), 'utf8').match(/Kit\.VERSION = '([^']+)'/)?.[1] : null;
  if (core !== m.kit) problems.push(`Kit.VERSION in core.js ${core} != ${m.kit}`);
  for (const [f, h] of Object.entries(m.files || {})) {
    if (!(f in now.files)) problems.push(`missing: kit/${f}`);
    else if (now.files[f] !== h) problems.push(`changed: kit/${f} (edited by hand? change the skeleton and sync instead)`);
  }
  for (const f of Object.keys(now.files)) if (!(f in (m.files || {}))) problems.push(`extra: kit/${f} (app files do not go in kit/)`);
  return { ok: !problems.length, version: m.kit, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--write')) {
    writeFileSync(join(KIT_DIR, MANIFEST), `${JSON.stringify(manifest(KIT_DIR), null, 2)}\n`);
    console.log(`kit/${MANIFEST} written (kit ${manifest(KIT_DIR).kit})`);
  }
  const r = verify(KIT_DIR);
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else if (r.ok) console.log(`kit: ok (${r.version}, ${Object.keys(manifest(KIT_DIR).files).length} files match the manifest)`);
  else console.error(`kit ${r.version}: ${r.problems.length} problem(s)\n  ${r.problems.join('\n  ')}`);
  process.exitCode = r.ok ? 0 : 1;
}
