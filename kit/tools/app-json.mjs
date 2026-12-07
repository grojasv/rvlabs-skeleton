// app.json: one small file at the app's root that says what the app is. This tool checks it against the schema
// (docs/CONVENTIONS.md § 13 in the skeleton) and checks that every place that repeats it agrees:
//   index.html    <html lang>, and the marked region <!-- app.json --> … <!-- /app.json --> in <head>: theme-color (light, dark),
//                 <title>, meta description, apple-mobile-web-app-title (the name under the icon), og:type/url/title/description/image(+size), twitter:card; the intro's data-id
//   manifest      name, short_name, description, lang, background_color, theme_color
//   README.md     the marked region <!-- app.json --> … <!-- /app.json -->: the <h1>, the pitch and the ▶ Play line
//   app.js        const ID, const STORE, const NAME (when the app has them), sw.js CACHE prefix, package.json name
//   CNAME         <subdomain>.rvlabs.app, when app.json has a subdomain (1.5.1): GitHub Pages serves the app at that address
//   node kit/tools/app-json.mjs [app folder] [--write] [--json]
// --write rewrites those generated spots from app.json (only them: never free text). The first --write also puts the
// markers in, replacing the tags it finds. The app folder defaults to the one that holds this kit.
//   import { load, schema, problems, expected, compare, write, labelWidth, LABEL_MAX, DOMAIN, address, foldSubdomain, subdomainProblem } from './app-json.mjs'
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// The jingle format and the timbres live in kit/sound.js (one parser for the browser and this check).
const Sound = createRequire(import.meta.url)('../sound.js');

const HEX = /^#[0-9a-f]{6}$/i;
const LANGS = ['es', 'ca', 'en'];
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const str = (v) => typeof v === 'string' && v.trim().length > 0;

// ---------- the name under the icon ----------
// A launcher gives the label one line of about 68 px (Pixel) to 76 px (iPhone, Samsung) at 12 to 13 px text, and cuts the rest
// with "…". No font is at hand in Node, so the width is estimated from the letters, at 12 px in a system font: near enough to
// tell "Menú" from "School Menu". 60 leaves room on every launcher.
export const LABEL_MAX = 60;
export function labelWidth(s) {
  let w = 0;
  for (const ch of String(s).normalize('NFC')) {
    const c = ch.normalize('NFD')[0];
    if (/[iíìïlj.,:;'!|·]/.test(ch) || /[ilj]/.test(c)) w += 0.26;
    else if (/[ftr ]/.test(c)) w += 0.36;
    else if (/[mw]/.test(c)) w += 0.86;
    else if (/[MW]/.test(c)) w += 0.92;
    else if (/[A-Z]/.test(c)) w += 0.68;
    else if (/[0-9]/.test(c)) w += 0.62;
    else w += 0.56;
  }
  return Math.round(w * 12 * 10) / 10;
}

// ---------- the app's address (1.5.1) ----------
// Every app lives at https://<subdomain>.rvlabs.app/ (docs/CONVENTIONS.md § 2 in the skeleton). DNS has one wildcard for
// *.rvlabs.app and the domain is verified on the owner's GitHub account, so a subdomain needs only the repo's CNAME file and
// its Pages setting (the skeleton's scripts/subdomain.mjs does both).
export const DOMAIN = 'rvlabs.app';
export const address = (sub) => `https://${sub}.${DOMAIN}/`;
// The name under the icon folded to a DNS label: "Menú" → "menu", "Economía" → "economia".
export const foldSubdomain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[\s_.]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 63);
// null when the label is one an app can take, else why not.
export function subdomainProblem(v) {
  if (typeof v !== 'string' || !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(v)) return `"${v}" is not a DNS label (a to z, 0 to 9 and dashes, not at the ends, 63 at most)`;
  if (['www', 'api', 'mail'].includes(v)) return `"${v}" is reserved for the website`;
  return null;
}

// ---------- the schema: [field, required, check, what it is] ----------
export const schema = [
  ['id', true, (v) => /^[a-z][a-z0-9-]*$/.test(v || ''), 'the repo name, kebab-case: URL, cache name, intro key'],
  ['name', true, str, 'the app name ("Padel Score")'],
  ['mascot', true, str, 'the mascot\'s name ("Bolo", "El Titán", "The twins")'],
  ['title', false, str, '<title>, og:title and the manifest name. Default "name · mascot"'],
  ['short', false, str, 'the name under the icon on a phone (manifest short_name, apple-mobile-web-app-title): one short word that fits a launcher\'s line. Default: name'],
  ['pitch', true, str, 'one line in English: README, og:description, the shelf\'s default blurb'],
  ['description', true, str, 'one sentence in the default language: meta description and manifest description'],
  ['langs', true, (v) => Array.isArray(v) && v.length > 0 && v.every((l) => LANGS.includes(l)) && new Set(v).size === v.length, 'the languages the app has, from es, ca, en (the switch always shows them as CA · ES · EN)'],
  ['lang', true, (v, j) => LANGS.includes(v) && (j.langs || []).includes(v), 'the source language of the content, <html lang> before the script runs (one of langs; the first open follows the phone, kit 1.5)'],
  ['colors', true, (v) => isObj(v) && ['light', 'dark', 'theme'].every((k) => HEX.test(v[k] || '')) && ['background', 'og', 'ogInk', 'icon', 'ink'].every((k) => v[k] == null || HEX.test(v[k])),
    '{ light, dark: theme-color; theme: manifest theme_color; background: manifest background_color (default light); og, ogInk: link preview (default theme, #ffffff); icon: the flat colour of the icon tile (default theme); ink: the mascot\'s outline colour, for the icon\'s thicker outline } as #rrggbb'],
  ['subdomain', false, (v) => !subdomainProblem(v), `the app's address is https://<subdomain>.${DOMAIN}/ (1.5.1): lower-case ASCII, usually the name under the icon ("gym", "menu"); written to CNAME`],
  ['url', true, (v, j) => /^https:\/\/[^\s]+\/$/.test(v || '') && (j.subdomain == null || v === address(j.subdomain)), 'the live URL, ending in /: https://<subdomain>.rvlabs.app/ when subdomain is set'],
  ['repo', true, (v) => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(v || ''), 'the GitHub repo URL'],
  ['prefix', false, (v) => /^[a-z][a-z0-9.-]*$/.test(v || ''), 'the localStorage prefix. Default: id (an older app keeps its own)'],
  ['birthday', false, (v) => /^(\d{4}-)?(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v || ''), 'MM-DD: the party hat day (kit/season.js)'],
  ['shelf', false, (v) => isObj(v) && (v.blurb == null || str(v.blurb)) && (v.color == null || HEX.test(v.color)) && (v.wide == null || (Array.isArray(v.wide) && v.wide.every((x) => typeof x === 'boolean'))),
    '{ blurb (English, default pitch), color (default colors.theme), host (default mascot), wide: [shot 1, shot 2], hidden } for rvlabs.app'],
  ['seasons', false, (v) => typeof v === 'boolean' || (isObj(v) && (v.skip == null || Array.isArray(v.skip))), 'false turns costumes off; { skip: ["summer"] } leaves some out'],
  ['costume', false, (v) => isObj(v) || (Array.isArray(v) && v.every(isObj)), 'where the kit puts seasonal accessories on the mascot (kit/season.js; docs/KIT.md)'],
  ['backup', false, (v) => isObj(v) && (v.keys == null || (Array.isArray(v.keys) && v.keys.every(str))) && (v.skip == null || (Array.isArray(v.skip) && v.skip.every(str))), '{ keys: only these (default every key under the prefix), skip: never these }'],
  ['sound', false, (v) => !Sound.check(v).length, '{ jingle: { notes, tempo, wave }, timbre, transpose }: the mascot\'s jingle and the timbre of the shared sounds (kit/sound.js; docs/KIT.md)'],
  ['share', false, (v) => isObj(v) && Object.keys(v).every((k) => k === 'invite') && (v.invite == null || v.invite === false || ['play', 'made', 'none'].includes(v.invite) || (isObj(v.invite) && Object.keys(v.invite).length > 0 && Object.entries(v.invite).every(([k, x]) => LANGS.includes(k) && str(x)))),
    '{ invite: "play" (default: "Play it too on <name>: <url>", for a game) | "made" ("Made with <name>: <url>", for an app that is not a game) | "none" | { es, ca, en } }: the line Kit.share sends with a card (kit/share.js; docs/KIT.md)'],
  ['accept', false, (v) => isObj(v) && Object.entries(v).every(([k, r]) => /^[a-z][a-z0-9-]*$/.test(k) && str(r)), '{ "<audit check id>": "why this difference is accepted, one line" }: scripts/audit.mjs reports those checks as ACCEPTED'],
];
const KNOWN = new Set([...schema.map(([k]) => k), '$comment']);

export function problems(j) {
  const out = [];
  if (!isObj(j)) return ['app.json is not a JSON object'];
  for (const [k, req, ok, what] of schema) {
    if (j[k] == null) { if (req) out.push(`app.json: ${k} is missing (${what})`); continue; }
    if (!ok(j[k], j)) out.push(k === 'sound' ? Sound.check(j[k]).map((x) => `app.json: ${x}`).join('\n') : `app.json: ${k} is not valid (${what})`);
  }
  for (const k of Object.keys(j)) if (!KNOWN.has(k)) out.push(`app.json: unknown field ${k}`);
  const label = j.short || j.name;
  if (str(label) && labelWidth(label) > LABEL_MAX) out.push(`app.json: "${label}" is too long for the line under the icon on a phone (about ${labelWidth(label)} px, room for ${LABEL_MAX}): set "short" to one short word ("Padel", "Menú")`);
  return out;
}

export function load(dir) {
  const f = join(dir, 'app.json');
  if (!existsSync(f)) return { json: null, error: 'no app.json' };
  try { return { json: JSON.parse(readFileSync(f, 'utf8')) }; } catch (e) { return { json: null, error: `app.json is not valid JSON: ${e.message}` }; }
}

// ---------- what each generated spot must say ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function derived(j) {
  const c = j.colors || {};
  return {
    title: j.title || `${j.name} · ${j.mascot}`,
    short: j.short || j.name,
    prefix: j.prefix || j.id,
    background: c.background || c.light,
    og: c.og || c.theme,
    ogInk: c.ogInk || '#ffffff',
    icon: c.icon || c.theme,
  };
}
export function headRegion(j, ogQuery = '') {
  const d = derived(j);
  return `<!-- app.json: generated by node kit/tools/app-json.mjs --write; edit app.json, not these lines -->
  <meta name="theme-color" content="${j.colors.light}" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="${j.colors.dark}" media="(prefers-color-scheme: dark)">
  <title>${esc(d.title)}</title>
  <meta name="description" content="${esc(j.description)}">
  <meta name="apple-mobile-web-app-title" content="${esc(d.short)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${esc(j.url)}">
  <meta property="og:title" content="${esc(d.title)}">
  <meta property="og:description" content="${esc(j.pitch)}">
  <meta property="og:image" content="${esc(j.url)}icons/og.png${ogQuery}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <!-- /app.json -->`;
}
export function readmeRegion(j) {
  return `<!-- app.json: generated by node kit/tools/app-json.mjs --write; edit app.json, not these lines -->
<h1 align="center">${esc(j.name)}</h1>

<p align="center">${esc(j.pitch)}</p>

<p align="center">
  <a href="${esc(j.url)}"><b>▶ Play</b></a>
  &nbsp;·&nbsp; ${j.langs.map((l) => l.toUpperCase()).join(' · ')}
  &nbsp;·&nbsp; installs on your phone
</p>
<!-- /app.json -->`;
}
export function manifestFields(j) {
  const d = derived(j);
  return { name: d.title, short_name: d.short, description: j.description, lang: j.lang, background_color: d.background, theme_color: j.colors.theme };
}
// The shelf entry rvlabs.app keeps in projects.js. url (1.5.1): the app's address, so the website links there and reads its news from there.
export function shelf(j) {
  const s = j.shelf || {};
  const out = { id: j.id, name: j.name, url: j.url, host: s.host || j.mascot, blurb: s.blurb || j.pitch, color: s.color || j.colors.theme, langs: j.langs.map((l) => l.toUpperCase()).join(' ') };
  if (s.wide) out.wide = s.wide;
  return out;
}

// ---------- compare and write ----------
const REGION = /<!-- app\.json[^>]*-->[\s\S]*?<!-- \/app\.json -->/;
const HEAD_TAGS = [/<meta name="theme-color"[^>]*>/g, /<title>[^<]*<\/title>/g, /<meta name="description"[^>]*>/g, /<meta name="apple-mobile-web-app-title"[^>]*>/g, /<meta property="og:[^"]+"[^>]*>/g, /<meta name="twitter:card"[^>]*>/g];
const README_BLOCK = /<h1 align="center">[\s\S]*?▶ Play[\s\S]*?<\/p>/;
const read = (dir, f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : null);
const CONSTS = (j) => ({ ID: j.id, STORE: derived(j).prefix, NAME: j.name });

// [{ where, ok, want, have }] for every generated spot the app has.
export function compare(dir, j) {
  const out = [];
  const add = (where, want, have) => out.push({ where, ok: want === have, want, have });
  const html = read(dir, 'index.html');
  if (html != null) {
    add('index.html <html lang>', j.lang, html.match(/<html lang="([^"]*)"/)?.[1] ?? null);
    const region = html.match(REGION)?.[0] ?? null;
    const q = (html.match(/og:image" content="[^"?]*(\?[^"]*)"/) || [])[1] || '';
    add('index.html <head> region', headRegion(j, q), region);
    const intro = html.match(/<script src="[^"]*kit\/intro\.js"[^>]*data-id="([^"]+)"/)?.[1] ?? html.match(/'([a-z][\w-]*)\.intro'/)?.[1] ?? null;
    if (intro != null) add('index.html intro key', j.id, intro);
  }
  const man = read(dir, 'manifest.webmanifest');
  if (man != null) {
    let m = {}; try { m = JSON.parse(man); } catch { /* reported below */ }
    for (const [k, v] of Object.entries(manifestFields(j))) add(`manifest ${k}`, v, m[k] ?? null);
  }
  const readme = read(dir, 'README.md');
  if (readme != null) add('README.md header region', readmeRegion(j), readme.match(REGION)?.[0] ?? null);
  const app = read(dir, 'app.js');
  if (app != null) for (const [k, v] of Object.entries(CONSTS(j))) { const have = app.match(new RegExp(`const ${k} = '([^']*)'`))?.[1]; if (have != null) add(`app.js ${k}`, v, have); }
  const sw = read(dir, 'sw.js');
  if (sw != null) { const cache = sw.match(/const CACHE = ['"]([^'"]+)['"]/)?.[1] || ''; add('sw.js CACHE prefix', `${j.id}-`, cache.slice(0, j.id.length + 1)); }
  const pkg = read(dir, 'package.json');
  if (pkg != null) { try { add('package.json name', j.id, JSON.parse(pkg).name); } catch { add('package.json name', j.id, null); } }
  // GitHub Pages reads the custom domain from CNAME on the published branch: one line, the host alone.
  const cname = read(dir, 'CNAME');
  if (j.subdomain != null || cname != null) add('CNAME', j.subdomain != null ? new URL(address(j.subdomain)).host : null, cname == null ? null : cname.trim());
  return out;
}

export function write(dir, j) {
  const changed = [];
  const save = (f, before, after) => { if (after !== before) { writeFileSync(join(dir, f), after); changed.push(f); } };
  const html = read(dir, 'index.html');
  if (html != null) {
    let s = html.replace(/<html lang="[^"]*"/, `<html lang="${j.lang}"`);
    const q = (s.match(/og:image" content="[^"?]*(\?[^"]*)"/) || [])[1] || '';
    if (REGION.test(s)) {
      // The home-screen name joined the region with kit 1.4: a tag an app wrote by hand outside it goes.
      const at = s.search(REGION), len = s.match(REGION)[0].length;
      const stray = (part) => part.replace(/^[ \t]*<meta name="apple-mobile-web-app-title"[^>]*>[ \t]*\n/gm, '');
      s = stray(s.slice(0, at)) + headRegion(j, q) + stray(s.slice(at + len));
    }
    else {
      // First time: every line that holds only one of those tags goes, and the region takes the place of the first one.
      const lines = s.split('\n');
      const isTag = (l) => HEAD_TAGS.some((re) => new RegExp(`^\\s*${re.source}\\s*$`).test(l));
      const first = lines.findIndex(isTag);
      const kept = lines.filter((l, i) => i === first || !isTag(l));
      if (first >= 0) kept[kept.indexOf(lines[first])] = `  ${headRegion(j, q)}`;
      s = first >= 0 ? kept.join('\n') : s.replace(/<\/head>/, `  ${headRegion(j, q)}\n</head>`);
    }
    s = s.replace(/(<script src="[^"]*kit\/intro\.js"[^>]*data-id=")[^"]+"/, `$1${j.id}"`);
    save('index.html', html, s);
  }
  const man = read(dir, 'manifest.webmanifest');
  if (man != null) {
    const m = JSON.parse(man);
    const out = {};
    for (const [k, v] of Object.entries(m)) out[k] = v;
    Object.assign(out, manifestFields(j));
    save('manifest.webmanifest', man, `${JSON.stringify(out, null, 2).replace(/\{\n\s+("src"[^}]*?)\n\s+\}/g, (x) => x.replace(/\n\s+/g, ' '))}\n`);
  }
  const readme = read(dir, 'README.md');
  if (readme != null) {
    const s = REGION.test(readme) ? readme.replace(REGION, readmeRegion(j)) : README_BLOCK.test(readme) ? readme.replace(README_BLOCK, readmeRegion(j)) : readme;
    save('README.md', readme, s);
  }
  const app = read(dir, 'app.js');
  if (app != null) {
    let s = app;
    for (const [k, v] of Object.entries(CONSTS(j))) s = s.replace(new RegExp(`const ${k} = '[^']*'`), `const ${k} = '${v}'`);
    save('app.js', app, s);
  }
  const sw = read(dir, 'sw.js');
  if (sw != null) save('sw.js', sw, sw.replace(/const CACHE = (['"])[a-z][\w-]*?-(\d+\.\d+\.\d+)\1/, `const CACHE = $1${j.id}-$2$1`));
  const pkg = read(dir, 'package.json');
  if (pkg != null) { const p = JSON.parse(pkg); if (p.name !== j.id) { p.name = j.id; save('package.json', pkg, `${JSON.stringify(p, null, 2)}\n`); } }
  if (j.subdomain != null) save('CNAME', read(dir, 'CNAME'), `${new URL(address(j.subdomain)).host}\n`);
  return changed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = resolve(args.find((a) => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const { json, error } = load(dir);
  if (!json) { console.error(`app-json: ${error} in ${dir}`); process.exit(1); }
  const bad = problems(json);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  if (args.includes('--write')) { const c = write(dir, json); console.log(c.length ? `app-json: rewrote ${c.join(', ')}` : 'app-json: nothing to rewrite'); }
  const res = compare(dir, json);
  if (args.includes('--json')) console.log(JSON.stringify({ ok: res.every((r) => r.ok), checks: res }, null, 2));
  const off = res.filter((r) => !r.ok);
  if (off.length) {
    console.error(`app-json: ${off.length} place(s) disagree with app.json (node kit/tools/app-json.mjs --write fixes them):`);
    for (const r of off) console.error(`  ${r.where}: ${r.have == null ? 'missing' : `has ${JSON.stringify(r.have.length > 80 ? `${r.have.slice(0, 80)}…` : r.have)}`}, app.json says ${JSON.stringify(r.want.length > 80 ? `${r.want.slice(0, 80)}…` : r.want)}`);
    process.exitCode = 1;
  } else if (!args.includes('--json')) console.log(`app-json: ok (${json.id}, ${res.length} places agree)`);
}
