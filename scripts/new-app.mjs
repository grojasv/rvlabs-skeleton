// Turns a fresh copy of the skeleton into a new RV Labs app, in place:
//   node scripts/new-app.mjs --id star-cards --name "Star Cards" --mascot Nova [options]
// Options (all optional):
//   --short "Stars"      the name under the icon on a phone: one short word (default: the name, when it is short enough)
//   --subdomain stars    the app's address, https://<subdomain>.rvlabs.app/ (default: --short in lower-case ASCII, "Menú" → menu)
//   --prefix stars       the localStorage prefix (default: the id; only an older app moving in keeps its own)
//   --color "#c2185b"    the app's main colour: buttons, brand, icon background, link preview (default: DOS blue)
//   --ink "#ffffff"      a readable colour on --color, for the link preview (default: yellow)
//   --light "#fff4f8"    the light background, also the light theme-color
//   --dark "#22101a"     the dark background, also the dark theme-color
//   --port 8771          the local port in the docs and `npm start`
//   --pitch "…"          one line in English: README, link preview, rvlabs.app (default: "<Name>, hosted by <Mascot>.")
//   --description "…"    one sentence in Spanish: meta description, manifest (default: "<Name>, con <Mascot>.")
//   --dry                print what would change, change nothing
// It replaces the id, name, mascot name, storage prefix, colours, URLs and port everywhere they appear, resets the
// version to 0.1.0 with a fresh CHANGELOG.md and news, writes app.json (the app's identity; today is its birthday) and the
// places generated from it, keeps the kit (kit/, untouched: scripts/sync.mjs updates it later) and the CI workflow, removes
// the skeleton-only files, and prints what is left to do by hand.
import { readFileSync, writeFileSync, readdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { labelWidth, LABEL_MAX, address, foldSubdomain, subdomainProblem } from '../kit/tools/app-json.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const dry = argv.includes('--dry');
const die = (m) => { console.error(`new-app: ${m}`); process.exit(1); };

const OLD = { id: 'rvlabs-skeleton', name: 'RV Labs Skeleton', short: 'Skeleton', subdomain: 'skeleton', mascot: 'Pip', color: '#0000a8', ink: '#fefe54', light: '#eef3ff', dark: '#0b0b3d', port: '8770' };
const NEW = {
  id: opt('id'), name: opt('name'), mascot: opt('mascot'),
  color: opt('color', OLD.color).toLowerCase(), ink: opt('ink', OLD.ink).toLowerCase(),
  light: opt('light', OLD.light).toLowerCase(), dark: opt('dark', OLD.dark).toLowerCase(), port: opt('port', OLD.port),
};
NEW.short = opt('short', NEW.name);
NEW.prefix = opt('prefix', NEW.id);
NEW.subdomain = opt('subdomain', foldSubdomain(NEW.short));
NEW.pitch = opt('pitch', `${NEW.name}, hosted by ${NEW.mascot}.`);
NEW.description = opt('description', `${NEW.name}, con ${NEW.mascot}.`);
if (!NEW.id || !NEW.name || !NEW.mascot) die('needs --id, --name and --mascot (see the top of this file)');
if (!/^[a-z][a-z0-9-]*$/.test(NEW.id)) die('--id is the repo name: lower case, digits and dashes');
if (!/^[a-z][a-z0-9.-]*$/.test(NEW.prefix)) die('--prefix: lower case, digits, dots and dashes');
for (const k of ['color', 'ink', 'light', 'dark']) if (!/^#[0-9a-f]{6}$/.test(NEW[k])) die(`--${k} must be #rrggbb`);
if (!/^\d{2,5}$/.test(NEW.port)) die('--port must be a number');
if (/['"<>`\\]/.test(NEW.name + NEW.short + NEW.mascot)) die('names cannot contain quotes, < > or backslashes');
// The name under the icon on a phone: one short word, or a launcher cuts it ("School Me…").
if (labelWidth(NEW.short) > LABEL_MAX) die(`"${NEW.short}" is too long for the line under the icon on a phone: add --short with one short word ("Stars")`);
// The address: https://<subdomain>.rvlabs.app/. scripts/subdomain.mjs in the skeleton claims it on GitHub after the first push.
if (subdomainProblem(NEW.subdomain)) die(`--subdomain: ${subdomainProblem(NEW.subdomain)}`);
if (NEW.subdomain === OLD.subdomain) die('--subdomain: "skeleton" is the skeleton\'s own address');
if (/["<>\\]/.test(NEW.pitch + NEW.description)) die('--pitch and --description cannot contain double quotes, < > or backslashes');
if (!existsSync(join(root, 'scripts', 'new-app.mjs')) || !readFileSync(join(root, 'app.js'), 'utf8').includes(`const ID = '${OLD.id}'`)) die('this is not a fresh copy of the skeleton');

// ---------- the files to touch: every text file but the git folder, node_modules and images ----------
const TEXT = /\.(html|css|js|mjs|json|webmanifest|md|svg|txt)$|^\.gitignore$/;
const SKIP = new Set(['.git', 'node_modules', 'kit']); // kit/ is the shared kit: never edited in an app (its manifest would fail)
function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    if (SKIP.has(f)) return [];
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : TEXT.test(f) ? [p] : [];
  });
}
// Files that only make sense in the skeleton: the standard and the tools that apply it live there.
const REMOVE = ['docs/CONVENTIONS.md', 'docs/NEW-APP.md', 'scripts/new-app.mjs', 'scripts/audit.mjs', 'scripts/sync.mjs', 'scripts/kit-update.mjs', 'scripts/shelf.mjs', 'scripts/subdomain.mjs', 'docs/KIT.md'];
// Copied as they are: the kit-update workflow names the skeleton it updates from, and must stay the skeleton's, byte for byte.
const KEEP = ['.github/workflows/kit-update.yml'];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const today = new Date().toISOString().slice(0, 10);

const changed = new Map();
function edit(file, fn) {
  const before = changed.get(file) ?? readFileSync(file, 'utf8');
  const after = fn(before);
  if (after !== before) changed.set(file, after);
}
const all = files(root).filter((f) => !REMOVE.includes(relative(root, f)) && !KEEP.includes(relative(root, f)));

// The storage prefix first (one line in app.js, one in sound.js), while the old id is still there to find.
if (NEW.prefix !== NEW.id) {
  edit(join(root, 'app.js'), (s) => s.replace(`const STORE = '${OLD.id}'`, `const STORE = '${NEW.prefix}'`));
  edit(join(root, 'sound.js'), (s) => s.replace(`const KEY = '${OLD.id}.mute'`, `const KEY = '${NEW.prefix}.mute'`));
}
// The brand in the top bar: all words but the last, then the last one in bold.
const words = NEW.name.split(' '), last = words.pop();
edit(join(root, 'index.html'), (s) => s.replace(/<a class="brand kit-tap" href="#\/">.*?<\/a>/, `<a class="brand kit-tap" href="#/">${words.length ? `<span>${words.join(' ')}</span> ` : ''}<b>${last}</b></a>`));
edit(join(root, 'manifest.webmanifest'), (s) => s.replace(`"short_name": "${OLD.short}"`, `"short_name": "${NEW.short}"`));
for (const f of all) {
  edit(f, (s) => s
    .replace(new RegExp(`${OLD.subdomain}(\\\\?)\\.rvlabs(\\\\?)\\.app`, 'g'), `${NEW.subdomain}$1.rvlabs$2.app`) // the address, also as a regular expression in a test
    .replaceAll(OLD.name, NEW.name)
    .replaceAll(OLD.id, NEW.id)
    .replace(new RegExp(`\\b${escRe(OLD.mascot)}\\b`, 'g'), NEW.mascot)
    .replace(new RegExp(`\\b${OLD.port}\\b`, 'g'), NEW.port)); // the port is the only 8770 in the repo
}
// Colours, only where they mean the app's theme (the mascot keeps its own colours until it is redrawn).
// The tags in index.html, the manifest and the README header follow app.json (below); og.mjs and make-icons.mjs read it.
const themed = ['index.html', 'manifest.webmanifest', 'style.css'].map((f) => join(root, f));
for (const f of themed) {
  edit(f, (s) => {
    for (const k of ['color', 'light', 'dark']) s = s.replace(new RegExp(escRe(OLD[k]), 'gi'), NEW[k]);
    return s;
  });
}
// app.json: the app's identity. The costume anchors are Pip's: move them onto the new mascot (node kit/tools/costumes.mjs).
const oldApp = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const app = {
  id: NEW.id, name: NEW.name, mascot: NEW.mascot, ...(NEW.short !== NEW.name ? { short: NEW.short } : {}),
  pitch: NEW.pitch, description: NEW.description, langs: oldApp.langs, lang: oldApp.lang,
  // icon: the flat colour of the icon tile. ink: the mascot's outline colour (Pip's, until the new mascot is drawn).
  colors: { light: NEW.light, dark: NEW.dark, theme: NEW.color, og: NEW.color, ogInk: NEW.ink, icon: NEW.color, ink: oldApp.colors.ink },
  subdomain: NEW.subdomain, url: address(NEW.subdomain), repo: `https://github.com/grojasv/${NEW.id}`,
  ...(NEW.prefix !== NEW.id ? { prefix: NEW.prefix } : {}),
  birthday: today.slice(5),
  shelf: { blurb: NEW.pitch },
  costume: oldApp.costume,
  // A placeholder: a new app never keeps the skeleton's jingle (the audit's jingle check fails on this one until it is replaced).
  sound: { timbre: 'soft', jingle: { notes: 'C5:0.5 E5:0.5 G5:0.5 C6:1.5', tempo: 180 } },
};
changed.set(join(root, 'app.json'), `${JSON.stringify(app, null, 2)}\n`);
// A fresh start: version 0.1.0, today, one changelog entry and one news entry.
edit(join(root, 'app.js'), (s) => s.replace(/const VERSION = '[^']+'/, "const VERSION = '0.1.0'"));
edit(join(root, 'sw.js'), (s) => s.replace(/const CACHE = '[^']+'/, `const CACHE = '${NEW.id}-0.1.0'`));
changed.set(join(root, 'CHANGELOG.md'), `# Changelog

All notable changes to ${NEW.name}. Format: [Keep a Changelog](https://keepachangelog.com/), versions: [SemVer](https://semver.org/). New feature = minor, fix or content tweak = patch.

## [0.1.0] - ${today}
### Added
- Started from [rvlabs-skeleton](https://github.com/grojasv/rvlabs-skeleton): the shared shell, the intro, the service worker and the scripts.
- Service worker cache \`${NEW.id}-0.1.0\`.
`);
changed.set(join(root, 'data', 'news.json'), `${JSON.stringify([{
  id: 1, version: '0.1.0', date: today, emoji: '🧪',
  text: { es: `¡Abrimos! Conoce a ${NEW.mascot}.`, ca: `Obrim! Coneix ${NEW.mascot}.`, en: `We are open! Meet ${NEW.mascot}.` },
}], null, 2)}\n`);
const pkg = JSON.parse(changed.get(join(root, 'package.json')) ?? readFileSync(join(root, 'package.json'), 'utf8'));
delete pkg.scripts.audit;
changed.set(join(root, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
// The conventions stay in the skeleton: links point there, and the skeleton-only sections go.
const STANDARD = 'https://github.com/grojasv/rvlabs-skeleton/blob/main/docs/CONVENTIONS.md';
const KIT_DOC = 'https://github.com/grojasv/rvlabs-skeleton/blob/main/docs/KIT.md';
for (const f of all) edit(f, (s) => s.replace(/\]\((?:docs\/)?KIT\.md\)/g, `](${KIT_DOC})`).replace(/\]\((?:docs\/)?CONVENTIONS\.md(#[\w-]+)?\)/g, `](${STANDARD}$1)`).replace(/`docs\/CONVENTIONS\.md`/g, `the [RV Labs conventions](${STANDARD})`));
edit(join(root, 'docs', 'DEVELOPMENT.md'), (s) => s.replace(/\n## (Start a new app|Audit an app)[\s\S]*?(?=\n## |$)/g, '\n'));
edit(join(root, 'README.md'), (s) => s.replace(/\[Start a new app\]\(docs\/NEW-APP\.md\) · /, '').replace(/\[Conventions\]\([^)]*\) · /, ''));

// ---------- write ----------
for (const [f, s] of changed) {
  console.log(`${dry ? 'would change' : 'changed'} ${relative(root, f)}`);
  if (!dry) writeFileSync(f, s);
}
for (const f of REMOVE) if (existsSync(join(root, f))) { console.log(`${dry ? 'would remove' : 'removed'} ${f}`); if (!dry) rmSync(join(root, f)); }
if (dry) process.exit(0);

// The places that repeat app.json (head tags, manifest names, README header) are written from it.
execFileSync(process.execPath, [join(root, 'kit', 'tools', 'app-json.mjs'), root, '--write'], { stdio: 'inherit' });

// The icons (new background) and the link preview (new name and colours) are redrawn now, when Chrome is there.
try {
  execFileSync(process.execPath, [join(root, 'scripts', 'make-icons.mjs')], { stdio: 'ignore' });
  execFileSync(process.execPath, [join(root, 'scripts', 'og.mjs')], { stdio: 'inherit' });
} catch { console.log('(icons not redrawn: run `npm install`, then `npm run icons` and `npm run og`)'); }
console.log(`
${NEW.name} (${NEW.id}) is ready to make your own. Left to do by hand:
 1. Draw ${NEW.mascot} in mascot.js (same API: svg(pose), head(pose), the part classes; sparkles, steam and shadows get the class
    mascot-deco), set app.json colors.ink to its outline colour and colors.icon to a flat colour its head stands out on, then
    \`npm run icons\`, and look at icons/maskable-192.png small (the skeleton's docs/CONVENTIONS.md § 8: the family rules).
 2. Check app.json (pitch, description, shelf.blurb, birthday), then \`node kit/tools/app-json.mjs --write\`. Move the costume
    anchors onto ${NEW.mascot} and look at \`node kit/tools/costumes.mjs --out costumes.png\` (the skeleton's docs/KIT.md).
 3. Rewrite data/lines.json in ${NEW.mascot}'s voice, the hello and mascotLabel strings in app.js, and the news text,
    then \`npm run speech\` (the voice clips follow the lines; \`npm test\` checks them).
 4. Replace the example feature: lab.js, mix.js, data/mixes.json, their tests in scripts/test.mjs, their checks in
    scripts/validate.mjs and scripts/test-browser.mjs, and their lines in sw.js SHELL and index.html. Keep the size checks for
    your own screens: the smallest supported screen is 360x640; SIZES and the text option show how. Phones are upright: on its side
    a phone sees kit/turn.js with ${NEW.mascot}. Played sideways on purpose? data-sideways on <html> (the skeleton's docs/CONVENTIONS.md § 10).
 5. Check the dark --brand colour in style.css (yellow now) and the intro layer's colours against your main colour.
 6. Fill in SPEC.md and the summary at the top of CLAUDE.md; README.md: the pitch, "What it does" and the image alt texts.
 7. \`npm run og\`, then \`npm run shots\` once the app has real screens (README images), and look at every PNG.
 8. \`npm test\`, commit, push to the GitHub repo ${NEW.id}, then claim the address from the skeleton's folder:
    node scripts/subdomain.mjs <this folder>   (Pages on, ${NEW.subdomain}.rvlabs.app, the certificate, HTTPS, the live check). Add the app to rvlabs-website
    projects.js (\`node scripts/shelf.mjs <this folder>\` in the skeleton prints its entry). CI runs .github/workflows/test.yml;
    .github/workflows/kit-update.yml updates the kit by itself every day (Settings → Actions must allow it; run it once by hand).
 9. Give ${NEW.mascot} a jingle of its own: replace the placeholder in app.json "sound" (a new app never keeps the skeleton's
    jingle, like the voice; the skeleton's docs/KIT.md has the format and the jingle table), tune it on #/sounds, and add the
    mascot's row to that table. Keep a share card (Kit.share.open) where your app shows a result: the Lab's is the example.
10. Check it with the skeleton: node ../rvlabs-skeleton/scripts/audit.mjs .`);
