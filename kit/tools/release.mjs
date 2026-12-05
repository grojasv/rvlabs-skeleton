// Releases a new version of an RV Labs app: bumps it in every place the conventions keep it, and adds the CHANGELOG.md entry.
//   node kit/tools/release.mjs [app folder] --patch | --minor | --major | --to x.y.z  [--note "…"]… [--section Changed] [--date YYYY-MM-DD] [--dry] [--json]
// The places (the ones scripts/validate.mjs and kit/tools/app-json.mjs check):
//   VERSION      `const VERSION = 'x.y.z'` in app.js (a single app) or shared/app.js (a hub): exactly one of them, exactly once
//   sw.js        `const CACHE = '<id>-x.y.z'`, where <id> is app.json's id
//   CHANGELOG.md a new `## [x.y.z] - YYYY-MM-DD` section above the newest one, in the same heading style (` - ` or ` — `), with
//                the notes and the line "Service worker cache `<id>-x.y.z`."
// It never guesses: when the version lives anywhere else, the three disagree, or the changelog starts with an Unreleased section,
// it fails with what it found and changes nothing (release that app by hand). The date is today in Spain unless --date says.
// data/news.json is left alone: a line there is for what a player would notice, written by a person.
//   import { inspect, bump, release } from './release.mjs'   (the skeleton's scripts/kit-update.mjs uses them)
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const VERSION_RE = /const VERSION = (['"])(\d+\.\d+\.\d+)\1/g;
const HEADING = /^## \[([^\]]+)\]( [-—–] )?(\d{4}-\d{2}-\d{2})?.*$/m;

export function bump(v, kind) {
  const m = SEMVER.exec(v || '');
  if (!m) throw new Error(`not a version: ${v}`);
  const [a, b, c] = m.slice(1).map(Number);
  if (kind === 'major') return `${a + 1}.0.0`;
  if (kind === 'minor') return `${a}.${b + 1}.0`;
  if (kind === 'patch') return `${a}.${b}.${c + 1}`;
  throw new Error(`--patch, --minor, --major or --to x.y.z, not ${kind}`);
}
// -1, 0 or 1
export function cmp(x, y) {
  const a = SEMVER.exec(x || ''), b = SEMVER.exec(y || '');
  if (!a || !b) throw new Error(`not a version: ${a ? y : x}`);
  for (let i = 1; i <= 3; i++) if (+a[i] !== +b[i]) return +a[i] < +b[i] ? -1 : 1;
  return 0;
}
export const today = (tz = 'Europe/Madrid') => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// Every .js file of the app outside kit/, node_modules/ and the dot folders: where a VERSION could hide.
function jsFiles(dir) {
  const out = [];
  (function walk(d) {
    for (const f of readdirSync(join(dir, d))) {
      if (f.startsWith('.') || (d === '.' && ['node_modules', 'kit', 'speech', 'raw'].includes(f))) continue;
      const p = d === '.' ? f : `${d}/${f}`;
      if (statSync(join(dir, p)).isDirectory()) walk(p); else if (/\.m?js$/.test(f) && !p.startsWith('scripts/')) out.push(p);
    }
  })('.');
  return out;
}

// What the app's version looks like now, and every problem that stops a release. → { ok, problems, id, version, versionFile, sep, … }
export function inspect(dir) {
  const problems = [];
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : null);
  let id = null;
  const appJson = read('app.json');
  if (appJson == null) problems.push('no app.json: the cache name comes from its id');
  else { try { id = JSON.parse(appJson).id || null; } catch { problems.push('app.json is not valid JSON'); } if (appJson && !id) problems.push('app.json has no id'); }

  // VERSION: in app.js or shared/app.js, once.
  const found = jsFiles(dir).map((f) => ({ f, m: [...(read(f) || '').matchAll(VERSION_RE)] })).filter((x) => x.m.length);
  const usual = found.filter((x) => x.f === 'app.js' || x.f === 'shared/app.js');
  let version = null, versionFile = null;
  if (!found.length) problems.push('no `const VERSION = \'x.y.z\'` in app.js or shared/app.js: where does this app keep its version? Release it by hand');
  else if (!usual.length) problems.push(`VERSION lives in ${found.map((x) => x.f).join(', ')}, not in app.js or shared/app.js: an unusual place, release it by hand`);
  else if (usual.length > 1) problems.push('both app.js and shared/app.js have a VERSION: which one is the app\'s? Release it by hand');
  else if (usual[0].m.length > 1) problems.push(`${usual[0].f} has ${usual[0].m.length} VERSION lines: release it by hand`);
  else {
    versionFile = usual[0].f; version = usual[0].m[0][2];
    const others = found.filter((x) => x !== usual[0]);
    if (others.length) problems.push(`another VERSION in ${others.map((x) => x.f).join(', ')}: which one counts? Release it by hand`);
  }

  // sw.js CACHE = '<id>-<version>'
  const sw = read('sw.js');
  const caches = sw ? [...sw.matchAll(/const CACHE = (['"])([^'"]+)\1/g)] : [];
  if (sw == null) problems.push('no sw.js');
  else if (caches.length !== 1) problems.push(`sw.js: expected one \`const CACHE = '<id>-x.y.z'\`, found ${caches.length}`);
  else if (id && version && caches[0][2] !== `${id}-${version}`) problems.push(`sw.js CACHE is '${caches[0][2]}', not '${id}-${version}': fix that first (node scripts/validate.mjs says the same)`);

  // CHANGELOG.md: the newest section is this version.
  const log = read('CHANGELOG.md');
  let sep = ' - ';
  if (log == null) problems.push('no CHANGELOG.md');
  else {
    const h = HEADING.exec(log);
    if (!h) problems.push('CHANGELOG.md has no `## [x.y.z] - YYYY-MM-DD` section');
    else if (!SEMVER.test(h[1])) problems.push(`CHANGELOG.md starts with "## [${h[1]}]": move it into a release by hand first`);
    else {
      if (!h[2] || !h[3]) problems.push(`CHANGELOG.md: the newest heading "${h[0]}" is not "## [x.y.z] - YYYY-MM-DD"`);
      else sep = h[2];
      if (version && h[1] !== version) problems.push(`CHANGELOG.md's newest section is ${h[1]}, ${versionFile} says ${version}: fix that first`);
    }
  }
  return { ok: !problems.length, problems, id, version, versionFile, sep };
}

// Bumps and writes. opts: { kind: 'patch' | 'minor' | 'major' } or { to }, notes: [lines], section = 'Changed', date, dry.
// → { from, to, files: [paths it changed] }. Throws with every problem when it cannot.
export function release(dir, opts = {}) {
  dir = resolve(dir);
  const s = inspect(dir);
  if (!s.ok) throw new Error(`release: cannot release ${dir}:\n  ${s.problems.join('\n  ')}`);
  const to = opts.to || bump(s.version, opts.kind || 'patch');
  if (!SEMVER.test(to)) throw new Error(`release: ${to} is not x.y.z`);
  if (cmp(to, s.version) <= 0) throw new Error(`release: ${to} is not newer than ${s.version}`);
  const date = opts.date || today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`release: the date ${date} is not YYYY-MM-DD`);
  const notes = [].concat(opts.notes || []).filter(Boolean);
  if (!notes.length) throw new Error('release: say what changed (--note "…")');
  const read = (f) => readFileSync(join(dir, f), 'utf8');
  const files = new Map();
  files.set(s.versionFile, read(s.versionFile).replace(VERSION_RE, (m, q) => `const VERSION = ${q}${to}${q}`));
  files.set('sw.js', read('sw.js').replace(/const CACHE = (['"])[^'"]+\1/, (m, q) => `const CACHE = ${q}${s.id}-${to}${q}`));
  const log = read('CHANGELOG.md');
  const at = log.search(/^## \[/m);
  const entry = `## [${to}]${s.sep}${date}\n### ${opts.section || 'Changed'}\n${notes.map((n) => `- ${n}`).join('\n')}\n- Service worker cache \`${s.id}-${to}\`.\n\n`;
  files.set('CHANGELOG.md', log.slice(0, at) + entry + log.slice(at));
  if (!opts.dry) for (const [f, text] of files) writeFileSync(join(dir, f), text);
  const after = opts.dry ? null : inspect(dir);
  if (after && (!after.ok || after.version !== to)) throw new Error(`release: wrote ${to}, but the app does not agree with itself now:\n  ${after.problems.join('\n  ')}`);
  return { from: s.version, to, date, files: [...files.keys()] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const val = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
  const notes = args.flatMap((a, i) => (a === '--note' ? [args[i + 1]] : []));
  const valued = new Set(['--to', '--note', '--section', '--date']);
  const dir = resolve(args.find((a, i) => !a.startsWith('--') && !valued.has(args[i - 1])) || join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const kind = ['patch', 'minor', 'major'].find((k) => args.includes(`--${k}`));
  try {
    if (!kind && !val('to')) throw new Error('release: --patch, --minor, --major or --to x.y.z');
    const r = release(dir, { kind, to: val('to'), notes, section: val('section'), date: val('date'), dry: args.includes('--dry') });
    if (args.includes('--json')) console.log(JSON.stringify(r));
    else console.log(`release: ${relative(process.cwd(), dir) || '.'} ${r.from} → ${r.to}${args.includes('--dry') ? ' (dry run, nothing written)' : ''}: ${r.files.join(', ')}`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
