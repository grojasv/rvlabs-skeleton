// Moves an RV Labs app to its own address, https://<subdomain>.rvlabs.app/, from the skeleton's folder:
//   node scripts/subdomain.mjs <app folder> [--name gym] [--dry-run] [--local] [--wait 900]
//   node scripts/subdomain.mjs --help     this text; writes nothing. Any other option stops with the usage line, before anything is written.
// Idempotent: run it, commit and push what it wrote, run it again; every run does what is left and says what that is.
//   1. The name: app.json "subdomain", else --name, else the name under the icon ("short") folded to ASCII ("Menú" → menu).
//      A DNS label, not www, and not the custom domain of another of the owner's Pages sites.
//   2. The files (never committed by this tool): app.json "subdomain" and "url"; then the app's own
//      `node kit/tools/app-json.mjs --write`, which writes CNAME, the head tags (og:url, og:image), the manifest and the README's
//      ▶ Play line; then every other place in the app's tracked files that names its old address
//      (https://grojasv.github.io/<repo>/…, also written as a regular expression in a test) gets the new one. The og:url check of
//      the app's own scripts/validate.mjs, when it compares with an address written out (the old one, the template with ${ID},
//      or a new one written by hand), is made to read app.json url instead (1.6.1), as the skeleton's does: no address to change next time.
//      CHANGELOG.md and data/news.json are history: left alone. Other mentions of grojasv.github.io are listed, not changed.
//   3. The path: the app is served from / now, not /<repo>/. It lists anything that depends on the old prefix (manifest start_url,
//      scope and id; absolute paths in pages and in sw.js; any "/<repo>/" in code, tests and docs).
//   4. GitHub (not with --local or --dry-run), once CNAME is on the published branch: Pages on (main, root) if it is off, the custom
//      domain, the certificate (it polls for up to --wait seconds, default 900; when it is not there yet it stops with exit 3:
//      run it again later), HTTPS enforced, and the repo's homepage.
//   5. The live check: https://<sub>.rvlabs.app/ answers 200 with this app's manifest and app.json, http:// redirects to https://,
//      the old https://grojasv.github.io/<repo>/ redirects to the new address, and the certificate covers the name.
// Exit 0 when everything is done and checked, 3 when something is still on its way (push, certificate), 1 on an error.
// The one-time setup it relies on (docs/CONVENTIONS.md § 2): DNS has *.rvlabs.app CNAME grojasv.github.io, and rvlabs.app is a
// verified domain on the grojasv account. A new subdomain needs no DNS work. Moving an app strands what players saved at the old
// address (a new origin has its own storage, and installed icons point at the old one): there is no migration.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { connect } from 'node:tls';
import { foldSubdomain, subdomainProblem, address, derived } from '../kit/tools/app-json.mjs';

const USAGE = 'usage: node scripts/subdomain.mjs <app folder> [--name gym] [--dry-run] [--local] [--wait 900]   (--help: what it does)';
const die = (m) => { console.error(`subdomain: ${m}`); process.exit(1); };
// 1.6.1: the options are read strictly, before anything else happens: --help prints the help and writes nothing, and an option
// it does not know (a typo, --hepl) stops with the usage line instead of being taken for a real run.
const flags = { name: undefined, wait: '900', dry: false, local: false, help: false }, pos = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i], eq = a.match(/^--(name|wait)=(.*)$/);
  if (a === '--help' || a === '-h') flags.help = true;
  else if (a === '--dry-run' || a === '--dry') flags.dry = true;
  else if (a === '--local') flags.local = true;
  else if (eq) flags[eq[1]] = eq[2];
  else if (a === '--name' || a === '--wait') {
    const v = process.argv[++i];
    if (v == null || v.startsWith('-')) die(`${a} needs a value\n${USAGE}`);
    flags[a.slice(2)] = v;
  } else if (a.startsWith('-')) die(`unknown option ${a}\n${USAGE}`);
  else pos.push(a);
}
if (flags.help) {
  const self = readFileSync(new URL(import.meta.url), 'utf8');
  console.log(self.slice(0, self.indexOf('\nimport ')).split('\n').map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
if (pos.length !== 1) die(`${pos.length ? `one app folder, not ${pos.length}` : 'which app?'}\n${USAGE}`);
if (!/^\d+$/.test(flags.wait)) die(`--wait takes seconds, not "${flags.wait}"\n${USAGE}`);
const dry = flags.dry, local = flags.local;
const WAIT = Number(flags.wait) * 1000;
const dir = resolve(pos[0]);
if (!existsSync(join(dir, 'app.json'))) die(`${dir} has no app.json\n${USAGE}`);

const appFile = join(dir, 'app.json');
const appText = readFileSync(appFile, 'utf8');
const app = JSON.parse(appText);
const slug = app.repo?.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/)?.[1] || die('app.json has no repo https://github.com/<owner>/<repo>');
const [owner, repo] = slug.split('/');
if (owner !== 'grojasv') die(`${slug}: rvlabs.app is verified on grojasv's account only`);

const steps = []; // [state, what]: ok, done (changed now), wait, todo (the caller's), fail
const step = (state, what) => { steps.push([state, what]); console.log(`${{ ok: 'ok  ', done: 'done', wait: 'wait', todo: 'todo', fail: 'FAIL', info: '    ' }[state]}  ${what}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 1. the name ----------
const asked = flags.name;
if (app.subdomain && asked && asked !== app.subdomain) die(`app.json already says subdomain "${app.subdomain}". Moving an app again strands its players' data a second time: change app.json by hand if that is really meant.`);
const sub = app.subdomain || asked || foldSubdomain(derived(app).short);
const bad = subdomainProblem(sub);
if (bad) die(`${bad}${asked ? '' : ` (from "${derived(app).short}": pass --name)`}`);
const url = address(sub), host = new URL(url).host;
const OLD = `https://${owner}.github.io/${repo}/`;
console.log(`${app.name} (${slug}): ${OLD} → ${url}${dry ? '  (dry run: nothing is written)' : ''}\n`);

// The app's kit must know the field, or its own npm test fails on "unknown field subdomain".
const appKit = existsSync(join(dir, 'kit/tools/app-json.mjs')) ? readFileSync(join(dir, 'kit/tools/app-json.mjs'), 'utf8') : '';
if (!appKit.includes("'subdomain'")) (dry ? (m) => step('todo', m) : die)(`${repo}'s kit is older than 1.5.1 (no "subdomain" in kit/tools/app-json.mjs): node scripts/sync.mjs ${pos[0]} first (or let the kit-update workflow bring it), then run this again`);

// ---------- GitHub, read side ----------
const gh = (a, { quiet } = {}) => {
  const r = spawnSync('gh', a, { encoding: 'utf8' });
  if (r.status !== 0) { if (quiet) return null; throw new Error(`gh ${a.join(' ')}: ${(r.stderr || r.stdout).trim()}`); }
  return r.stdout;
};
const ghJson = (path) => { const out = gh(['api', path], { quiet: true }); return out == null ? null : JSON.parse(out); };
// Which other Pages site already has this host (rvlabs-website has rvlabs.app; every moved app has its own).
if (!local) {
  const names = JSON.parse(gh(['api', '--paginate', `users/${owner}/repos?per_page=100`, '--jq', '[.[] | select(.has_pages) | .name]']).replace(/\]\s*\[/g, ','));
  for (const n of names.filter((n) => n !== repo)) {
    const c = ghJson(`repos/${owner}/${n}/pages`)?.cname;
    if (c && c.toLowerCase() === host) die(`${host} is already the custom domain of ${owner}/${n}: pick another with --name`);
  }
  step('ok', `${host} is not claimed by another of ${owner}'s ${names.length} Pages sites`);
}

// ---------- 2. the files ----------
const changed = new Set();
const pending = new Map(); // what a dry run would have written, so the next steps read it
const save = (rel, before, after) => { if (after === before) return; changed.add(rel); pending.set(rel, after); if (!dry) writeFileSync(join(dir, rel), after); };
const readNow = (rel) => pending.get(rel) ?? readFileSync(join(dir, rel), 'utf8');
// app.json: "subdomain" goes just before "url", the rest keeps its order and its formatting.
let appOut = appText;
if (app.subdomain == null) appOut = appOut.replace(/^(\s*)"url":/m, `$1"subdomain": "${sub}",\n$1"url":`);
appOut = appOut.replace(/"url":\s*"[^"]*"/, `"url": "${url}"`);
if (appOut === appText) step('ok', `app.json: subdomain "${sub}", url ${url}`);
else { save('app.json', appText, appOut); step('done', `app.json: subdomain "${sub}", url ${url}`); }
if (!dry) {
  const out = execFileSync(process.execPath, [join(dir, 'kit/tools/app-json.mjs'), dir, '--write'], { encoding: 'utf8' });
  const rewrote = out.match(/rewrote (.*)/)?.[1];
  if (rewrote) { rewrote.split(', ').forEach((f) => changed.add(f)); step('done', `app-json --write: ${rewrote}`); } else step('ok', 'app-json: CNAME, head tags, manifest and README already follow app.json');
} else step('info', 'app-json --write would write CNAME, og:url, og:image and the README ▶ Play line');

// Every other place: the app's tracked text files, but the kit, history and binaries.
const tracked = execFileSync('git', ['-C', dir, 'ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const TEXT = /\.(html?|css|m?js|cjs|json|webmanifest|md|txt|ya?ml|svg|sh)$|^CNAME$/;
const HISTORY = /(^|\/)CHANGELOG\.md$|^data\/news\.json$/;
// The skeleton's own tools name the pattern they look for: never rewritten, even when the skeleton moves itself.
const TOOLS = new Set(['scripts/subdomain.mjs', 'scripts/audit.mjs', 'scripts/validate.mjs'].filter(() => app.id === 'rvlabs-skeleton'));
const own = tracked.filter((f) => TEXT.test(f) && !f.startsWith('kit/') && !TOOLS.has(f) && existsSync(join(dir, f)));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const OLD_FULL = new RegExp(`https?://${esc(owner)}\\.github\\.io/(?:${esc(repo)}|\\$\\{ID\\})(?![\\w.-])`, 'g');
const OLD_BARE = new RegExp(`(?<![/\\w.-])${esc(owner)}\\.github\\.io/${esc(repo)}(?![\\w.-])`, 'g');
// The same address written as a regular expression in a test: grojasv\.github\.io\/<repo>
const OLD_RE = new RegExp(`${esc(owner)}\\\\\\.github\\\\\\.io\\\\/${esc(repo)}(?![\\w-])`, 'g');
const NEW_RE = host.replace(/\./g, '\\.');
const left = [];
for (const f of own) {
  const before = readNow(f);
  if (HISTORY.test(f)) { if (before.match(OLD_FULL) || before.match(OLD_BARE)) left.push(`${f}: names the old address (history, left as it is)`); continue; }
  const og = f === 'scripts/validate.mjs' ? ogFromAppJson(before) : { text: before };
  if (og.note) step(og.done ? 'done' : 'todo', `${f}: ${og.note}`);
  const after = og.text.replace(OLD_FULL, `https://${host}`).replace(OLD_BARE, host).replace(OLD_RE, () => NEW_RE);
  if (after !== og.text) { const n = [OLD_FULL, OLD_BARE, OLD_RE].reduce((k, re) => k + (og.text.match(re) || []).length, 0); step('done', `${f}: ${n} old address${n > 1 ? 'es' : ''} → ${host}`); }
  save(f, before, after);
  // Whatever still names github.io: another app's address, or the old origin in a comment. A person decides.
  readNow(f).split('\n').forEach((l, i) => {
    if (l.includes(`${owner}.github.io`)) left.push(`${f}:${i + 1}: ${l.trim().slice(0, 140)}`);
  });
}

// ---------- 3. nothing depends on /<repo>/ ----------
const path = [], mentions = [];
try {
  const m = JSON.parse(readFileSync(join(dir, 'manifest.webmanifest'), 'utf8'));
  for (const k of ['start_url', 'scope', 'id']) if (m[k] != null && (/^\/|^https?:/.test(m[k]) || m[k].includes(`/${repo}`))) path.push(`manifest.webmanifest: ${k} is ${m[k]} (must be relative: ./)`);
} catch { path.push('manifest.webmanifest: missing or not JSON'); }
for (const f of own.filter((f) => !HISTORY.test(f))) {
  const s = readNow(f);
  s.split('\n').forEach((l, i) => {
    const at = `${f}:${i + 1}: ${l.trim().slice(0, 140)}`;
    // "/<repo>/" as a path: not inside github.com/<owner>/<repo>, the old address (reported above) or a word.
    const stripped = l.replace(/github\.com\/[\w.-]+\/[\w.-]+/g, '').replace(/[\w.-]+\.github\.io\/[\w.-]+/g, '');
    if (new RegExp(`(?<![\\w.-])/${esc(repo)}(?:/|['"\`?#]|$)`).test(stripped)) mentions.push(/^(scripts|tests?)\//.test(f) && /assert|expect/.test(l) ? `${at}  (a test: it fails if it expects the repo name in the link)` : at);
    else if (/\.html$/.test(f) && /\b(?:src|href|action)="\/(?!\/)/.test(l)) path.push(`${at}  (absolute path)`);
    else if (f === 'sw.js' && /['"]\/[\w.-][^'"]*['"]/.test(l.replace(/\/\/.*$/, '').replace(/\/(?:[^/\n\\]|\\.)+\/[gimsuy]*/g, ''))) path.push(`${at}  (absolute path in the service worker)`);
  });
}
if (path.length) { step('fail', `${path.length} place(s) depend on the /${repo}/ prefix; the app is served from / now:`); path.forEach((p) => console.log(`        ${p}`)); }
else step('ok', `nothing depends on /${repo}/: manifest start_url, scope and id relative, no absolute paths in pages or sw.js`);
if (mentions.length) { step('info', `"/${repo}/" still appears (a path in a test or a server, or words in a doc: check each one by hand):`); mentions.forEach((p) => console.log(`        ${p}`)); }
if (left.length) { step('info', 'still naming a github.io address (another app, a comment or history: change by hand if it is this app\'s):'); left.forEach((l) => console.log(`        ${l}`)); }

if (dry || local) finish();

// The og:url check of an app's validate.mjs, from an address written out to app.json url (1.6.1). Only a check of the usual shape
// (if (ogUrl && ogUrl !== \`https://…\`) err(…);) whose address is an app address (github.io or rvlabs.app) is rewritten.
function ogFromAppJson(src) {
  const m = src.match(/^([ \t]*)if \(ogUrl && ogUrl !== (`[^`\n]*`|'[^'\n]*'|"[^"\n]*")\) (err\(.*\);)[ \t]*$/m);
  if (!m) return { text: src };
  const lit = m[2].slice(1, -1);
  if (!/^https:\/\/(?:[\w-]+\.github\.io\/[\w.${}-]+|[\w-]+\.rvlabs\.app)\/$/.test(lit)) return { text: src };
  if (!/import\s*\{[^}]*\breadFileSync\b[^}]*\}\s*from\s*['"](?:node:)?fs['"]/.test(src)) return { text: src, note: `its og:url check compares with ${lit}: make it read app.json url (readFileSync is not imported there)` };
  const call = m[3].includes('`') ? m[3].split(lit).join('app.json url ${appJsonUrl}') : m[3];
  const decl = /\bappJsonUrl\b/.test(src) ? '' : `${m[1]}const appJsonUrl = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).url; // the app's address (app.json url)\n`;
  return { text: src.replace(m[0], `${decl}${m[1]}if (ogUrl && ogUrl !== appJsonUrl) ${call}`), done: true, note: `the og:url check reads app.json url (it compared with ${lit})` };
}

// ---------- 4. GitHub ----------
const branchOf = (p) => p?.source?.branch || 'main';
let pages = ghJson(`repos/${slug}/pages`);
const remoteCname = (() => {
  const c = ghJson(`repos/${slug}/contents/CNAME?ref=${branchOf(pages)}`);
  return c?.content ? Buffer.from(c.content, 'base64').toString('utf8').trim() : null;
})();
const localDirty = execFileSync('git', ['-C', dir, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
if (remoteCname !== host) {
  step('todo', `CNAME on ${slug}@${branchOf(pages)} is ${remoteCname ? `"${remoteCname}"` : 'missing'}: commit and push what this run wrote${localDirty ? ' (the tree has changes)' : ''}, then run this again`);
  finish();
}
step('ok', `CNAME ${host} is on ${slug}@${branchOf(pages)}`);
if (!pages) {
  gh(['api', '-X', 'POST', `repos/${slug}/pages`, '-f', 'build_type=legacy', '-f', 'source[branch]=main', '-f', 'source[path]=/']);
  pages = ghJson(`repos/${slug}/pages`);
  step('done', 'GitHub Pages turned on (main, root)');
}
if ((pages.cname || '').toLowerCase() !== host) {
  gh(['api', '-X', 'PUT', `repos/${slug}/pages`, '-f', `cname=${host}`]);
  step('done', `Pages custom domain set to ${host} (it was ${pages.cname || 'none'})`);
} else step('ok', `Pages custom domain is ${host}`);

// The certificate: GitHub asks Let's Encrypt once the domain is set and the DNS answers; usually minutes.
const t0 = Date.now();
let cert = null, last = '';
for (;;) {
  pages = ghJson(`repos/${slug}/pages`);
  cert = pages?.https_certificate;
  if (cert?.state === 'approved' && (cert.domains || []).includes(host)) break;
  const now = `${cert?.state || 'none yet'}${cert?.description ? `: ${cert.description}` : ''}`;
  if (now !== last) { console.log(`        certificate: ${now} (${Math.round((Date.now() - t0) / 1000)} s)`); last = now; }
  if (Date.now() - t0 > WAIT) {
    const health = ghJson(`repos/${slug}/pages/health`);
    if (health?.domain) console.log(`        health: dns_resolves ${health.domain.dns_resolves}, is_https_eligible ${health.domain.is_https_eligible}, enforces_https ${health.domain.enforces_https}`);
    step('wait', `no certificate for ${host} after ${Math.round(WAIT / 1000)} s (state ${cert?.state || 'none'}): run this again later, it carries on from here`);
    finish();
  }
  await sleep(15000);
}
step('ok', `certificate approved for ${cert.domains.join(', ')}, expires ${cert.expires_at}${Date.now() - t0 > 20000 ? ` (waited ${Math.round((Date.now() - t0) / 1000)} s)` : ''}`);
if (!pages.https_enforced) {
  // Right after the certificate, GitHub can still refuse for a little while ("The certificate does not exist yet").
  for (let i = 0; ; i++) {
    const r = spawnSync('gh', ['api', '-X', 'PUT', `repos/${slug}/pages`, '-F', 'https_enforced=true'], { encoding: 'utf8' });
    if (r.status === 0) { step('done', 'HTTPS enforced'); break; }
    if (i >= 20) { step('wait', `HTTPS not enforced yet (${(r.stderr || r.stdout).trim()}): run this again later`); finish(); }
    await sleep(15000);
  }
} else step('ok', 'HTTPS enforced');
const home = JSON.parse(gh(['repo', 'view', slug, '--json', 'homepageUrl'])).homepageUrl;
if (home !== url) { gh(['repo', 'edit', slug, '--homepage', url]); step('done', `repo homepage → ${url} (was ${home || 'empty'})`); }
else step('ok', `repo homepage is ${url}`);

// ---------- 5. the live check ----------
const get = async (u, o = {}) => { try { return await fetch(u, { redirect: 'manual', cache: 'no-store', ...o }); } catch (e) { return { status: 0, error: e.cause?.code || e.message, headers: new Map() }; } };
// Pages builds after the push and after the domain changes: give the site a few minutes to serve this commit at the new host.
const want = derived(JSON.parse(readFileSync(appFile, 'utf8')));
let root, man, live;
for (const t1 = Date.now(); ;) {
  root = await get(url);
  man = root.status === 200 ? await get(`${url}manifest.webmanifest`) : null;
  const m = man?.status === 200 ? await man.json().catch(() => null) : null;
  const aj = m ? await get(`${url}app.json`).then((r) => (r.status === 200 ? r.json() : null)).catch(() => null) : null;
  live = { m, aj };
  if (m?.short_name === want.short && aj?.url === url) break;
  if (Date.now() - t1 > Math.min(WAIT, 600000)) break;
  await sleep(15000);
}
if (root.status === 200) step('ok', `GET ${url} → 200`); else step('fail', `GET ${url} → ${root.status || root.error}`);
if (live.m?.short_name === want.short && live.m?.start_url === './') step('ok', `manifest.webmanifest: short_name "${live.m.short_name}", start_url ${live.m.start_url}, scope ${live.m.scope}`);
else step('fail', `manifest.webmanifest at ${url} is not this app's (${live.m ? `short_name ${live.m.short_name}` : 'none'})`);
if (live.aj?.url === url) step('ok', `app.json at ${url} says url ${url} (this commit is live)`); else step('wait', `app.json at ${url} says ${live.aj?.url || 'nothing'}: the push has not been built yet; run this again in a few minutes`);
// GitHub takes a minute or two to start redirecting http:// once HTTPS is enforced.
let http, httpTo;
for (const t2 = Date.now(); ;) {
  http = await get(`http://${host}/`); httpTo = http.headers.get?.('location');
  if (([301, 308].includes(http.status) && httpTo === url) || Date.now() - t2 > Math.min(WAIT, 300000)) break;
  await sleep(15000);
}
if ([301, 308].includes(http.status) && httpTo === url) step('ok', `GET http://${host}/ → ${http.status} ${httpTo}`); else step('fail', `GET http://${host}/ → ${http.status || http.error} ${httpTo || ''}`);
const old = await get(OLD), oldTo = old.headers.get?.('location');
if ([301, 302, 308].includes(old.status) && oldTo?.replace(/^http:/, 'https:') === url) step('ok', `GET ${OLD} → ${old.status} ${oldTo}`);
else step('fail', `GET ${OLD} → ${old.status || old.error} ${oldTo || ''} (wanted a redirect to ${url})`);
const deep = await get(`${OLD}manifest.webmanifest`), deepTo = deep.headers.get?.('location');
if ([301, 302, 308].includes(deep.status) && deepTo?.replace(/^http:/, 'https:') === `${url}manifest.webmanifest`) step('ok', `the old deep links redirect too (…/${repo}/manifest.webmanifest → ${deep.status} ${deepTo})`);
else step('fail', `GET ${OLD}manifest.webmanifest → ${deep.status || deep.error} ${deepTo || ''}`);
const peer = await new Promise((done) => {
  const s = connect({ host, port: 443, servername: host }, () => { const c = s.getPeerCertificate(); done({ ok: s.authorized, c, err: s.authorizationError }); s.end(); });
  s.on('error', (e) => done({ ok: false, err: e.message }));
});
if (peer.ok) step('ok', `TLS: ${peer.c.subject?.CN} by ${peer.c.issuer?.O} ${peer.c.issuer?.CN}, ${peer.c.valid_from} to ${peer.c.valid_to}`);
else step('fail', `TLS for ${host}: ${peer.err}`);
finish();

function finish() {
  const n = (s) => steps.filter(([x]) => x === s).length;
  console.log(`\n${app.name} → ${url}: ${n('ok')} ok, ${n('done')} done now, ${n('todo') + n('wait')} to come, ${n('fail')} failed.`);
  if (changed.size) {
    console.log(`\n${dry ? 'Would write' : 'Wrote (not committed)'}: ${[...changed].join(', ')}.
Next, in ${dir}:
  1. npm test
  2. a release: node kit/tools/release.mjs --patch --note "New address: ${url} (the old one redirects)"
     and a line in data/news.json if players should hear it
  3. git add -A && git commit, then push
  4. node <skeleton>/scripts/subdomain.mjs ${dir}   (sets the domain on GitHub, waits for the certificate, checks it live)`);
  }
  process.exit(n('fail') ? 1 : n('todo') + n('wait') ? 3 : 0);
}
