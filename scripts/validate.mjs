// Checks the data, the strings, the version and the shell: node scripts/validate.mjs
// - data/*.json: every user-facing text has ES, CA and EN; mixes and news are well formed
// - data/lines.json: spoken lines are short (12 words at most), with no emoji or symbols, same pools in every language
// - every { es, ca, en } string in the app's scripts has all three languages
// - one version in app.js, CHANGELOG.md and the service worker's cache name; one id for storage, intro and cache
// - every file in the service worker's SHELL exists, and every file index.html loads is in SHELL
// - index.html has the tags in docs/CONVENTIONS.md, icons/og.png is 1200 × 630, and the icons are the ones kit/tools/icons.mjs makes
// - the address (kit 1.5.1): app.json url is https://<subdomain>.rvlabs.app/, og:url and CNAME agree, and no file still names the
//   app's old github.io address (CHANGELOG.md and data/news.json are history and may)
// - the language switch is the kit's (no data-lang buttons or .langs styles of the app's own) and the first open follows the phone (kit 1.5)
// - the speech bubble is the kit's (.kit-bubble with data-tail; no tail, outline or shadow of the app's own) (kit 1.5)
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIcons } from '../kit/tools/icons.mjs';
import { langProblems } from '../kit/tools/langs.mjs';
import { bubbleProblems } from '../kit/tools/bubble.mjs';
import { address } from '../kit/tools/app-json.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const LANGS = ['es', 'ca', 'en'];
const errors = [];
const err = (m) => errors.push(m);
const words = (s) => s.trim().split(/\s+/).length;
const tri = (o, where) => { for (const l of LANGS) if (!o || typeof o[l] !== 'string' || !o[l].trim()) err(`${where}: missing ${l}`); };

// ---------- every { es } object in data/ has ca and en ----------
const dataFiles = readdirSync(join(root, 'data')).filter((f) => f.endsWith('.json'));
function walk(v, where) {
  if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
  else if (v && typeof v === 'object') {
    if ('es' in v) for (const l of LANGS) if (!(l in v)) err(`${where}: has es but no ${l}`);
    for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  }
}
for (const f of dataFiles) walk(json(`data/${f}`), f);

// ---------- spoken lines ----------
const lines = json('data/lines.json');
const SYMBOL = /[%°#@&*/<>=+~|\\]|\d/; // text-to-speech reads symbols and numbers badly: spell them out
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
for (const [key, pool] of Object.entries(lines)) {
  for (const l of LANGS) {
    if (!Array.isArray(pool[l]) || !pool[l].length) { err(`lines ${key}: no ${l} lines`); continue; }
    if (pool[l].length !== pool.es.length) err(`lines ${key}: ${l} has ${pool[l].length} lines, es has ${pool.es.length}`);
    pool[l].forEach((s, i) => {
      if (words(s) > 12) err(`lines ${key}.${l}: over 12 words: ${s}`);
      if (/\p{Extended_Pictographic}/u.test(s)) err(`lines ${key}.${l}: emoji: ${s}`);
      if (SYMBOL.test(s.replace(/\{\w+\}/g, ''))) err(`lines ${key}.${l}: symbol or digit: ${s}`);
      if (holes(s) !== holes(pool.es[i] || '')) err(`lines ${key}.${l}[${i}]: placeholders differ from es`);
    });
  }
}

// ---------- the example feature's data (delete with lab.js) ----------
if (existsSync(join(root, 'data/mixes.json'))) {
  const { elements = {}, results = [] } = json('data/mixes.json');
  for (const [id, el] of Object.entries(elements)) {
    tri(el.name, `element ${id} name`);
    if (!/^#[0-9a-f]{6}$/i.test(el.color || '')) err(`element ${id}: color must be #rrggbb`);
    if (!el.emoji) err(`element ${id}: no emoji`);
  }
  const ids = new Set(), nums = new Set(), pairs = new Set();
  for (const r of results) {
    const w = `result ${r.id}`;
    if (!/^[a-z0-9-]+$/.test(r.id || '') || ids.has(r.id)) err(`${w}: id missing, not kebab-case or repeated`);
    if (!Number.isInteger(r.n) || r.n < 1 || nums.has(r.n)) err(`${w}: n missing or repeated (numbers are never reused)`);
    ids.add(r.id); nums.add(r.n);
    tri(r.name, `${w} name`);
    if (!r.emoji) err(`${w}: no emoji`);
    if (!Array.isArray(r.of) || r.of.length !== 2 || r.of.some((e) => !elements[e])) err(`${w}: of must name two known elements`);
    else { const k = [...r.of].sort().join('+'); if (pairs.has(k)) err(`${w}: the pair ${k} is already used`); pairs.add(k); }
  }
}

// ---------- the version, the id and the changelog ----------
const app = read('app.js'), sw = read('sw.js'), html = read('index.html'), changelog = read('CHANGELOG.md');
const VERSION = app.match(/const VERSION = '([^']+)'/)?.[1];
const ID = app.match(/const ID = '([^']+)'/)?.[1];
const STORE = app.match(/const STORE = '([^']+)'/)?.[1];
const releases = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$/gm)].map((m) => m[1]);
const CACHE = sw.match(/const CACHE = '([^']+)'/)?.[1];
if (!/^\d+\.\d+\.\d+$/.test(VERSION || '')) err(`app.js: VERSION ${VERSION} is not x.y.z`);
if (releases[0] !== VERSION) err(`app.js VERSION ${VERSION} != newest CHANGELOG.md entry ${releases[0]} (heading: ## [x.y.z] - YYYY-MM-DD)`);
if (CACHE !== `${ID}-${VERSION}`) err(`sw.js CACHE ${CACHE} != ${ID}-${VERSION}`);
if (json('package.json').name !== ID) err(`package.json name != app.js ID ${ID}`);
if (!html.includes(`<script src="kit/intro.js" data-id="${ID}">`)) err(`index.html: the intro must be decided by <script src="kit/intro.js" data-id="${ID}"> in <head>`);
if (!read('sound.js').includes(`'${STORE}.mute'`)) err(`sound.js: the mute key must be '${STORE}.mute' (app.js STORE)`);

// ---------- player-facing news ----------
const news = json('data/news.json');
news.forEach((n, i) => {
  const w = `news ${n.id}`;
  if (!Number.isInteger(n.id) || (i && n.id >= news[i - 1].id)) err(`${w}: ids must be whole numbers, newest (highest) first`);
  if (!releases.includes(n.version)) err(`${w}: version ${n.version} is not in CHANGELOG.md`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date || '')) err(`${w}: date must be YYYY-MM-DD`);
  if (!n.emoji) err(`${w}: no emoji`);
  tri(n.text, `${w} text`);
});

// ---------- every { es: …, ca: …, en: … } in the scripts is complete ----------
const STR = String.raw`('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60)`;
const full = new RegExp(String.raw`\{\s*es:\s*${STR},\s*ca:\s*${STR},\s*en:\s*${STR}\s*\}`, 'g');
// The kit's own files (as its manifest lists them): their strings ship in all three languages too.
const kitJs = Object.keys(json('kit/MANIFEST.json').files).filter((x) => x.endsWith('.js')).map((x) => `kit/${x}`);
for (const f of [...readdirSync(root).filter((x) => x.endsWith('.js')), ...kitJs]) {
  const src = read(f);
  const opened = (src.match(/\{\s*es:/g) || []).length, complete = [...src.matchAll(full)];
  if (opened !== complete.length) err(`${f}: ${opened - complete.length} string(s) without all of es, ca, en (in that order)`);
  for (const m of complete) if (m.slice(1).some((s) => s.length <= 2)) err(`${f}: empty translation near ${m[0].slice(0, 40)}`);
}

// ---------- the service worker's file list ----------
const shell = JSON.parse(`[${sw.match(/const SHELL = \[([\s\S]*?)\];/)?.[1].replace(/'/g, '"') || ''}]`);
for (const f of shell) if (f !== './' && !existsSync(join(root, f))) err(`sw.js SHELL: ${f} does not exist`);
const loaded = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^https?:/.test(u));
for (const f of loaded) if (!shell.includes(f) && !f.endsWith('og.png') && !f.endsWith('-512.png')) err(`index.html loads ${f}, which is not in sw.js SHELL`);
for (const f of dataFiles) if (!shell.includes(`data/${f}`)) err(`data/${f} is not in sw.js SHELL`);

// ---------- index.html: browser-facing conventions ----------
const tag = (re, what) => { const m = html.match(re); if (!m) err(`index.html: no ${what}`); return m?.[1]; };
if (/(?:src|href)="\//.test(html)) err('index.html: an absolute path (/…): use relative paths (the app is served from the root of its own address, but a local server or a test may not be)');
tag(/<html lang="(es|ca|en)"/, '<html lang> set to the source language (app.json lang)');
tag(/name="viewport" content="[^"]*viewport-fit=cover/, 'viewport with viewport-fit=cover (safe areas)');
const title = tag(/<title>([^<]+)<\/title>/, '<title>');
if (title && !/^.+ · .+$/.test(title)) err(`index.html: <title> must be "Name · Mascot", is "${title}"`);
tag(/<meta name="description" content="([^"]{20,})">/, 'meta description (one sentence)');
tag(/<meta name="theme-color" content="(#\w+)" media="\(prefers-color-scheme: light\)">/, 'light theme-color');
tag(/<meta name="theme-color" content="(#\w+)" media="\(prefers-color-scheme: dark\)">/, 'dark theme-color');
tag(/<link rel="icon" href="(icons\/icon\.svg)" type="image\/svg\+xml">/, 'SVG favicon icons/icon.svg');
tag(/<link rel="icon" href="(icons\/[\w-]+\.png)" type="image\/png"/, 'PNG favicon fallback');
tag(/<link rel="apple-touch-icon" href="([^"]+)">/, 'apple-touch-icon');
tag(/<link rel="manifest" href="(manifest\.webmanifest)">/, 'manifest link');
const ogUrl = tag(/<meta property="og:url" content="(https:\/\/[^"]+\/)">/, 'og:url');
// ---------- the address: https://<subdomain>.rvlabs.app/ (docs/CONVENTIONS.md § 2) ----------
const appJson = json('app.json');
if (!appJson.subdomain) err('app.json: no subdomain: every app lives at https://<subdomain>.rvlabs.app/ (node ../rvlabs-skeleton/scripts/subdomain.mjs .)');
else {
  if (appJson.url !== address(appJson.subdomain)) err(`app.json: url ${appJson.url} != ${address(appJson.subdomain)}`);
  const cname = existsSync(join(root, 'CNAME')) ? read('CNAME').trim() : null;
  if (cname !== new URL(address(appJson.subdomain)).host) err(`CNAME: ${cname == null ? 'missing' : `"${cname}"`}, must be ${new URL(address(appJson.subdomain)).host} (node kit/tools/app-json.mjs --write)`);
}
if (ogUrl && ogUrl !== appJson.url) err(`index.html: og:url ${ogUrl} != app.json url ${appJson.url}`);
// The old address, https://grojasv.github.io/<id>/, only in history. Built here, so this file does not name it itself.
const oldAddress = new RegExp(`github\\.io(?:\\\\?/)${ID}(?![\\w-])`);
(function sweep(d) {
  for (const e of readdirSync(join(root, d))) {
    const p = d ? `${d}/${e}` : e;
    if (e.startsWith('.') || ['node_modules', 'kit', 'raw', 'speech', 'icons'].includes(e) || p === 'CHANGELOG.md' || p === 'data/news.json') continue;
    if (statSync(join(root, p)).isDirectory()) sweep(p);
    else if (/\.(html|css|m?js|json|webmanifest|md|txt|ya?ml)$/.test(e) && oldAddress.test(read(p))) err(`${p}: still names the old address github.io/${ID}/: the app lives at ${appJson.url}`);
  }
})('');
tag(/<meta property="og:type" content="(website)">/, 'og:type website');
if (tag(/<meta property="og:title" content="([^"]+)">/, 'og:title') !== title) err('index.html: og:title must match <title>');
tag(/<meta property="og:description" content="([^"]+)">/, 'og:description');
const ogImage = tag(/<meta property="og:image" content="([^"]+)">/, 'og:image');
if (ogImage && !ogImage.startsWith(`${ogUrl}icons/og.png`)) err(`index.html: og:image must be ${ogUrl}icons/og.png (absolute)`);
tag(/<meta property="og:image:width" content="(1200)">/, 'og:image:width 1200');
tag(/<meta property="og:image:height" content="(630)">/, 'og:image:height 630');
tag(/<meta name="twitter:card" content="(summary_large_image)">/, 'twitter:card summary_large_image');
const png = (f) => { const b = readFileSync(join(root, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
if (!existsSync(join(root, 'icons/og.png'))) err('icons/og.png is missing: npm run og');
else if (png('icons/og.png').join('x') !== '1200x630') err(`icons/og.png is ${png('icons/og.png').join('x')}, not 1200x630`);

// ---------- the language switch and the first open (kit 1.5, docs/CONVENTIONS.md § 4): the kit's, the app sets only tokens ----------
const ownOf = (ext) => readdirSync(root).filter((x) => x.endsWith(ext) && x !== 'sw.js').map(read).join('\n');
for (const m of langProblems({ html, js: ownOf('.js'), css: ownOf('.css') })) err(`language switch: ${m}`);

// ---------- the speech bubble (kit 1.5, docs/CONVENTIONS.md § 4): the kit's .kit-bubble, the app sets only tokens ----------
for (const m of bubbleProblems({ html, js: ownOf('.js'), css: ownOf('.css') })) err(`speech bubble: ${m}`);
if (!/class="[^"]*\bkit-bubble\b[^"]*" data-tail="(?:left|right|top|bottom|none)"/.test(app)) err('app.js: the hub\'s bubble must be the kit\'s: <p class="… kit-bubble" data-tail="left|right|top|bottom|none">');

// ---------- manifest ----------
const manifest = json('manifest.webmanifest');
for (const k of ['name', 'short_name', 'description', 'start_url', 'scope', 'display', 'background_color', 'theme_color']) if (!manifest[k]) err(`manifest: no ${k}`);
if (manifest.start_url !== './' || manifest.scope !== './') err('manifest: start_url and scope must be "./"');
for (const i of manifest.icons || []) if (!existsSync(join(root, i.src))) err(`manifest: ${i.src} does not exist`);
if (!(manifest.icons || []).some((i) => i.purpose === 'maskable')) err('manifest: no maskable icon');
for (const m of checkIcons(root)) err(m);

if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problem(s)`); process.exit(1); }
console.log(`validate: ok (version ${VERSION}, ${Object.keys(lines).length} line pools, ${news.length} news, ${shell.length} shell files)`);
