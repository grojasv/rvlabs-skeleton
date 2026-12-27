// Checks any RV Labs app against docs/CONVENTIONS.md: node scripts/audit.mjs <path-to-app> [--json] [--no-browser]
// One line per check: PASS, FAIL, ACPT (accepted: app.json "accept" says why) or N/A, its tag and a short reason. Tags:
//   safe       mechanical: a tag, a file, a version check, a doc. Fixing it changes nothing a player sees.
//   behaviour  changes what the player sees or how the app acts. Fix it on purpose, and test it in the browser.
// It reads files and works on both layouts: single apps (app.js, style.css at the root) and hubs (shared/app.js,
// shared/styles.css, games/). One check opens the app in Chrome (playwright-core, as the tests do): `tap-size` (1.3.2), the
// buttons and links of the main screens smaller than about 40 px to tap; --no-browser skips it (N/A). Exit code 1 when any check fails.
// An app on the RV Labs kit (kit/, docs/KIT.md) passes the intro, update, install and footer checks through the kit modules it
// uses; the kit-*, app-json, backup, season, secrets and ci-workflow checks say whether it is on the kit, current and wired.
import { readFileSync, existsSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { join, basename } from 'node:path';
import { verify as verifyKit, manifest as kitManifest, KIT_DIR } from '../kit/tools/check.mjs';
import { load as loadAppJson, problems as appJsonProblems, compare as appJsonCompare, labelWidth, LABEL_MAX, address } from '../kit/tools/app-json.mjs';
import { checkIcons } from '../kit/tools/icons.mjs';
import { switchProblems, detectProblems } from '../kit/tools/langs.mjs';
import { bubbleProblems } from '../kit/tools/bubble.mjs';
import { createRequire } from 'node:module';
const KitSound = createRequire(import.meta.url)('../kit/sound.js');

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const noBrowser = args.includes('--no-browser');
const dir = args.find((a) => !a.startsWith('--'));
if (!dir || !existsSync(join(dir, 'index.html'))) { console.error('usage: node scripts/audit.mjs <path-to-app> [--json]  (the folder with index.html)'); process.exit(2); }

// ---------- what the app is made of ----------
const has = (f) => existsSync(join(dir, f));
const read = (f) => (has(f) ? readFileSync(join(dir, f), 'utf8') : '');
const ls = (d, re) => (has(d) && statSync(join(dir, d)).isDirectory() ? readdirSync(join(dir, d)).filter((f) => re.test(f)).map((f) => (d === '.' ? f : `${d}/${f}`)) : []);
const html = read('index.html');
const ogUrl = html.match(/property="og:url" content="([^"]+)"/)?.[1] || '';
// The repo name: app.json's id, else the old address in og:url, else the folder's name.
const repo = (() => { try { return JSON.parse(read('app.json')).id; } catch { return null; } })() || ogUrl.match(/github\.io\/([^/]+)\//)?.[1] || basename(realpathSync(dir));
const hubLayout = has('shared/app.js') || has('games');
const coreFile = ['app.js', 'shared/app.js'].find(has);
const core = coreFile ? read(coreFile) : '';
const jsFiles = [...ls('.', /\.js$/), ...ls('shared', /\.js$/)].filter((f) => f !== 'sw.js');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const code = jsFiles.map(read).join('\n') + inline;
const css = [...ls('.', /\.css$/), ...ls('shared', /\.css$/)].map(read).join('\n') + [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
// Every stylesheet of the app, wherever it lives (games/quiz/quiz.css too), but not the kit's, dependencies or docs.
const SKIP_DIRS = new Set(['node_modules', 'kit', 'docs', 'raw', 'speech', 'icons']);
const cssFiles = (function walk(d) {
  return readdirSync(join(dir, d), { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const p = d === '.' ? e.name : `${d}/${e.name}`;
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) && d === '.' ? [] : walk(p);
    return /\.css$/.test(e.name) ? [p] : [];
  });
})('.');
const allCss = cssFiles.map(read).join('\n') + [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const sw = read('sw.js');
const readme = read('README.md'), changelog = read('CHANGELOG.md');
const scripts = ls('scripts', /\.m?js$/);
const scriptText = scripts.filter((f) => !f.endsWith('audit.mjs')).map(read).join('\n'); // this file names the patterns it looks for
const pkg = has('package.json') ? JSON.parse(read('package.json')) : null;
const VERSION = core.match(/const VERSION = ['"]([^'"]+)['"]/)?.[1];
const releases = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\](?:\s+[-—–]\s+(\d{4}-\d{2}-\d{2}))?/gm)];
const pngSize = (f) => { try { const b = readFileSync(join(dir, f)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; } catch { return null; } };
const meta = (re) => html.match(re)?.[1];

// ---------- the RV Labs kit (kit/, docs/KIT.md in the skeleton): what a kit module does counts as done ----------
const KIT_MODULES = ['intro', 'update', 'install', 'i18n', 'news', 'footer', 'backup', 'season', 'secrets'];
const gameDirs = ls('games', /^[^.]/).filter((d) => statSync(join(dir, d)).isDirectory());
const pages = [html, ...gameDirs.map((d) => read(`${d}/index.html`))].join('\n');
// Every page and script of the app's own, in any folder (a hub's families/ or music/ room too), but not the kit, dependencies,
// docs, recorded speech, icons or the tests and tools in scripts/.
const SRC_SKIP = new Set([...SKIP_DIRS, 'scripts', 'test', 'tests']);
const ownFiles = (function walk(d) {
  return readdirSync(join(dir, d), { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const p = d === '.' ? e.name : `${d}/${e.name}`;
    if (e.isDirectory()) return SRC_SKIP.has(e.name) && d === '.' ? [] : walk(p);
    return /\.(js|html)$/.test(e.name) && p !== 'sw.js' ? [p] : [];
  });
})('.');
const ownPages = ownFiles.filter((f) => f.endsWith('.html')).map(read).join('\n');
const ownCode = ownFiles.filter((f) => f.endsWith('.js')).map(read).join('\n') + [...ownPages.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const kitCode = [code, ...gameDirs.flatMap((d) => ls(d, /\.js$/)).map(read), ownCode].join('\n');
const kitLoaded = new Set([...(pages + ownPages).matchAll(/<script src="(?:\.\.\/|\.\/)*kit\/([\w-]+)\.js"/g)].map((m) => m[1]));
const introTag = html.match(/<script src="(?:\.\/)?kit\/intro\.js"[^>]*>/)?.[0] || '';
const kitUses = (m) => kitLoaded.has(m) && (m === 'intro' ? /data-id="/.test(introTag) : new RegExp(`Kit\\.${m}\\b`).test(kitCode) || (m === 'install' && kitUses('footer'))); // the footer draws the install button
// A check the kit answers when the app uses that module; the app's own code is checked otherwise.
const viaKit = (m, fn) => () => (kitUses(m) ? PASS(`kit/${m}.js`) : fn());
const appJson = loadAppJson(dir);

// ---------- tap targets, measured in Chrome (the tap-size check) ----------
const TAP_MIN = 40;
async function measureTaps() {
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { return { error: 'playwright-core is missing (npm install in the skeleton)' }; }
  const { serve } = await import('./serve.mjs');
  const server = await serve({ root: dir });
  let browser;
  try {
    try { browser = await chromium.launch({ channel: 'chrome' }); } catch (e) { return { error: `Google Chrome did not start (${e.message.split('\n')[0]})` }; }
    // Reduced motion: no intro and no animation in the way; no service worker, so every screen is read from the files.
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce', locale: 'es-ES', hasTouch: true, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const id = appJson.json?.id || repo;
    await page.addInitScript((k) => { try { sessionStorage.setItem(`${k}.intro`, '1'); } catch { /* data: pages */ } }, id);
    const pages = ['', ...gameDirs.filter((d) => has(`${d}/index.html`)).map((d) => `${d}/`)];
    const screens = [], small = [];
    let count = 0, boxed = 0;
    const open = async (path) => {
      await page.goto(`${server.url}${path}`, { waitUntil: 'load' });
      await page.waitForTimeout(700); // the app draws its first screen, fonts settle
    };
    const measure = (where) => page.evaluate(([where, min]) => {
      const out = [];
      const SEL = 'a[href], button, [role="button"], input:not([type="hidden"]), select, textarea, summary, label[for]';
      const shown = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden], [inert], [aria-hidden="true"]') && !e.disabled; };
      // A link in a sentence: an inline link whose own block also holds words of plain text.
      const inText = (e) => {
        if (e.tagName !== 'A' || getComputedStyle(e).display !== 'inline') return false;
        const block = e.parentElement;
        return !!block && [...block.childNodes].some((n) => n.nodeType === 3 && /\p{L}{2,}/u.test(n.data));
      };
      // An inline link the line broke in two ("RV / Labs"): running text, left out like a link in a sentence.
      const broken = (e) => getComputedStyle(e).display === 'inline' && e.getClientRects().length > 1;
      const els = [...document.querySelectorAll(SEL)].filter((e) => shown(e) && !inText(e) && !broken(e));
      const seen = new Set();
      for (const e of els) {
        if ([...seen].some((s) => s.contains(e))) continue; // a control inside another one counts once
        e.scrollIntoView({ block: 'center', inline: 'center' });
        const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const on = (x, y) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false; const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h) || (e.control && h === e.control)); };
        if (!on(cx, cy)) continue; // covered by something else here (a sticky bar, a dialog): not this check's business
        seen.add(e);
        const reach = (dx, dy) => { let k = 0; while (k < 60 && on(cx + dx * (k + 1), cy + dy * (k + 1))) k++; return k; };
        const [t, rr, b, l] = [reach(0, -1), reach(1, 0), reach(0, 1), reach(-1, 0)], w = l + rr + 1, h = t + b + 1;
        // The kit's footer links grow as far as the room goes (kit 1.3.2): one that is short only because its tap area already
        // reaches the links and buttons around it (two lines of links 19 px apart) is not this app's to fix, and is not counted.
        const SEL2 = 'a[href], button, [role="button"], .kit-ver-name';
        const against = (x, y) => { const hh = y < innerHeight && x >= 0 && x < innerWidth ? document.elementFromPoint(x, y) : null; if (!hh) return y >= innerHeight && scrollY + innerHeight >= document.documentElement.scrollHeight - 1; return hh !== e && !e.contains(hh) && !!hh.closest(SEL2); };
        const along = (a, z) => Array.from({ length: 9 }, (_, i) => a + (z - a) * i / 8);
        const edge = (pts) => pts.some(([x, y]) => against(x, y));
        const boxed = !!e.closest('.kit-ver') && (h >= min || ([1, 2].some((d) => edge(along(cx - l, cx + rr).map((x) => [x, cy - t - d]))) && [1, 2].some((d) => edge(along(cx - l, cx + rr).map((x) => [x, cy + b + d])))))
          && (w >= min || ([1, 2].some((d) => edge(along(cy - t, cy + b).map((y) => [cx - l - d, y]))) && [1, 2].some((d) => edge(along(cy - t, cy + b).map((y) => [cx + rr + d, y])))));
        const text = (e.getAttribute('aria-label') || e.textContent || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 24);
        out.push({ what: `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : e.classList.length ? `.${[...e.classList].join('.')}` : ''} «${text}»`, w, h, small: (w < min || h < min) && !boxed, boxed: (w < min || h < min) && boxed, screen: where });
      }
      scrollTo(0, 0);
      return out;
    }, [where, TAP_MIN]);
    for (const p of pages) {
      await open(p);
      const name = p || 'start';
      screens.push(name);
      const found = await measure(name);
      // The main screens of a single app: the tabs of its bottom nav (in-app links), one by one.
      const tabs = p ? [] : await page.evaluate(() => [...new Set([...document.querySelectorAll('nav a[href^="#"]')].filter((a) => a.getBoundingClientRect().width).map((a) => a.getAttribute('href')))].slice(0, 6));
      const all = [found];
      for (const h of tabs) {
        if (h === '#' || h === '#/') continue;
        await page.evaluate((x) => { location.hash = x; }, h);
        await page.waitForTimeout(500);
        screens.push(h);
        all.push(await measure(h));
      }
      for (const list of all) { count += list.length; small.push(...list.filter((x) => x.small)); boxed += list.filter((x) => x.boxed).length; }
    }
    await ctx.close();
    return { count, small, screens, boxed };
  } catch (e) {
    return { error: e.message.split('\n')[0] };
  } finally {
    await browser?.close();
    await server.close();
  }
}
const taps = noBrowser ? null : await measureTaps();

// ---------- the checks ----------
const checks = [];
const check = (id, tag, title, fn) => checks.push({ id, tag, title, fn });
const PASS = (reason) => ['PASS', reason], FAIL = (reason) => ['FAIL', reason], NA = (reason) => ['N/A', reason];
const all = (list, ok) => { const missing = list.filter((x) => !ok(x)); return missing.length ? FAIL(`missing: ${missing.join(', ')}`) : PASS(list.join(', ')); };

// README and docs (safe)
check('readme-shape', 'safe', 'README in the shared shape', () => all([
  ['mascot image', /<img src="docs\/mascot\.svg"/], ['centred <h1>', /<h1 align="center">/], ['▶ Play line', /▶ Play/], ['phones image', /<img src="docs\/phones\.png"/],
  ['## What it does', /^## What it does$/m], ['## Run it locally', /^## Run it locally$/m], ['## More', /^## More$/m],
  ['RV Labs footer', /Part of <a href="https:\/\/rvlabs\.app\/">RV Labs<\/a>: small apps with big mascots\./],
].map(([name, re]) => (re.test(readme) ? name : `!${name}`)), (x) => !x.startsWith('!')));
check('readme-images', 'safe', 'docs/mascot.svg (standalone) and docs/phones.png', () => {
  if (!has('docs/mascot.svg') || !has('docs/phones.png')) return FAIL(`missing ${['docs/mascot.svg', 'docs/phones.png'].filter((f) => !has(f)).join(' and ')}`);
  const svg = read('docs/mascot.svg');
  return /<script|<link|@import|href="http/.test(svg) ? FAIL('docs/mascot.svg loads something external or runs a script: GitHub will not show it') : PASS('both present, the SVG stands alone');
});
check('readme-no-emoji-headings', 'safe', 'no emoji in headings, no badges', () => {
  const bad = readme.split('\n').filter((l) => (/^#/.test(l) && /\p{Extended_Pictographic}/u.test(l)) || /shields\.io|!\[[^\]]*\]\([^)]*badge/i.test(l));
  return bad.length ? FAIL(bad[0].slice(0, 60)) : PASS('clean');
});
check('docs-development', 'safe', 'docs/DEVELOPMENT.md', () => (has('docs/DEVELOPMENT.md') ? PASS('present') : FAIL('missing: the long and technical notes live there')));
check('spec', 'safe', 'a spec (SPEC.md or docs/*spec*.md)', () => {
  const f = ['SPEC.md', ...ls('docs', /spec.*\.md$/i)].find(has);
  return f ? PASS(f) : FAIL('no SPEC.md: the plan, decisions and data formats');
});
check('claude-md', 'safe', 'CLAUDE.md with the project rules', () => {
  const c = read('CLAUDE.md');
  if (!c) return FAIL('missing');
  const need = [['ES source language', /ES is the source|Spanish is the (source|fallback)|CA \/ ES \/ EN/i], ['changelog rule', /CHANGELOG/], ['noreply commits', /noreply/]];
  const miss = need.filter(([, re]) => !re.test(c)).map(([n]) => n);
  return miss.length ? FAIL(`does not say: ${miss.join(', ')}`) : PASS('languages, changelog and commit rules');
});
check('repo-files', 'safe', '.nojekyll and .gitignore', () => all(['.nojekyll', '.gitignore'], has));

// Versions and releases (safe)
check('changelog-format', 'safe', 'CHANGELOG.md: Keep a Changelog + SemVer', () => {
  if (!releases.length) return FAIL('no "## [x.y.z] - date" entries');
  const v = releases.map((m) => m[1].split('.').map(Number));
  const sorted = v.every((x, i) => !i || x[0] < v[i - 1][0] || (x[0] === v[i - 1][0] && (x[1] < v[i - 1][1] || (x[1] === v[i - 1][1] && x[2] < v[i - 1][2]))));
  if (!sorted) return FAIL('versions are not newest first');
  if (releases.some((m) => !m[2])) return FAIL('an entry has no date');
  return PASS(`${releases.length} releases, newest ${releases[0][1]}`);
});
check('version-sync', 'safe', 'one version in the app and the changelog', () => {
  if (!VERSION) return FAIL(`no const VERSION in ${coreFile || 'app.js'}`);
  return VERSION === releases[0]?.[1] ? PASS(`${VERSION}`) : FAIL(`${coreFile} ${VERSION}, CHANGELOG ${releases[0]?.[1]}`);
});
check('cache-version', 'safe', 'service worker cache named after the version', () => {
  const cache = sw.match(/const CACHE = ['"]([^'"]+)['"]/)?.[1];
  if (!cache) return FAIL('no const CACHE in sw.js');
  return cache === `${repo}-${VERSION}` ? PASS(cache) : FAIL(`${cache}: name it ${repo}-${VERSION}, so every release changes sw.js and the check is mechanical`);
});
check('sw-files-exist', 'safe', 'every file in the service worker list exists', () => {
  const list = sw.match(/const (?:SHELL|PRECACHE) = \[([\s\S]*?)\];/)?.[1];
  if (!list) return FAIL('no SHELL or PRECACHE list in sw.js');
  const files = [...list.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1].replace(/^\.\//, '')).filter((f) => f && !f.endsWith('/'));
  const missing = files.filter((f) => !has(f));
  return missing.length ? FAIL(`missing: ${missing.join(', ')}`) : PASS(`${files.length} files`);
});
check('validate-script', 'safe', 'scripts/validate.mjs checks data and the version', () => {
  const v = read('scripts/validate.mjs');
  if (!v) return FAIL('no scripts/validate.mjs');
  const miss = [['three languages', /'es', 'ca', 'en'|\['es', 'ca', 'en'\]|LANGS/], ['the version', /CHANGELOG/], ['the cache name', /CACHE/], ['spoken lines', /12|words/]].filter(([, re]) => !re.test(v)).map(([n]) => n);
  return miss.length ? FAIL(`does not check ${miss.join(', ')}`) : PASS('languages, version, cache, spoken lines');
});
// A browser test is one that drives a browser (playwright, Chrome), whatever its name (test-browser.mjs, test-phone.mjs).
const drivesBrowser = (f) => /browser/.test(f) || /^\s*import\b[^\n]*['"](playwright(-core)?|puppeteer)['"]|\bimport\(\s*['"](playwright|puppeteer)|require\(\s*['"](playwright|puppeteer)|chromium\.launch\(/m.test(read(f));
check('pure-tests', 'safe', 'tests for the pure logic', () => {
  const t = scripts.filter((f) => /test/.test(f) && !drivesBrowser(f));
  return t.length ? PASS(t.join(', ')) : FAIL('no scripts/test*.mjs');
});
check('browser-test', 'safe', 'a real-browser test that covers the intro', () => {
  const t = read('scripts/test-browser.mjs');
  if (!t) return FAIL('no scripts/test-browser.mjs');
  return /intro/.test(t) && /reducedMotion|reduce/.test(t) ? PASS('present, covers the intro and reduced motion') : FAIL('present, but does not cover the intro and reduced motion');
});
check('npm-test', 'safe', '`npm test` runs every check', () => {
  const t = pkg?.scripts?.test || '';
  if (!t) return FAIL('no package.json test script');
  const miss = scripts.filter((f) => /validate|test/.test(f) && !t.includes(f));
  return miss.length ? FAIL(`npm test skips ${miss.join(', ')}`) : PASS(t.length > 70 ? `${t.slice(0, 70)}…` : t);
});
check('tooling', 'safe', 'tooling on Node and Google Chrome only', () => {
  const bad = [];
  if (/['"]uv['"]|resvg|['"]python3?['"]/.test(scriptText)) bad.push('a script needs uv or Python');
  if (/from 'playwright'|import\('playwright'\)/.test(scriptText) || pkg?.devDependencies?.playwright) bad.push('uses playwright (bundled Chromium) instead of playwright-core');
  if (/chromium\.launch\(/.test(scriptText) && !/channel: 'chrome'/.test(scriptText)) bad.push("chromium.launch without channel: 'chrome'");
  if (!scripts.length) return NA('no scripts');
  return bad.length ? FAIL(bad.join('; ')) : PASS('node + playwright-core + Chrome');
});
check('icon-script', 'safe', 'icons generated from the mascot by a script', () => (has('scripts/make-icons.mjs')
  ? (/docs\/mascot\.svg|docs', 'mascot\.svg/.test(read('scripts/make-icons.mjs')) ? PASS('scripts/make-icons.mjs, also writes docs/mascot.svg') : FAIL('scripts/make-icons.mjs does not write docs/mascot.svg'))
  : FAIL('no scripts/make-icons.mjs: icons and docs/mascot.svg are drawn by hand')));
check('icon-recipe', 'safe', 'icons by the kit\'s recipe: flat tile, the real head, a fitted maskable set, the shared portrait frame', () => {
  if (!has('kit/tools/icons.mjs')) return FAIL('the kit has no tools/icons.mjs (kit 1.4)');
  const bad = checkIcons(dir);
  return bad.length ? FAIL(bad.join('; ')) : PASS('icons/ and docs/mascot.svg made by kit/tools/icons.mjs');
});
check('label', 'safe', 'the name under the icon: one short word, the same for every launcher', () => {
  let m; try { m = JSON.parse(read('manifest.webmanifest')); } catch { return FAIL('no valid manifest.webmanifest'); }
  const apple = meta(/<meta name="apple-mobile-web-app-title" content="([^"]*)"/);
  const bad = [];
  if (!m.short_name) bad.push('no short_name');
  else if (labelWidth(m.short_name) > LABEL_MAX) bad.push(`"${m.short_name}" is about ${labelWidth(m.short_name)} px wide, a launcher shows about ${LABEL_MAX}`);
  if (apple == null) bad.push('no apple-mobile-web-app-title (an iPhone suggests the page title, which is cut)');
  else if (apple !== m.short_name) bad.push(`apple-mobile-web-app-title "${apple}" != short_name "${m.short_name}"`);
  return bad.length ? FAIL(bad.join('; ')) : PASS(m.short_name);
});
check('mascot-file', 'safe', 'the mascot in mascot.js (UMD: svg(pose), head(pose))', () => {
  const m = read('mascot.js');
  if (!m) return FAIL(`no mascot.js${hubLayout ? ' (the mascot is inside shared/app.js)' : ''}`);
  return /module\.exports/.test(m) && /svg\(/.test(m) && /head/.test(m) ? PASS('UMD with svg and head') : FAIL('mascot.js is not UMD with svg() and head()');
});

// Browser-facing tags (safe)
check('html-lang', 'safe', '<html lang> set', () => (/<html lang="(es|ca|en)"/.test(html) ? PASS(html.match(/<html lang="(\w+)"/)[1]) : FAIL('no lang on <html>')));
check('viewport', 'safe', 'viewport with viewport-fit=cover', () => (/name="viewport"[^>]*viewport-fit=cover/.test(html) ? PASS('present') : FAIL('no viewport-fit=cover: safe areas stay 0')));
check('title', 'safe', '<title> is "Name · Mascot"', () => {
  const t = meta(/<title>([^<]+)<\/title>/);
  if (t && / · /.test(t)) return PASS(t);
  // A title without the mascot on purpose (the mascot has the app's name): app.json says so with an explicit "title".
  const own = appJson.json?.title;
  const plain = (x) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  if (t && own && plain(t) === own) return PASS(`${t} (app.json title, on purpose)`);
  return FAIL(`"${t}": add " · Mascot", or set app.json "title" to it when the mascot has the app's name`);
});
check('description', 'safe', 'meta description', () => { const d = meta(/<meta name="description" content="([^"]+)"/); return d ? PASS(d.length > 60 ? `${d.slice(0, 60)}…` : d) : FAIL('missing'); });
check('favicon', 'safe', 'SVG favicon icons/icon.svg with a PNG fallback', () => {
  const svg = /<link rel="icon" href="icons\/icon\.svg" type="image\/svg\+xml">/.test(html) && has('icons/icon.svg');
  const png = [...html.matchAll(/<link rel="icon" href="([^"]+\.png)"/g)].some((m) => has(m[1]));
  return svg && png ? PASS('svg + png') : FAIL(`${svg ? '' : 'no icons/icon.svg link '}${png ? '' : 'no PNG fallback'}`.trim());
});
check('apple-touch-icon', 'safe', 'apple-touch-icon', () => { const f = meta(/<link rel="apple-touch-icon" href="([^"]+)"/); return f && has(f) ? PASS(f) : FAIL(f ? `${f} does not exist` : 'missing'); });
check('theme-color', 'safe', 'theme-color for light and dark', () => {
  if (!/prefers-color-scheme:\s*dark/.test(css)) return NA('the app has no dark theme');
  const l = /name="theme-color"[^>]*media="\(prefers-color-scheme: light\)"/.test(html), d = /name="theme-color"[^>]*media="\(prefers-color-scheme: dark\)"/.test(html);
  return l && d ? PASS('light and dark') : FAIL(`missing ${[!l && 'light', !d && 'dark'].filter(Boolean).join(' and ')} theme-color with a media query`);
});
check('og-tags', 'safe', 'og and twitter tags', () => {
  const need = ['og:type', 'og:url', 'og:title', 'og:description', 'og:image', 'og:image:width', 'og:image:height'];
  const miss = need.filter((p) => !html.includes(`property="${p}"`));
  if (!/name="twitter:card" content="summary_large_image"/.test(html)) miss.push('twitter:card');
  const img = meta(/property="og:image" content="([^"]+)"/) || '';
  const home = appJson.json?.url; // no url: the address check fails it; nothing to compare og:image with here
  if (img && home && !img.startsWith(`${home}icons/og.png`)) miss.push(`og:image is ${img}, not ${home}icons/og.png`);
  return miss.length ? FAIL(miss.join(', ')) : PASS('all, og:image absolute');
});
// The address (kit 1.5.1, docs/CONVENTIONS.md § 2): every app at https://<subdomain>.rvlabs.app/, CNAME on its branch, the old
// github.io address nowhere but in history. Behaviour: moving an app strands what its players saved at the old address.
check('address', 'behaviour', 'the app lives at https://<subdomain>.rvlabs.app/ (app.json subdomain and url, CNAME, no old address left)', () => {
  const j = appJson.json;
  if (!j) return FAIL('no app.json');
  if (!j.url) return FAIL(`no url in app.json: every app lives at https://<subdomain>.rvlabs.app/. node scripts/subdomain.mjs ${dir} (from the skeleton) sets it`);
  if (!j.subdomain) return FAIL(`no subdomain in app.json: still at ${j.url}. node scripts/subdomain.mjs ${dir} (from the skeleton) moves it`);
  const want = address(j.subdomain), host = new URL(want).host, bad = [];
  if (j.url !== want) bad.push(`app.json url is ${j.url}`);
  const cname = has('CNAME') ? read('CNAME').trim() : null;
  if (cname !== host) bad.push(`CNAME is ${cname == null ? 'missing' : `"${cname}"`}`);
  const old = new RegExp(`github\\.io\\\\?/${repo}(?![\\w-])`);
  const skip = new Set([...SKIP_DIRS].filter((d) => d !== 'docs'));
  const stale = (function walk(d) {
    return readdirSync(join(dir, d), { withFileTypes: true }).flatMap((e) => {
      if (e.name.startsWith('.')) return [];
      const p = d === '.' ? e.name : `${d}/${e.name}`;
      if (e.isDirectory()) return (skip.has(e.name) && d === '.') || e.name === 'node_modules' ? [] : walk(p);
      if (/(^|\/)CHANGELOG\.md$/.test(p) || p === 'data/news.json' || !/\.(html|css|m?js|json|webmanifest|md|txt|ya?ml)$/.test(e.name)) return [];
      return old.test(read(p)) ? [p] : [];
    });
  })('.');
  if (stale.length) bad.push(`the old address still in ${stale.join(', ')}`);
  return bad.length ? FAIL(bad.join('; ')) : PASS(want);
});
check('og-image', 'safe', 'icons/og.png is 1200 × 630', () => { const s = pngSize('icons/og.png'); return s === '1200x630' ? PASS(s) : FAIL(s ? s : 'missing'); });
check('manifest', 'safe', 'manifest: names, relative start, standalone, icons, maskable', () => {
  let m; try { m = JSON.parse(read('manifest.webmanifest')); } catch { return FAIL('no valid manifest.webmanifest'); }
  const bad = ['name', 'short_name', 'description', 'theme_color', 'background_color'].filter((k) => !m[k]);
  if (m.start_url !== './') bad.push(`start_url ${m.start_url}`);
  if (m.display !== 'standalone') bad.push('display');
  for (const i of m.icons || []) if (!has(i.src)) bad.push(`${i.src} missing`);
  if (!(m.icons || []).some((i) => /maskable/.test(i.purpose || ''))) bad.push('no maskable icon');
  if (!(m.icons || []).some((i) => i.sizes === '512x512')) bad.push('no 512 icon');
  return bad.length ? FAIL(bad.join(', ')) : PASS('complete');
});
check('relative-paths', 'safe', 'relative paths only', () => (/(?:src|href)="\/(?!\/)/.test(html) ? FAIL('index.html has an absolute /path') : PASS('index.html')));

// The intro (behaviour)
const introKey = `${repo}.intro`;
const introFiles = [['index.html', html], ...jsFiles.map((f) => [f, read(f)])].filter(([, s]) => s.includes(introKey));
const introCode = introFiles.map(([, s]) => s).join('\n');
check('intro-key', 'behaviour', `intro once per app open (sessionStorage '${introKey}')`, () => {
  if (kitUses('intro')) { const id = introTag.match(/data-id="([^"]+)"/)[1]; return id === repo ? PASS(`kit/intro.js data-id="${id}"`) : FAIL(`kit/intro.js data-id="${id}", the repo is ${repo}`); }
  if (!introFiles.length) return /intro/i.test(code) ? FAIL(`an intro, but not under the key ${introKey}`) : FAIL('no intro');
  return /sessionStorage/.test(introCode) ? PASS(introFiles.map(([f]) => f).join(', ')) : FAIL('the key is not in sessionStorage');
});
check('intro-force', 'behaviour', '?intro forces the intro', viaKit('intro', () => (/[?&]intro|has\('intro'\)/.test(introCode) ? PASS('present') : FAIL('no ?intro'))));
check('intro-reduced-motion', 'behaviour', 'no intro with reduced motion', viaKit('intro', () => (/prefers-reduced-motion|calm\(|reduced\b|calm\.matches/.test(introCode) ? PASS('checked') : FAIL('the intro ignores prefers-reduced-motion'))));
check('intro-before-paint', 'behaviour', 'intro decided before the first paint (no flash of the hub)', () => {
  const at = kitUses('intro') ? html.indexOf(introTag) : html.search(/<script>[^<]*intro/), content = html.search(/<header|<main|<div class="wrap"/);
  return at >= 0 && (content < 0 || at < content) ? PASS(kitUses('intro') ? 'kit/intro.js, a blocking script before the content' : 'inline script before the content') : FAIL('the hub can paint before the intro starts');
});
check('intro-tap-skip', 'behaviour', 'a tap skips the intro', viaKit('intro', () => (introFiles.some(([, s]) => /pointerdown|'click'/.test(s)) || /intro[\s\S]{0,2500}(pointerdown|addEventListener\('click')/.test(code) ? PASS('a tap listener') : FAIL('no tap to skip'))));
check('intro-hub-only', 'behaviour', 'the intro plays on the hub only', () => {
  if (kitUses('intro')) return PASS('kit/intro.js plays on the hub route only');
  if (hubLayout) return PASS('it lives in the hub page only');
  return /location\.hash/.test(introCode) || /intro[\s\S]{0,800}location\.hash|location\.hash[\s\S]{0,400}intro/.test(code) ? PASS('checks the route') : FAIL('plays on any route');
});

// Updates and offline (behaviour)
check('sw-network-first', 'behaviour', 'service worker: network first, offline fallback', () => {
  if (!sw) return FAIL('no sw.js');
  const fetchAt = sw.indexOf("addEventListener('fetch'");
  const body = sw.slice(fetchAt);
  return /no-cache/.test(sw) && /fetch\(|fetchFresh\(/.test(body) && /index\.html|navigate/.test(sw) ? PASS('network first, cache: no-cache, index.html offline') : FAIL('not network-first with an offline page');
});
check('update-on-return', 'behaviour', 'checks for a new version when the app comes back', viaKit('update', () => (/visibilitychange[\s\S]{0,200}\.update\(\)|check\(\)[\s\S]{0,300}visibilitychange/.test(code) ? PASS('reg.update() on visibilitychange') : FAIL('an installed app resumed from the background keeps the old version'))));
check('update-reload', 'behaviour', 'reloads once on controllerchange, never while busy', () => {
  if (kitUses('update')) return PASS('kit/update.js (busy: Kit.update.busy)');
  if (!/controllerchange/.test(code)) return FAIL('no controllerchange reload: a new version runs only after a manual restart');
  return /busy|reloadPending|reloadState|match\)/.test(code) ? PASS('reload once, waits while busy') : FAIL('reloads even in the middle of something');
});
check('update-after-install', 'behaviour', 'an update during the first session reloads too', () => {
  if (kitUses('update')) return PASS('kit/update.js');
  if (!/controllerchange/.test(code)) return NA('no update reload');
  return /const hadController/.test(code) ? FAIL('hadController is fixed at load: after a first install every later controllerchange is ignored until the app is reopened') : PASS('only the first claim is skipped');
});

// Shell (behaviour)
check('storage-prefix', 'behaviour', `everything in localStorage under one prefix (${repo}.)`, () => {
  const found = new Set();
  for (const m of code.matchAll(/(?:localStorage\.(?:get|set|remove)Item|store\.(?:get|set|del))\(\s*['"]([a-z][\w-]*)\./g)) found.add(m[1]);
  for (const m of code.matchAll(/localStorage\.(?:get|set|remove)Item\(\s*['"]([a-z][\w-]*)\.['"]\s*\+/g)) found.add(m[1]);
  for (const m of code.matchAll(/localStorage\.(?:get|set|remove)Item\(\s*`([a-z][\w-]*)\.\$\{/g)) found.add(m[1]);
  for (const m of code.matchAll(/KEY\s*=\s*\{?[^;\n]*?['"]([a-z][\w-]*)\.([\w-]+)['"]/g)) if (m[2] !== 'intro') found.add(m[1]); // the intro key is sessionStorage
  for (const m of code.matchAll(/const (?:STORE|PREFIX) = ['"]([a-z][\w-]*)['"]/g)) found.add(m[1]);
  if (!found.size) return NA('no prefixed keys found');
  const list = [...found];
  return list.length === 1 && list[0] === repo ? PASS(`${repo}.*`) : FAIL(`keys under ${list.map((p) => `${p}.`).join(', ')}; the intro key is ${introKey} (moving them needs a migration)`);
});
check('languages', 'behaviour', 'ES, CA and EN with a switch', () => {
  const langs = /\[\s*'es',\s*'ca',\s*'en'\s*\]|\[\s*'ca',\s*'es',\s*'en'\s*\]/.test(code);
  const ui = /data-lang=|langSwitch|lang-switch|\.switcher\(/.test(html + code);
  return langs && ui ? PASS('three languages and a switch') : FAIL(`${langs ? '' : 'not all three languages '}${ui ? '' : 'no language switch'}`.trim());
});
// Kit 1.5: one language switch, the kit's (L.switcher: CA · ES · EN, 44 × 44 taps); the app sets only the --kit-langs-* tokens.
// Every page, script and stylesheet of the app's own, in any folder (a hub's games too), but never kit/.
check('lang-switch', 'behaviour', 'the language switch is the kit\'s (L.switcher, CA · ES · EN), the app sets only its look (--kit-langs-*)', () => {
  const bad = switchProblems({ html: ownPages, js: ownCode, css: allCss });
  if (bad.length) return FAIL(bad.join('; '));
  return /\.switcher\(/.test(ownCode) ? PASS('L.switcher, no buttons or switch styles of its own') : FAIL('no L.switcher(el): the kit builds the language switch');
});
check('lang-detect', 'behaviour', 'the first open follows the phone\'s languages, else English (no fallback of the app\'s own)', () => {
  if (!/Kit\s*\??\.\s*i18n\(/.test(ownCode)) return FAIL('no Kit.i18n: the first open does not follow the kit\'s rule');
  const bad = detectProblems({ js: ownCode });
  return bad.length ? FAIL(bad.join('; ')) : PASS('Kit.i18n with no fallback');
});
// Kit 1.5: one speech bubble, the kit's (.kit-bubble, data-tail); the app sets only its look (--kit-bubble-*, --kit-tail-at). It fails an app
// that draws its own tail (a ::before or ::after on a bubble) or reshapes the kit's (border, background, radius, shadow, padding…).
check('bubble', 'behaviour', 'the mascot\'s speech bubble is the kit\'s (.kit-bubble, data-tail), the app sets only its look (--kit-bubble-*)', () => {
  const bad = bubbleProblems({ html: ownPages, js: ownCode, css: allCss });
  if (bad.length) return FAIL(bad.join('; '));
  return /\bkit-bubble\b/.test(ownPages + ownCode) ? PASS('.kit-bubble, no tail or outline of its own') : NA('no speech bubble with a tail');
});
check('mute', 'behaviour', 'one mute for sound and voice', () => {
  const src = kitCode;
  // Sound of its own (Web Audio, the browser's voice) or through the kit (Kit.sound, Kit.speech: plays and speaks behind the app's mute).
  const own = /speechSynthesis|AudioContext/.test(src), viaKitSound = /\bKit\s*\??\.\s*(sound|speech)\b/.test(src);
  if (!own && !viaKitSound) return NA('no sound');
  const how = [own && 'its own', viaKitSound && 'Kit.sound / Kit.speech'].filter(Boolean).join(' and ');
  return /mute/i.test(src) ? PASS(`present (${how})`) : FAIL(`sound (${how}) with no mute`);
});
check('install', 'behaviour', 'install button with help when the browser cannot prompt', () => {
  if (kitUses('install') || kitUses('footer')) return PASS('kit/install.js');
  if (!/beforeinstallprompt/.test(code)) return FAIL('no install button');
  return /installOther|installIOS|Add to Home Screen|Añadir a pantalla/.test(code) ? PASS('prompt, and help otherwise') : FAIL('no help when the browser cannot prompt');
});
check('footer-version', 'behaviour', 'the version in the footer', () => (/v\$\{VERSION\}|'v' \+ E\.VERSION|'v' \+ VERSION|v\$\{M\.VERSION\}|VERSION/.test(code) && /foot|footer/.test(code + html) ? PASS('shown') : FAIL('not shown')));
check('footer-rvlabs', 'behaviour', 'a quiet RV Labs link to https://rvlabs.app/', viaKit('footer', () => (/href="https:\/\/rvlabs\.app\/"/.test(html + code) ? PASS('present') : FAIL('missing'))));
check('whats-new', 'behaviour', 'a player-facing "What\'s new"', () => {
  const f = ['news.js', 'data/news.json'].find(has);
  return f ? PASS(f) : FAIL('only the technical CHANGELOG.md');
});
check('changelog-in-app', 'behaviour', 'the changelog reachable from the footer', () => {
  if (kitUses('news') && /Kit\.news\.changelog\(/.test(kitCode)) return PASS('Kit.news.changelog, inside the app');
  const uncommented = code.replace(/\/\/[^\n]*/g, '');
  if (/fetch\(\s*['"]CHANGELOG\.md/.test(uncommented)) return PASS('shown inside the app');
  return /CHANGELOG\.md/.test(uncommented) ? PASS('linked (outside the app)') : FAIL('the footer does not lead to the changelog');
});
check('dark-theme', 'behaviour', 'light and dark theme', () => (/prefers-color-scheme:\s*dark/.test(css) ? PASS('prefers-color-scheme') : FAIL('light only')));
check('reduced-motion', 'behaviour', 'animations off with reduced motion', () => (/prefers-reduced-motion/.test(css) ? PASS('in CSS') : FAIL('no prefers-reduced-motion in CSS')));
check('safe-areas', 'behaviour', 'safe areas (notch, home bar)', () => (/env\(safe-area-inset/.test(css) ? PASS('env(safe-area-inset-*)') : FAIL('no safe-area insets')));
check('fluid-sizing', 'behaviour', 'fluid sizes (clamp, dvh)', () => {
  const c = /clamp\(/.test(css), v = /\d(dvh|svh)\b/.test(css);
  return c && v ? PASS('clamp and dvh/svh') : FAIL(`${c ? '' : 'no clamp() '}${v ? '' : 'no dvh/svh'}`.trim());
});
// Upright on phones (docs/CONVENTIONS.md § 10): the turn-your-phone screen on every page with the kit, unless the page is played
// sideways on purpose (<html data-sideways>). An app whose index.html says so is a sideways app: its floor is 640×360 too.
const isSideways = (page) => /<html\b[^>]*\sdata-sideways\b/.test(page);
const sidewaysApp = isSideways(html);
check('turn-phone', 'behaviour', 'upright on phones: the turn-your-phone screen (kit/turn.js), or sideways on purpose (<html data-sideways>)', () => {
  if (sidewaysApp) return PASS('played sideways: <html data-sideways>');
  const without = ownFiles.filter((f) => f.endsWith('.html') && /kit\/core\.js"/.test(read(f)) && !/kit\/turn\.js"/.test(read(f)) && !isSideways(read(f)));
  if (!kitLoaded.has('turn')) return FAIL('no page loads kit/turn.js');
  return without.length ? FAIL(`kit/turn.js not loaded by ${without.join(', ')}`) : PASS('kit/turn.js');
});
// The browser tests exercise the floor, 360×640, and one tablet or computer size, 1280×720 (a sideways app: 640×360 instead).
// A size counts written as [360, 640], { width: 360, height: 640 } or '360x640'. Nothing below the floor is asked for.
const sizeIn = (t, w, h) => new RegExp(`\\[\\s*${w}\\s*,\\s*${h}\\s*[,\\]]|width:\\s*${w}\\s*,\\s*height:\\s*${h}\\b|['"\`]${w}x${h}['"\`]`).test(t);
check('smallest-screen', 'safe', 'the browser tests cover the smallest supported screen (360×640) and a tablet or computer (1280×720); a sideways app, 360×640 and 640×360', () => {
  const tests = scripts.filter((f) => /test/.test(f) && drivesBrowser(f));
  if (!tests.length) return FAIL('no browser test');
  const text = tests.map(read).join('\n');
  const want = [[360, 640, 'upright'], sidewaysApp ? [640, 360, 'sideways'] : [1280, 720, 'a tablet or computer']];
  const miss = want.filter(([w, h]) => !sizeIn(text, w, h)).map(([w, h, k]) => `${w}×${h} (${k})`);
  return miss.length ? FAIL(`${tests.join(', ')} never use${tests.length > 1 ? '' : 's'} ${miss.join(' or ')}: add them to the sizes the screens are checked at`) : PASS(`${tests.join(', ')}: ${want.map(([w, h]) => `${w}×${h}`).join(' and ')}`);
});
check('toast', 'behaviour', 'a toast for short messages', () => (/toast/.test(code + css) ? PASS('present') : FAIL('missing')));
check('bottom-nav', 'behaviour', 'bottom nav for the main screens', () => (/class="nav"|id="nav"|\.nav\b|bottom-nav|tabbar/.test(html + css) ? PASS('present') : NA('no bottom nav (needed only with two or more main screens)')));

// The kit and app.json (safe), and the kit's features (behaviour)
check('kit-present', 'safe', 'kit/ is an untouched copy of the RV Labs kit', () => {
  if (!has('kit')) return FAIL('no kit/: node scripts/sync.mjs <app> in the skeleton');
  const r = verifyKit(join(dir, 'kit'));
  return r.ok ? PASS(`kit ${r.version}, matches its MANIFEST.json`) : FAIL(r.problems.slice(0, 3).join('; '));
});
check('kit-current', 'safe', 'kit/ is the skeleton\'s current kit', () => {
  if (!has('kit/MANIFEST.json')) return FAIL('no kit/MANIFEST.json');
  const here = kitManifest(KIT_DIR);
  let there; try { there = JSON.parse(read('kit/MANIFEST.json')); } catch { return FAIL('kit/MANIFEST.json is not JSON'); }
  const differ = [...new Set([...Object.keys(here.files), ...Object.keys(there.files || {})])].filter((f) => here.files[f] !== there.files?.[f]);
  if (there.kit !== here.kit) return FAIL(`kit ${there.kit}, the skeleton has ${here.kit}: node scripts/sync.mjs <app>`);
  return differ.length ? FAIL(`${differ.length} file(s) differ from the skeleton's kit (${differ.slice(0, 3).join(', ')}): sync`) : PASS(`kit ${here.kit}`);
});
check('kit-modules', 'behaviour', 'every kit module loaded and in use', () => {
  if (!has('kit')) return FAIL('no kit/');
  const missing = KIT_MODULES.filter((m) => !kitLoaded.has(m));
  const unused = KIT_MODULES.filter((m) => kitLoaded.has(m) && !kitUses(m));
  const bad = [...missing.map((m) => `kit/${m}.js not loaded`), ...unused.map((m) => (m === 'intro' ? 'kit/intro.js has no data-id' : `kit/${m}.js loaded but Kit.${m} never called`))];
  if (!/kit\/kit\.css/.test(pages)) bad.push('kit/kit.css not linked');
  return bad.length ? FAIL(bad.join(', ')) : PASS(KIT_MODULES.join(', '));
});
check('app-json', 'safe', 'app.json valid, and every place that repeats it agrees', () => {
  if (!appJson.json) return FAIL(`${appJson.error}: docs/CONVENTIONS.md § 13`);
  const bad = appJsonProblems(appJson.json);
  if (bad.length) return FAIL(bad.slice(0, 3).join('; '));
  const off = appJsonCompare(dir, appJson.json).filter((r) => !r.ok);
  return off.length ? FAIL(`${off.map((r) => r.where).join(', ')} disagree: node kit/tools/app-json.mjs --write`) : PASS(`${appJson.json.id}`);
});
check('backup', 'behaviour', 'backup and restore of the player\'s data (Kit.backup)', () => (/Kit\.backup\.start\(/.test(kitCode) ? PASS('Kit.backup.start') : FAIL('no Kit.backup.start: a new phone loses everything')));
check('season', 'behaviour', 'seasonal costumes on the mascot (Kit.season)', () => {
  if (appJson.json?.seasons === false) return PASS('off on purpose (app.json seasons: false)');
  if (!/Kit\.season\.start\(/.test(kitCode)) return FAIL('no Kit.season.start');
  return appJson.json?.costume ? PASS('Kit.season.start, app.json costume') : FAIL('Kit.season.start, but no costume in app.json: the hats have nowhere to go');
});
check('secrets', 'behaviour', 'secrets: taps on the mascot, the party (Kit.secrets)', () => (/Kit\.secrets\.start\(/.test(kitCode) ? PASS('Kit.secrets.start') : FAIL('no Kit.secrets.start')));
check('ci-workflow', 'safe', 'CI runs the tests and the kit check on every push', () => {
  const wf = ls('.github/workflows', /\.ya?ml$/).map(read).join('\n');
  if (!wf) return FAIL('no .github/workflows/*.yml (copy the skeleton\'s test.yml)');
  const miss = [['npm test', /npm test/], ['the kit check', /kit\/tools\/check\.mjs/]].filter(([, re]) => !re.test(wf)).map(([n]) => n);
  return miss.length ? FAIL(`the workflow does not run ${miss.join(' or ')}`) : PASS('npm test and node kit/tools/check.mjs');
});
// Kit 1.3: the mascot's own jingle, a share card, and kit updates by themselves (docs/KIT.md, CONVENTIONS § 14).
check('jingle', 'safe', 'the mascot has a jingle of its own (app.json sound.jingle)', () => {
  const s = appJson.json?.sound;
  if (!s || !s.jingle) return FAIL('no app.json sound.jingle: give the mascot its own (the skeleton\'s docs/KIT.md, "One jingle per mascot")');
  const bad = KitSound.check(s);
  if (bad.length) return FAIL(bad.slice(0, 2).join('; '));
  const notes = (j) => KitSound.parse(j).events.map((e) => `${e.at}:${e.d}:${e.f.join('+')}`).join(' ');
  const mine = notes(s.jingle);
  if (mine === notes(KitSound.DEFAULT_JINGLE)) return FAIL('the placeholder jingle new-app.mjs writes: compose the mascot\'s own');
  let pip = null;
  try { pip = JSON.parse(readFileSync(join(KIT_DIR, '..', 'app.json'), 'utf8')); } catch { /* no skeleton app.json */ }
  if (pip?.sound?.jingle && appJson.json.id !== pip.id && mine === notes(pip.sound.jingle)) return FAIL('Pip\'s jingle: a new app never keeps the skeleton\'s jingle');
  return PASS(`${KitSound.parse(s.jingle).length.toFixed(2)} s, ${s.timbre ? `timbre ${typeof s.timbre === 'string' ? s.timbre : 'custom'}` : 'the soft timbre'}`);
});
// Kit.share.open( / Kit.share.card( in any of the app's own files, with optional chaining (window.Kit?.share?.open) or through
// an alias (const share = Kit.share; share.open(…)).
const sharesCard = (src) => {
  if (/\bKit\s*\??\.\s*share\s*\??\.\s*(open|card)\s*\??\.?\s*\(/.test(src)) return true;
  if (/\{[^}]*\b(open|card)\b[^}]*\}\s*=\s*(?:window\s*\??\.\s*)?Kit\s*\??\.\s*share\b/.test(src)) return true; // const { open } = Kit.share
  for (const m of src.matchAll(/(?:const|let|var)\s+([\w$]+)\s*=\s*(?:window\s*\??\.\s*)?Kit\s*\??\.\s*share\b(?!\s*\??\.)/g)) {
    if (new RegExp(`(?<![\\w$.])${m[1].replace(/\$/g, '\\$')}\\s*\\??\\.\\s*(open|card)\\s*\\(`).test(src)) return true;
  }
  return false;
};
check('share-card', 'safe', 'at least one share card (Kit.share)', () => {
  if (!sharesCard(kitCode)) return FAIL('no Kit.share.open or Kit.share.card: put one Share button where a result shows');
  return kitLoaded.has('share') ? PASS('Kit.share, kit/share.js loaded') : FAIL('Kit.share is called, but no page loads kit/share.js');
});
check('kit-update', 'safe', 'the kit updates itself (.github/workflows/kit-update.yml, the skeleton\'s)', () => {
  const mine = read('.github/workflows/kit-update.yml');
  if (!mine) return FAIL('missing: node scripts/sync.mjs --workflow <app> in the skeleton installs it');
  return mine === readFileSync(join(KIT_DIR, '..', '.github/workflows/kit-update.yml'), 'utf8') ? PASS('the skeleton\'s, unchanged') : FAIL('differs from the skeleton\'s: node scripts/sync.mjs --workflow <app>');
});

// Tap targets (behaviour, 1.3.2): every button and link on the main screens takes a tap about 44 px across (CONVENTIONS § 10).
// Measured in Chrome at 360 × 640, the way a finger finds it: from the middle of each control outwards, as far as a tap still
// lands on it (elementFromPoint), so an invisible hit area (padding, a ::after) counts and a neighbour that covers it does not.
// A link inside a sentence, or broken over two lines, is left out (text links are exempt), and so is anything hidden, disabled or covered.
check('tap-size', 'behaviour', 'buttons and links on the main screens are at least about 40 px to tap', () => {
  if (!taps) return NA('skipped (--no-browser)');
  if (taps.error) return NA(`not measured: ${taps.error}`);
  const small = taps.small;
  const note = taps.boxed ? ` (${taps.boxed} kit footer link${taps.boxed > 1 ? 's' : ''} under ${TAP_MIN} px with no more room around ${taps.boxed > 1 ? 'them' : 'it'})` : '';
  if (!small.length) return PASS(`${taps.count} controls on ${taps.screens.join(', ')} at 360×640${note}`);
  // kit 1.6.1: the one-line fix for most of them (the app's name in the top bar first of all), named where the kit has it.
  const hint = /\.kit-tap\b/.test(read('kit/kit.css')) ? '; add class="kit-tap" to each (kit 1.6.1: a 44 × 44 tap, nothing drawn or moved; docs/CONVENTIONS.md § 10)' : '; grow each one\'s tap area (docs/CONVENTIONS.md § 10; kit 1.6.1 has class="kit-tap" for it)';
  return FAIL(`${small.length} of ${taps.count} under ${TAP_MIN} px: ${small.slice(0, 6).map((x) => `${x.screen} ${x.what} ${x.w}×${x.h}`).join('; ')}${small.length > 6 ? '; …' : ''}${hint}`);
});

// ---------- run ----------
// app.json "accept": { "<check id>": "why" } marks a known difference as accepted: that check reports ACCEPTED with the reason
// (and what it found) instead of FAIL. An entry for a check that does not exist, or that passes, is a warning: remove it.
const accept = appJson.json && appJson.json.accept && typeof appJson.json.accept === 'object' && !Array.isArray(appJson.json.accept) ? appJson.json.accept : {};
const warnings = [];
const results = checks.map(({ id, tag, title, fn }) => {
  let status, reason;
  try { [status, reason] = fn(); } catch (e) { [status, reason] = ['FAIL', `the check crashed: ${e.message}`]; }
  const why = Object.hasOwn(accept, id) ? String(accept[id]) : null;
  if (why != null && status === 'FAIL') return { id, tag, title, status: 'ACCEPTED', reason: `${why} (found: ${reason})`, accepted: why, found: reason };
  if (why != null) warnings.push(`app.json accept "${id}": the check ${status === 'PASS' ? 'passes' : 'does not apply'} now, remove the entry`);
  return { id, tag, title, status, reason };
});
const ids = new Set(checks.map((c) => c.id));
for (const id of Object.keys(accept)) if (!ids.has(id)) warnings.push(`app.json accept "${id}": no such check, remove the entry (checks: node scripts/audit.mjs <app> --json)`);
const count = (s, tag) => results.filter((r) => r.status === s && (!tag || r.tag === tag)).length;
const summary = { app: repo, path: dir, layout: hubLayout ? 'hub' : 'single', version: VERSION || null, pass: count('PASS'), fail: count('FAIL'), accepted: count('ACCEPTED'), na: count('N/A'), failSafe: count('FAIL', 'safe'), failBehaviour: count('FAIL', 'behaviour'), warnings: warnings.length };
if (asJson) console.log(JSON.stringify({ ...summary, checks: results, warnings }, null, 2));
else {
  console.log(`${repo} (${summary.layout} layout, v${VERSION || '?'})`);
  for (const r of results) console.log(`${r.status === 'ACCEPTED' ? 'ACPT' : r.status.padEnd(4)}  ${r.tag.padEnd(9)}  ${r.id.padEnd(24)} ${r.reason}`);
  for (const w of warnings) console.log(`WARN  ${w}`);
  console.log(`\n${summary.pass} PASS, ${summary.fail} FAIL (${summary.failSafe} safe, ${summary.failBehaviour} behaviour), ${summary.accepted} ACCEPTED, ${summary.na} N/A${warnings.length ? `, ${warnings.length} warning(s)` : ''}`);
}
process.exitCode = summary.fail ? 1 : 0;
