// The kit-update workflow's work, run from a clone of the skeleton against an app (.github/workflows/kit-update.yml):
//   node scripts/kit-update.mjs <app folder> --plan     compare the app's kit with this skeleton's → action, from, to (key=value lines)
//   node scripts/kit-update.mjs <app folder> [--dry]    when the plan says update: sync the kit (scripts/sync.mjs), then release a
//                                                       patch of the app (kit/tools/release.mjs) with the entry "Kit x.y.z" → version, files
// Actions: update (a newer kit, same major version), none (the same kit), major (a newer major version: never applied by itself),
// ahead (the app's kit is newer than this skeleton's: nothing to do), nokit (the app has no kit/VERSION), self (this is the skeleton).
// Its output is key=value lines, ready for $GITHUB_OUTPUT. The tests (the kit check, npm test) run afterwards in the workflow:
// only if they pass is anything committed.
//   import { plan, compare } from './kit-update.mjs'
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { release, cmp } from '../kit/tools/release.mjs';

const SKELETON = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIT_DOC = 'https://github.com/grojasv/rvlabs-skeleton/blob/main/docs/KIT.md';

// The app's kit version against the skeleton's → 'update' | 'none' | 'major' | 'ahead' | 'nokit'
export function compare(app, skeleton) {
  if (!app) return 'nokit';
  const c = cmp(app, skeleton);
  if (c === 0) return 'none';
  if (c > 0) return 'ahead';
  return Number(skeleton.split('.')[0]) > Number(app.split('.')[0]) ? 'major' : 'update';
}
const version = (dir) => (existsSync(join(dir, 'kit', 'VERSION')) ? readFileSync(join(dir, 'kit', 'VERSION'), 'utf8').trim() : null);
export function plan(appDir, skeletonDir = SKELETON) {
  const to = version(skeletonDir), from = version(appDir);
  let id = null;
  try { id = JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8')).id; } catch { /* no app.json: the release says so */ }
  if (id === 'rvlabs-skeleton' || resolve(appDir) === resolve(skeletonDir)) return { action: 'self', from, to };
  return { action: compare(from, to), from, to };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const app = resolve(args.find((a) => !a.startsWith('--')) || '.');
  const out = (o) => console.log(Object.entries(o).map(([k, v]) => `${k}=${v ?? ''}`).join('\n'));
  try {
    const p = plan(app);
    if (args.includes('--plan')) { out(p); process.exit(0); }
    if (p.action !== 'update') { out({ ...p, version: '', files: '' }); process.exit(0); }
    const dry = args.includes('--dry');
    // The sync talks on stderr here, so stdout stays key=value lines.
    execFileSync(process.execPath, [join(SKELETON, 'scripts', 'sync.mjs'), app, ...(dry ? ['--dry'] : [])], { stdio: ['ignore', 2, 2] });
    const r = release(app, {
      kind: 'patch', dry,
      notes: [`**Kit ${p.to}** (from ${p.from}), installed by the kit-update workflow after this app's tests passed with it. What changed: [the skeleton's docs/KIT.md](${KIT_DOC}).`],
    });
    out({ ...p, version: r.to, files: r.files.join(' ') });
  } catch (e) { console.error(e.message); process.exit(1); }
}
