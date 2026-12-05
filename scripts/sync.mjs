// Copies the RV Labs kit (kit/) from the skeleton into apps, vendored: node scripts/sync.mjs <app folder>… [--check] [--dry]
// It writes only inside <app>/kit/: every file the kit's MANIFEST.json lists, the manifest itself (which stamps the kit version
// and a SHA-256 per file), and it removes the files an earlier sync wrote (listed in the app's old kit/MANIFEST.json) that the
// kit no longer has. A file in kit/ that no sync wrote is never deleted: it is reported (kit/tools/check.mjs fails on it until
// the app moves it out). Everything else is app-owned and never touched: app.json, data/, speech/, the app's code and CSS,
// sw.js, index.html, package.json, .github/ (but for --workflow, below). After a sync it says what the app still has to do
// (a missing script tag or service worker entry, the version bump) and the app's own CI proves the copy with
// node kit/tools/check.mjs.
//   --check  change nothing; exit 1 when an app's kit/ differs from the skeleton's (or is missing)
//   --dry    print what a sync would change, change nothing
//   --workflow  also install the skeleton's .github/workflows/kit-update.yml in the app (the kit then updates itself: docs/KIT.md).
//            The only file outside kit/ a sync ever writes, and only when asked. Without it, a sync says when the app's copy is
//            missing or differs.
// The skeleton's own kit must verify first (node kit/tools/check.mjs --write after changing it), so a stale manifest never ships.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { KIT_DIR, verify, files } from '../kit/tools/check.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check'), dry = args.includes('--dry') || check, workflow = args.includes('--workflow');
const WORKFLOW = '.github/workflows/kit-update.yml';
const workflowText = readFileSync(join(KIT_DIR, '..', WORKFLOW), 'utf8');
// The app's kit-update workflow: installed when asked, else only reported.
function kitUpdate(app, name) {
  const to = join(app, WORKFLOW);
  const have = existsSync(to) ? readFileSync(to, 'utf8') : null;
  if (have === workflowText) return;
  if (workflow && !dry) { mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, workflowText); console.log(`${name}: ${have == null ? 'installed' : 'updated'} ${WORKFLOW}`); return; }
  console.log(`  ${have == null ? 'no' : 'an older'} ${WORKFLOW}${workflow ? ' (dry run)' : ': node scripts/sync.mjs --workflow <app> installs it (the kit then updates itself)'}`);
}
const apps = args.filter((a) => !a.startsWith('--')).map((a) => resolve(a));
if (!apps.length) { console.error('usage: node scripts/sync.mjs <app folder>… [--check] [--dry]'); process.exit(2); }

const own = verify(KIT_DIR);
if (!own.ok) { console.error(`the skeleton's kit does not match its manifest (node kit/tools/check.mjs --write):\n  ${own.problems.join('\n  ')}`); process.exit(2); }
const MANIFEST = JSON.parse(readFileSync(join(KIT_DIR, 'MANIFEST.json'), 'utf8'));
const wanted = [...Object.keys(MANIFEST.files), 'MANIFEST.json'];
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const same = (a, b) => existsSync(b) && sha(a) === sha(b);

let differs = 0;
for (const app of apps) {
  if (!existsSync(join(app, 'index.html'))) { console.error(`${app}: no index.html, not an app`); process.exitCode = 2; continue; }
  if (resolve(app) === resolve(KIT_DIR, '..')) { console.log(`${app}: the skeleton itself, nothing to do`); continue; }
  const kit = join(app, 'kit');
  const had = existsSync(join(kit, 'VERSION')) ? readFileSync(join(kit, 'VERSION'), 'utf8').trim() : null;
  const add = [], change = [], remove = [], foreign = [];
  let before = {};
  try { before = JSON.parse(readFileSync(join(kit, 'MANIFEST.json'), 'utf8')).files || {}; } catch { /* a first sync */ }
  for (const f of wanted) {
    const to = join(kit, f);
    if (!existsSync(to)) add.push(f); else if (!same(join(KIT_DIR, f), to)) change.push(f);
  }
  if (existsSync(kit)) for (const f of files(kit)) if (!wanted.includes(f)) (f in before ? remove : foreign).push(f);
  const n = add.length + change.length + remove.length;
  const name = app.split('/').pop();
  const warnForeign = () => { if (foreign.length) console.log(`  left alone (not written by a sync; move them out of kit/, the kit check fails on them): ${foreign.map((f) => `kit/${f}`).join(', ')}`); };
  if (!n) { console.log(`${name}: kit ${MANIFEST.kit}, up to date`); warnForeign(); kitUpdate(app, name); if (foreign.length && check) differs++; continue; }
  differs++;
  console.log(`${name}: kit ${had || 'none'} → ${MANIFEST.kit}${dry ? (check ? ' (differs)' : ' (dry run)') : ''}`);
  for (const [sign, list] of [['+', add], ['~', change], ['-', remove]]) for (const f of list) console.log(`  ${sign} kit/${f}`);
  warnForeign();
  kitUpdate(app, name);
  if (dry) continue;
  for (const f of [...add, ...change]) { mkdirSync(dirname(join(kit, f)), { recursive: true }); writeFileSync(join(kit, f), readFileSync(join(KIT_DIR, f))); }
  for (const f of remove) rmSync(join(kit, f));
  for (const d of ['tools']) { const p = join(kit, d); if (existsSync(p) && !readdirSync(p).length) rmSync(p, { recursive: true }); }
  const r = verify(kit);
  if (!r.ok && !foreign.length) { console.error(`  the copy does not verify: ${r.problems.join('; ')}`); process.exitCode = 1; continue; }

  // What the app still owns: tell, never edit.
  const read = (f) => (existsSync(join(app, f)) ? readFileSync(join(app, f), 'utf8') : '');
  const pages = [read('index.html'), ...(existsSync(join(app, 'games')) ? readdirSync(join(app, 'games')).map((g) => read(`games/${g}/index.html`)) : [])].join('\n');
  const sw = read('sw.js');
  const runtime = wanted.filter((f) => /^[\w-]+\.(js|css)$/.test(f));
  const notLoaded = runtime.filter((f) => !pages.includes(`kit/${f}`));
  const notCached = runtime.filter((f) => pages.includes(`kit/${f}`) && !sw.includes(`kit/${f}`));
  const todo = [];
  if (notLoaded.length) todo.push(`not loaded by any page (fine if the app does not use them): ${notLoaded.map((f) => `kit/${f}`).join(', ')}`);
  if (notCached.length) todo.push(`add to the SHELL list in sw.js: ${notCached.map((f) => `'kit/${f}'`).join(', ')}`);
  todo.push('bump the app version (app.js, sw.js CACHE, CHANGELOG.md), then run the app\'s npm test and look at it in a browser');
  console.log(todo.map((t) => `  then: ${t}`).join('\n'));
}
if (check && differs) { console.error(`\n${differs} app(s) differ from the skeleton's kit ${MANIFEST.kit}: node scripts/sync.mjs <app>`); process.exitCode = 1; }
