// Tests for the pure logic: node scripts/test.mjs. No dependencies, no browser.
// Pure files are UMD (like mix.js and mascot.js), so Node can require them as they are.
// Every rule change in a pure file gets a test here.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Mix = require(join(root, 'mix.js'));
const Mascot = require(join(root, 'mascot.js'));
const Season = require(join(root, 'kit/season.js'));
const Backup = require(join(root, 'kit/backup.js'));
const News = require(join(root, 'kit/news.js'));
const I18n = require(join(root, 'kit/i18n.js'));
const Sound = require(join(root, 'kit/sound.js'));
const Share = require(join(root, 'kit/share.js'));
const Footer = require(join(root, 'kit/footer.js'));
const { langProblems } = await import('../kit/tools/langs.mjs');
const { bubbleProblems, bubbleClasses } = await import('../kit/tools/bubble.mjs');
const { inspect, release, bump } = await import('../kit/tools/release.mjs');
const AppJson = await import('../kit/tools/app-json.mjs');
// The skeleton's own tools (the audit, the kit update, docs/KIT.md) are not in an app made by new-app.mjs: their tests run here only.
const SKELETON = existsSync(join(root, 'scripts/kit-update.mjs')) && existsSync(join(root, 'scripts/audit.mjs')) && existsSync(join(root, 'docs/KIT.md'));
const { compare: kitCompare, plan: kitPlan } = SKELETON ? await import('./kit-update.mjs') : {};
const SKELETON_TESTS = /^(audit|kit update|sound: the jingle table|new-app|subdomain)/;
const mixes = JSON.parse(readFileSync(join(root, 'data/mixes.json'), 'utf8'));

let failed = 0, count = 0;
function test(name, fn) {
  if (!SKELETON && SKELETON_TESTS.test(name)) return;
  count++;
  try { fn(); } catch (e) { failed++; console.error(`✗ ${name}\n  ${e.message.split('\n').join('\n  ')}`); }
}

// ---------- the example feature (delete with mix.js) ----------
test('mix: the order of the two elements does not matter', () => {
  assert.equal(Mix.key('water', 'fire'), Mix.key('fire', 'water'));
  assert.equal(Mix.find(mixes, 'fire', 'water').id, 'steam');
  assert.equal(Mix.find(mixes, 'water', 'fire').id, 'steam');
});
test('mix: an element with itself is a mix too', () => {
  assert.equal(Mix.find(mixes, 'water', 'water').id, 'sea');
});
test('mix: an unknown pair gives null', () => {
  assert.equal(Mix.find(mixes, 'water', 'nope'), null);
  assert.equal(Mix.find({}, 'water', 'fire'), null);
});
test('mix: every pair of elements has exactly one result', () => {
  const ids = Object.keys(mixes.elements);
  for (const a of ids) for (const b of ids) assert.ok(Mix.find(mixes, a, b), `${a} + ${b} has no result`);
  const pairs = (ids.length * (ids.length + 1)) / 2;
  assert.equal(mixes.results.length, pairs, `${ids.length} elements make ${pairs} pairs`);
});
test('record: a new id is added and is fresh; a known one is not; the list given is never changed', () => {
  const before = ['sea'];
  const a = Mix.record(before, 'sun');
  assert.deepEqual(a, { found: ['sea', 'sun'], fresh: true });
  assert.deepEqual(before, ['sea']);
  assert.deepEqual(Mix.record(a.found, 'sea'), { found: ['sea', 'sun'], fresh: false });
  assert.deepEqual(Mix.record(null, 'sea'), { found: ['sea'], fresh: true }); // nothing saved yet
});
test('progress: counts found results only once, and ignores ids that left the data', () => {
  assert.deepEqual(Mix.progress(['sea', 'sea', 'gone'], mixes), { n: 1, total: mixes.results.length });
  assert.deepEqual(Mix.progress(undefined, mixes), { n: 0, total: mixes.results.length });
});
test('blend: the average of two colours', () => {
  assert.equal(Mix.blend('#000000', '#ffffff'), '#808080');
  assert.equal(Mix.blend('#54fefe', '#54fefe'), '#54fefe');
  assert.equal(Mix.blend('#ff0000', '#0000ff'), '#800080');
});

// ---------- the mascot ----------
test('mascot: every pose draws, with the parts the app animates, and no text or external assets', () => {
  for (const pose of Mascot.POSES) {
    const svg = Mascot.svg(pose);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    for (const part of ['mascot-body', 'mascot-eyes', 'mascot-mouth', 'mascot-cork', 'mascot-bubbles']) assert.ok(svg.includes(part), `${pose}: no ${part}`);
    assert.ok(!/<text|<image|href="http|<script|<style/.test(svg), `${pose}: text, a script, a style or an external asset`);
  }
  assert.ok(Mascot.svg('idle').includes('mascot-pupils'), 'idle has pupils that can follow a tap');
  assert.ok(!Mascot.head('cheer').includes('mascot-arm'), 'the head has no arms');
});
test('mascot: an unknown pose falls back to idle, and two flasks on one page do not share a clip path', () => {
  assert.ok(Mascot.svg('nope').includes('pose-idle'));
  const id = (s) => s.match(/clipPath id="([^"]+)"/)[1];
  assert.notEqual(id(Mascot.svg()), id(Mascot.svg()));
});

// ---------- the kit (pure parts) ----------
const day = (s) => new Date(`${s}T12:00`);
test('season: the date picks the costume, the first match wins', () => {
  const at = (d, o) => Season.pick(day(d), o);
  assert.equal(at('2026-12-01'), 'christmas');
  assert.equal(at('2026-12-31'), 'christmas');
  assert.equal(at('2027-01-06'), 'christmas', 'until Epiphany');
  assert.equal(at('2027-01-07'), null);
  assert.equal(at('2027-01-01'), 'newyear', 'New Year beats Christmas');
  assert.equal(at('2026-04-23'), 'santjordi');
  assert.equal(at('2026-04-24'), null);
  assert.equal(at('2026-10-23'), null);
  assert.equal(at('2026-10-24'), 'halloween');
  assert.equal(at('2026-10-31'), 'halloween');
  assert.equal(at('2026-11-01'), null);
  assert.equal(at('2026-07-01'), 'summer');
  assert.equal(at('2026-08-31'), 'summer');
  assert.equal(at('2026-09-01'), null);
  assert.equal(at('2026-12-05', { birthday: '12-05' }), 'birthday', 'the birthday beats Christmas');
  assert.equal(at('2026-07-10', { birthday: '2025-07-10' }), 'birthday', 'a full date counts by month and day');
  assert.equal(at('2026-07-10', { skip: ['summer'] }), null);
  assert.equal(at('2026-12-05', { birthday: '12-05', skip: ['birthday'] }), 'christmas');
});
test('season: every accessory draws as plain SVG, no text, no scripts, no external assets', () => {
  for (const name of ['santa', 'party', 'partyGold', 'witch', 'rose', 'shades', 'gift', 'balloon', 'balloonGold', 'pumpkin', 'lolly', 'roseStem']) {
    const a = Season.art(name, '#123456', 4);
    assert.ok(a.length > 50, `${name} draws`);
    assert.ok(!/<text|<image|href=|<script|<style|NaN|undefined/.test(a), `${name}: clean`);
  }
});
test('season: place() puts each accessory on its anchor, per pose and per season, and modes decide head or hand', () => {
  const c = { into: '.body', head: { x: 100, y: 30, w: 50, into: '.cork' }, eyes: { x: 100, y: 118, w: 80 }, hand: { x: 170, y: 180, w: 40 },
    poses: { cheer: { head: { y: 20, tilt: -8 } } }, seasons: { halloween: { mode: 'beside' } } };
  const hat = Season.place('christmas', c, 'idle');
  assert.equal(hat.parts.length, 1);
  assert.equal(hat.parts[0].into, '.cork', 'the head anchor names its own group');
  assert.match(hat.parts[0].svg, /translate\(100 30\) rotate\(0\) scale\(0\.5\)/);
  assert.match(Season.place('christmas', c, 'cheer').parts[0].svg, /translate\(100 20\) rotate\(-8\)/, 'the pose moves it');
  const glasses = Season.place('summer', c, 'idle');
  assert.equal(glasses.parts[0].into, '.body', 'sunglasses on the eyes, in the costume\'s group');
  assert.match(glasses.parts[0].svg, /translate\(100 118\)/);
  assert.match(Season.place('halloween', c, 'idle').parts[0].svg, /translate\(170 180\)/, 'beside: a pumpkin in the hand, nothing on the head');
  assert.match(Season.place('summer', { head: c.head, hand: c.hand }, 'idle').parts[0].svg, /translate\(170 180\)/, 'no eyes anchor: an ice lolly in the hand');
  const rep = Season.place('birthday', { head: c.head, mode: 'replace', hide: '.hat' }, 'idle');
  assert.deepEqual(rep.hide, ['.hat'], 'replace hides the mascot\'s own hat');
  const twins = Season.place('christmas', [{ into: '.kid-a', head: { x: 100, y: 40, w: 60 } }, { into: '.kid-b', head: { x: 180, y: 40, w: 60 } }], 'idle');
  assert.deepEqual(twins.parts.map((p) => p.into), ['.kid-a', '.kid-b'], 'one hat per head');
  assert.equal(Season.place('nope', c, 'idle').parts.length, 0);
  assert.match(Season.place('christmas', c, 'idle').parts[0].svg, /stroke-width="7"/, 'the outline matches the mascot: 3.5 units at half scale');
});
test('season: the room a costume needs can be set in app.json, per season and per pose', () => {
  const c = { head: { x: 100, y: 30, w: 50 }, hand: { x: 170, y: 180, w: 40 }, room: { christmas: 0.2 },
    poses: { cheer: { room: { christmas: 0.3 } } }, seasons: { halloween: { room: 0.25 } } };
  assert.equal(Season.place('christmas', c, 'idle').room, 0.2, 'per season');
  assert.equal(Season.place('christmas', c, 'cheer').room, 0.3, 'per pose and season');
  assert.equal(Season.place('halloween', c, 'idle').room, 0.25, 'in seasons');
  assert.equal(Season.place('birthday', c, 'idle').room, null, 'a season left out is measured on the page');
  assert.equal(Season.place('birthday', { ...c, room: 0.1 }, 'idle').room, 0.1, 'a plain number for every season');
  assert.equal(Season.place('nope', c, 'idle').room, null);
});
// A localStorage stand-in for the backup tests.
function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), dump: () => Object.fromEntries(m) };
}
test('backup: pack takes every key under the prefix, JSON as values and plain strings as they are, and nothing else', () => {
  const st = fakeStorage({ 'app.found': '["sea"]', 'app.lang': 'es', 'app.mute': 'true', 'app.backupAt': '"2026-01-01"', 'other.x': '1', 'appx.y': '2' });
  const f = Backup.pack(st, { id: 'app', prefix: 'app', kit: '1.0.0', version: '0.2.0', date: '2026-12-05T10:00:00.000Z' });
  assert.deepEqual(f, { rvlabs: 'backup', app: 'app', kit: '1.0.0', version: '0.2.0', date: '2026-12-05T10:00:00.000Z', prefix: 'app', data: { found: ['sea'], mute: true }, raw: { lang: 'es' } });
  assert.deepEqual(Object.keys(Backup.pack(st, { id: 'app', prefix: 'app', keys: ['found'] }).data), ['found'], 'app.json backup.keys narrows it');
});
test('backup: check refuses another app, a broken shape and odd keys; accepts an older { app, data } file', () => {
  assert.equal(Backup.check({ app: 'other', data: {} }, { id: 'app' }).error, 'app');
  assert.equal(Backup.check(null, { id: 'app' }).error, 'shape');
  assert.equal(Backup.check({ app: 'app', data: [] }, { id: 'app' }).error, 'shape');
  assert.equal(Backup.check({ app: 'app', data: { 'a b': 1 } }, { id: 'app' }).error, 'shape');
  assert.equal(Backup.check({ app: 'app', data: {}, raw: { x: 1 } }, { id: 'app' }).error, 'shape');
  assert.deepEqual(Backup.check({ app: 'app', version: '0.8.0', at: 'x', data: { log: [], tubs: [] } }, { id: 'app' }), { ok: true, app: 'app', count: 2 });
});
test('backup: restore replaces exactly the app\'s keys, round trip is exact, other apps untouched', () => {
  const st = fakeStorage({ 'app.found': '["sea"]', 'app.lang': 'es', 'app.old': '1', 'app.backupAt': '"x"', 'other.keep': 'yes' });
  const file = JSON.parse(JSON.stringify(Backup.pack(st, { id: 'app', prefix: 'app' })));
  const p0 = Backup.plan(st, file, { prefix: 'app' });
  assert.deepEqual([p0.current, p0.incoming], [3, 3]);
  st.setItem('app.found', '["sun"]'); st.setItem('app.extra', '5'); st.removeItem('app.lang');
  const p = Backup.restore(st, file, { prefix: 'app' });
  assert.deepEqual(p.remove, ['app.extra']);
  assert.deepEqual(st.dump(), { 'app.found': '["sea"]', 'app.old': '1', 'app.backupAt': '"x"', 'other.keep': 'yes', 'app.lang': 'es' });
});
test('backup: a file with extra (data from outside localStorage) passes the check, and extra never reaches localStorage', () => {
  const file = { rvlabs: 'backup', app: 'app', data: { found: ['sea'] }, extra: { db: [{ id: 1 }] } };
  assert.deepEqual(Backup.check(file, { id: 'app' }), { ok: true, app: 'app', count: 1 });
  const st = fakeStorage({});
  Backup.restore(st, file, { prefix: 'app' });
  assert.deepEqual(st.dump(), { 'app.found': '["sea"]' });
});
test('core: Kit.base never throws, on about:blank or a data: page; Kit.url keeps a path as it is then', () => {
  const src = readFileSync(join(root, 'kit/core.js'), 'utf8');
  for (const href of ['about:blank', 'data:text/html,<p>icons</p>']) {
    const box = { URL, location: { href }, document: { currentScript: null, baseURI: href, documentElement: { lang: 'es' } } };
    box.self = box;
    vm.runInNewContext(src, box);
    assert.equal(box.Kit.base, '', href);
    assert.equal(box.Kit.url('app.json'), 'app.json');
  }
  const box = { URL, location: { href: 'https://x.github.io/app/games/quiz/' }, document: { currentScript: { src: 'https://x.github.io/app/kit/core.js' } } };
  box.self = box;
  vm.runInNewContext(src, box);
  assert.equal(box.Kit.base, 'https://x.github.io/app/', 'from core.js\'s own address, at any depth');
  assert.equal(box.Kit.url('data/lines.json'), 'https://x.github.io/app/data/lines.json');
});
test('news: entries are kit-news-item (not .card unless asked), with an optional subtitle', () => {
  const box = { Kit: { esc: (x) => String(x), t: (o) => (typeof o === 'string' ? o : o.en), locale: () => 'en-GB', store: () => ({ get: () => 1, set() {} }) } };
  box.self = box;
  vm.runInNewContext(readFileSync(join(root, 'kit/news.js'), 'utf8'), box);
  const items = [{ id: 1, version: '1.0.0', date: '2026-12-05', emoji: '✨', text: { en: 'Hi' } }];
  assert.match(box.Kit.news.create({ items }).list(), /<li class="kit-news-item">/);
  assert.match(box.Kit.news.create({ items, itemClass: 'card' }).list(), /<li class="kit-news-item card">/);
});
// Runs the audit on a copy of the skeleton's own files, changed by edit(tmp), and returns its JSON and exit code.
function audit(edit) { // the files only: these copies are not whole apps (the tap-size check, in Chrome, is tested in test-browser.mjs)
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-audit-'));
  try {
    for (const f of ['index.html', 'app.js', 'app.json', 'style.css', 'sw.js', 'CHANGELOG.md', 'README.md', 'CNAME']) cpSync(join(root, f), join(tmp, f));
    mkdirSync(join(tmp, 'scripts'));
    edit(tmp);
    let out, code = 0;
    try { out = execFileSync(process.execPath, [join(root, 'scripts/audit.mjs'), tmp, '--json', '--no-browser'], { encoding: 'utf8' }); } catch (e) { out = e.stdout; code = e.status; }
    const r = JSON.parse(out);
    return { ...r, code, byId: Object.fromEntries(r.checks.map((c) => [c.id, c])) };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
const appJsonIn = (tmp, change) => { const f = join(tmp, 'app.json'); writeFileSync(f, JSON.stringify(change(JSON.parse(readFileSync(f, 'utf8'))))); };
test('audit: a phone test is a browser test; a title without the mascot passes when app.json says so; the smallest screen is in the browser tests', () => {
  const r = audit((tmp) => {
    writeFileSync(join(tmp, 'scripts/test-phone.mjs'), "import { chromium } from 'playwright-core';\nfor (const [w, h] of [[360, 640], [390, 844]]) {}\nawait test('x', { width: 1280, height: 720 });\n");
    appJsonIn(tmp, (j) => ({ ...j, title: 'Skeleton' }));
    writeFileSync(join(tmp, 'index.html'), readFileSync(join(tmp, 'index.html'), 'utf8').replace(/<title>[^<]*<\/title>/, '<title>Skeleton</title>'));
  });
  assert.equal(r.byId['pure-tests'].status, 'FAIL', 'test-phone.mjs drives Chrome: it is no pure test');
  assert.equal(r.byId.title.status, 'PASS', r.byId.title.reason);
  assert.equal(r.byId['smallest-screen'].status, 'PASS', r.byId['smallest-screen'].reason);
  assert.equal(r.byId['short-screens'], undefined, 'no check asks for a max-height media query any more');
  const old = audit((tmp) => writeFileSync(join(tmp, 'scripts/test-browser.mjs'), "import { chromium } from 'playwright-core';\nconst S = [[320, 568], [390, 844], [568, 320]];\n"));
  assert.equal(old.byId['smallest-screen'].status, 'FAIL', 'the old sizes miss the floor');
  assert.match(old.byId['smallest-screen'].reason, /360×640 \(upright\) or 1280×720 \(a tablet or computer\)/);
});
test('audit (kit 1.8): an app is upright (kit/turn.js on every page, 1280×720 in its tests) or sideways on purpose (<html data-sideways>, 640×360)', () => {
  const sizes = (tmp, s) => writeFileSync(join(tmp, 'scripts/test-browser.mjs'), `import { chromium } from 'playwright-core';\nconst S = ${s};\n`);
  const page = (tmp, change) => { const f = join(tmp, 'index.html'); writeFileSync(f, change(readFileSync(f, 'utf8'))); };
  const ids = (r) => ['turn-phone', 'smallest-screen'].map((k) => r.byId[k].status).join();
  assert.equal(ids(audit((tmp) => sizes(tmp, '[[360, 640], [1280, 720]]'))), 'PASS,PASS', 'the skeleton is upright');
  const flat = audit((tmp) => { sizes(tmp, '[[360, 640], [640, 360]]'); page(tmp, (s) => s.replace('<html lang="es">', '<html lang="es" data-sideways>').replace(/.*kit\/turn\.js.*\n/, '')); });
  assert.equal(ids(flat), 'PASS,PASS', 'a sideways app loads nothing and tests both ways');
  const none = audit((tmp) => { sizes(tmp, '[[360, 640], [640, 360]]'); page(tmp, (s) => s.replace(/.*kit\/turn\.js.*\n/, '')); });
  assert.equal(ids(none), 'FAIL,FAIL', 'neither');
  const room = audit((tmp) => { mkdirSync(join(tmp, 'families')); writeFileSync(join(tmp, 'families/index.html'), '<!doctype html><script src="../kit/core.js"></script>'); });
  assert.match(room.byId['turn-phone'].reason, /not loaded by families\/index\.html/);
});
test('audit: app.json accept marks a known difference as ACCEPTED, counted apart; a stale entry is a warning', () => {
  const r = audit((tmp) => {
    writeFileSync(join(tmp, 'scripts/test-browser.mjs'), "import { chromium } from 'playwright-core';\n// intro, reducedMotion\nconst S = [[360, 640], [640, 360]];\n");
    writeFileSync(join(tmp, 'app.js'), readFileSync(join(tmp, 'app.js'), 'utf8').replace(/const STORE = '[^']+'/, "const STORE = 'skel'"));
    appJsonIn(tmp, (j) => ({ ...j, accept: { 'storage-prefix': 'data stays under skel.; renaming needs a migration', 'html-lang': 'passes anyway', 'no-such-check': 'typo' } }));
  });
  const sp = r.byId['storage-prefix'];
  assert.equal(sp.status, 'ACCEPTED');
  assert.equal(sp.accepted, 'data stays under skel.; renaming needs a migration');
  assert.match(sp.reason, /^data stays under skel\.; renaming needs a migration \(found: keys under/, 'the reason, then what the check found');
  assert.equal(r.accepted, 1);
  assert.ok(!r.checks.some((c) => c.status === 'FAIL' && c.id === 'storage-prefix'));
  assert.equal(r.byId['html-lang'].status, 'PASS');
  assert.deepEqual(r.warnings.map((w) => w.match(/"([^"]+)"/)[1]).sort(), ['html-lang', 'no-such-check'], 'a passing check and an unknown id are warnings');
  assert.equal(r.warnings.length, 2);
  const only = audit((tmp) => appJsonIn(tmp, (j) => ({ ...j, accept: { x: 'y' } })));
  assert.equal(only.byId['app-json'].status, 'PASS', 'app.json takes the accept field');
  const bad = audit((tmp) => appJsonIn(tmp, (j) => ({ ...j, accept: { 'storage-prefix': '' } })));
  assert.equal(bad.byId['app-json'].status, 'FAIL', 'an empty reason is not valid');
});
test('audit (1.3.1): a share card is found in any folder of the app, as Kit.share.card, with optional chaining or an alias; Kit.sound and Kit.speech count as sound', () => {
  const page = (tmp, dir, js) => {
    mkdirSync(join(tmp, dir), { recursive: true });
    writeFileSync(join(tmp, dir, 'index.html'), '<!doctype html><script src="../kit/core.js"></script><script src="../kit/share.js"></script><script src="room.js"></script>');
    writeFileSync(join(tmp, dir, 'room.js'), js);
  };
  for (const js of ['Kit.share.open({ title })', 'window.Kit?.share?.card({ title })', 'Kit?.share.open?.({})', 'const share = window.Kit?.share;\nbtn.onclick = () => share.open(spec);', 'const { open } = Kit.share; open(x);']) {
    const r = audit((tmp) => page(tmp, 'families', js));
    assert.equal(r.byId['share-card'].status, 'PASS', `${js}: ${r.byId['share-card'].reason}`);
  }
  const none = audit((tmp) => page(tmp, 'families', 'const share = Kit.share; // never opened'));
  assert.equal(none.byId['share-card'].status, 'FAIL', 'an alias that never opens a card is no share card');
  const tests = audit((tmp) => writeFileSync(join(tmp, 'scripts/test-browser.mjs'), 'await page.evaluate(() => Kit.share.open({}))'));
  assert.equal(tests.byId['share-card'].status, 'FAIL', 'a test that opens a card is not the app sharing one');
  const quiet = audit((tmp) => writeFileSync(join(tmp, 'app.js'), '// nothing sounds'));
  assert.equal(quiet.byId.mute.status, 'N/A');
  const kitOnly = audit((tmp) => writeFileSync(join(tmp, 'app.js'), "Kit.speech.say('hola'); Kit.sound.play('jingle');"));
  assert.equal(kitOnly.byId.mute.status, 'FAIL', 'Kit.speech and Kit.sound are sound: it needs a mute');
  const muted = audit((tmp) => writeFileSync(join(tmp, 'app.js'), "Kit.sound.start({ muted: () => muted }); Kit.sound.play('jingle');"));
  assert.equal(muted.byId.mute.status, 'PASS');
});
test('audit (kit 1.5): the language switch is the kit\'s and the first open follows the phone', () => {
  const ok = audit(() => {});
  assert.equal(ok.byId['lang-switch'].status, 'PASS', ok.byId['lang-switch'].reason);
  assert.equal(ok.byId['lang-detect'].status, 'PASS', ok.byId['lang-detect'].reason);
  const edit = (tmp, f, fn) => writeFileSync(join(tmp, f), fn(readFileSync(join(tmp, f), 'utf8')));
  const buttons = audit((tmp) => edit(tmp, 'index.html', (h) => h.replace('<div class="langs kit-langs"></div>', '<div class="langs"><button data-lang="es">ES</button></div>')));
  assert.equal(buttons.byId['lang-switch'].status, 'FAIL');
  assert.match(buttons.byId['lang-switch'].reason, /its own language buttons/);
  const written = audit((tmp) => edit(tmp, 'app.js', (j) => `${j}\nel.innerHTML = LANGS.map((l) => \`<button type="button" data-lang="\${l}">\${l}</button>\`).join('');`));
  assert.match(written.byId['lang-switch'].reason, /its own language buttons/, 'buttons written by a script count too');
  for (const css of ['.langs button { min-height: 36px; }', '.top .langs button::after { content: ""; inset: -6px; }', '.langs { overflow: hidden; border: 1px solid; }', '@media (max-width: 380px) { .langs [data-lang] { padding: 0 4px; } }']) {
    const styled = audit((tmp) => edit(tmp, 'style.css', (c) => `${c}\n${css}\n`));
    assert.equal(styled.byId['lang-switch'].status, 'FAIL', css);
    assert.match(styled.byId['lang-switch'].reason, /styles the language switch itself/, css);
  }
  for (const css of ['.langs { --kit-langs-gap: 6px; margin-left: auto; }', '.top .langs { order: 3; flex: none; }',
    '.langs > [data-lang="ca"] { --kit-lang-bg: url(flag-ca.svg) center / cover; --kit-lang-on-bg: #ffd23f; }', // 1.6.1: one button's own look
    '.langs > [data-lang] { --kl-bg: var(--flag); }']) { // before 1.6.1 (Mellis): still accepted
    const tokens = audit((tmp) => edit(tmp, 'style.css', (c) => `${c}\n${css}\n`));
    assert.equal(tokens.byId['lang-switch'].status, 'PASS', `${css}: tokens and placement are the app's`);
  }
  const fb = audit((tmp) => edit(tmp, 'app.js', (j) => j.replace('Kit.i18n({ langs: LANGS, store,', "Kit.i18n({ langs: LANGS, fallback: 'ca', store,")));
  assert.equal(fb.byId['lang-detect'].status, 'FAIL');
  assert.match(fb.byId['lang-detect'].reason, /fallback/);
});
test('audit: an app with no url fails the address check plainly, never audited against a github.io address', () => {
  const r = audit((tmp) => appJsonIn(tmp, (j) => { delete j.url; return j; }));
  assert.equal(r.byId.address.status, 'FAIL');
  assert.match(r.byId.address.reason, /no url in app\.json/);
  assert.equal(r.byId['og-tags'].status, 'PASS', r.byId['og-tags'].reason);
  assert.ok(!JSON.stringify(r).includes('github.io'), 'no github.io address is built');
});
test('audit (kit 1.5): the speech bubble is the kit\'s: no tail or outline of the app\'s own', () => {
  const ok = audit(() => {});
  assert.equal(ok.byId.bubble.status, 'PASS', ok.byId.bubble.reason);
  const edit = (tmp, f, fn) => writeFileSync(join(tmp, f), fn(readFileSync(join(tmp, f), 'utf8')));
  // A tail of its own, the ways the apps draw one today: a rotated square, a border triangle, on ::before or ::after, any bubble class.
  for (const css of ['.bubble::before { content: ""; position: absolute; left: -11px; top: calc(50% - 9px); transform: rotate(45deg); }',
    '.hero .bubble::before { content: ""; position: absolute; border: 8px solid transparent; border-right: 12px solid var(--edge); }',
    '.say::after { content: ""; position: absolute; bottom: -7px; left: var(--tail, 30%); }', '.m-bubble:after { border-top: 8px solid #fff; }',
    '.kit-bubble::before { width: 20px; }']) {
    const own = audit((tmp) => edit(tmp, 'style.css', (c) => `${c}\n${css}\n`));
    assert.equal(own.byId.bubble.status, 'FAIL', css);
    assert.match(own.byId.bubble.reason, /draws its own bubble tail/, css);
  }
  // The kit's bubble reshaped through a class it shares (.bubble sits on the same <p> as .kit-bubble in app.js).
  for (const css of ['.bubble { border: 3px solid var(--edge); }', '.hero .bubble { box-shadow: var(--pop); }', '@media (max-height: 700px) { .bubble { padding: 9px 11px; } }', '.kit-bubble { border-radius: 6px; }']) {
    const reshaped = audit((tmp) => edit(tmp, 'style.css', (c) => `${c}\n${css}\n`));
    assert.equal(reshaped.byId.bubble.status, 'FAIL', css);
    assert.match(reshaped.byId.bubble.reason, /reshapes the kit's bubble/, css);
  }
  // Tokens, placement and letters are the app's; the decoration that only shares the word is not a bubble.
  for (const css of ['.bubble { --kit-bubble-radius: 6px; --kit-tail-at: 40px; margin-top: 8px; font-size: 1.1rem; text-align: center; }', '.intro-bubble::before { content: ""; position: absolute; }', '.bubble.pop { animation: none; }']) {
    const fine = audit((tmp) => edit(tmp, 'style.css', (c) => `${c}\n${css}\n`));
    assert.equal(fine.byId.bubble.status, 'PASS', `${css}: ${fine.byId.bubble.reason}`);
  }
  assert.deepEqual(bubbleClasses({ js: '<p class="bubble kit-bubble pop" data-tail="left">', html: '<p class="say kit-bubble ${x}">' }).sort(), ['bubble', 'say']);
  assert.deepEqual(bubbleProblems({ css: '.card::before { content: ""; position: absolute; }' }), [], 'not a bubble');
});
test('audit: the exit code ignores accepted checks', () => {
  // The skeleton's own files fail only checks this copy cannot pass (kit, docs, CI): accept them all and the audit exits 0.
  const first = audit(() => {});
  const failing = first.checks.filter((c) => c.status === 'FAIL').map((c) => c.id);
  assert.ok(failing.length > 0);
  const r = audit((tmp) => appJsonIn(tmp, (j) => ({ ...j, accept: Object.fromEntries(failing.map((id) => [id, 'not in this copy'])) })));
  assert.deepEqual([r.fail, r.accepted, r.code], [0, failing.length, 0]);
});
test('news: a first visit counts everything as seen, a returning player gets the newest; the changelog Markdown', () => {
  const items = [{ id: 3 }, { id: 2 }, { id: 1 }];
  assert.equal(News.firstSeen(items, null, false), 3);
  assert.equal(News.firstSeen(items, null, true), 2);
  assert.equal(News.firstSeen(items, 1, true), 1, 'a saved value stays');
  assert.equal(News.md('## [1.0.0] - x\n- **Bold** and `code` [link](https://a.b)\n\ntext <b>'), '<h3>[1.0.0] - x</h3><ul><li><b>Bold</b> and <code>code</code> link</li></ul><p>text &lt;b&gt;</p>');
});
test('i18n (1.5): the saved choice, else the phone\'s languages in order (CA, ES or EN, any region), else English', () => {
  const ALL = ['es', 'ca', 'en'];
  assert.equal(I18n.pick(null, ['fr-FR', 'es-ES'], ALL), 'es', 'French first, Spanish second: Spanish');
  assert.equal(I18n.pick(null, ['fr-FR'], ALL), 'en', 'French only: English, never the app\'s own default');
  assert.equal(I18n.pick(null, ['fr-FR'], ['ca', 'es', 'en']), 'en', 'an app listing Catalan first still opens in English');
  assert.equal(I18n.pick(null, ['ca-ES'], ALL), 'ca');
  assert.equal(I18n.pick(null, ['es-MX'], ALL), 'es');
  assert.equal(I18n.pick(null, ['es-419', 'en'], ALL), 'es');
  assert.equal(I18n.pick(null, ['en-GB', 'ca'], ALL), 'en', 'English first, Catalan second: English');
  assert.equal(I18n.pick(null, ['EN_us'], ALL), 'en', 'any case, underscore');
  assert.equal(I18n.pick('ca', ['en-GB'], ALL), 'ca', 'the saved choice wins');
  assert.equal(I18n.pick('es', ['fr'], ['ca', 'es', 'en']), 'es');
  assert.equal(I18n.pick('de', ['fr'], ALL), 'en', 'a saved language the app does not have does not count');
  assert.equal(I18n.pick(null, [], ALL), 'en', 'no phone languages: English');
  assert.equal(I18n.pick(null, ['cat', 'esperanto'], ALL), 'en', 'only primary tags count: cat and esperanto are neither');
  // An app without one of the three: the phone's next language it has, else English, else its first language.
  assert.equal(I18n.pick(null, ['es-ES', 'ca'], ['ca', 'en']), 'ca');
  assert.equal(I18n.pick(null, ['es-ES'], ['ca', 'en']), 'en');
  assert.equal(I18n.pick(null, ['fr'], ['ca', 'es']), 'ca');
  assert.equal(I18n.pick('"es"', [], ['es']), 'es');
  assert.deepEqual(I18n.ORDER, ['ca', 'es', 'en']);
});
test('i18n (1.5): a missing string falls back to ES, the source language, whatever the phone said', () => {
  const mem = {};
  const L = I18n({ langs: ['ca', 'es', 'en'], store: { get: (k) => mem[k], set: (k, v) => { mem[k] = v; } }, strings: { a: { es: 'hola {x}', ca: 'hola {x}!' }, b: { ca: 'només' } } });
  L.set('en');
  assert.equal(L.t({ es: 'sí', ca: 'sí!' }), 'sí', 'no EN: ES, not CA');
  assert.equal(L.t('a', { x: 'Pip' }), 'hola Pip');
  assert.equal(L.t('b'), 'només', 'only CA: CA');
  assert.equal(L.t('nope'), 'nope');
  assert.equal(mem.lang, 'en');
});

// ---------- kit 1.3: the sound identity (kit/sound.js) ----------
test('sound: notes are named with their octave; A4 is 440 Hz', () => {
  assert.equal(Sound.note('A4'), 440);
  assert.equal(Sound.note('A5'), 880);
  assert.equal(Math.round(Sound.note('C4')), 262);
  assert.equal(Sound.note('C#4'), Sound.note('Db4'));
  assert.equal(Sound.note('H2'), null);
  assert.equal(Sound.note('C'), null, 'the octave is needed');
});
test('sound: a jingle is a few readable notes: beats, rests and chords on a tempo', () => {
  const p = Sound.parse({ notes: 'C5:0.5 E5 r:1/2 G5+C6:2', tempo: 120 });
  assert.deepEqual(p.problems, []);
  assert.deepEqual(p.events.map((e) => [e.at, e.d, e.f.length]), [[0, 0.25, 1], [0.25, 0.5, 1], [1, 1, 2]], 'a beat is half a second at 120; the rest takes time and makes no sound');
  assert.equal(p.length, 2);
  assert.deepEqual(Sound.parse({ notes: ['C5', 'E5:2'], tempo: 60 }).events.map((e) => e.d), [1, 2], 'a list works as well as a string');
  assert.equal(Sound.parse({ notes: 'C5' }).events[0].d, 0.3333, 'the default tempo is 180');
  assert.match(Sound.parse({ notes: 'C5 Q9' }).problems.join(), /Q9: not a note/);
  assert.match(Sound.parse({ notes: 'C5:0' }).problems.join(), /beats/);
  assert.match(Sound.parse({ notes: 'C5', tempo: 900 }).problems.join(), /tempo/);
});
test('sound: app.json "sound" is checked: jingle length, timbre, transpose, unknown fields', () => {
  assert.deepEqual(Sound.check(undefined), []);
  assert.deepEqual(Sound.check(JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).sound), [], 'Pip\'s own');
  assert.match(Sound.check({ jingle: { notes: 'C5:16 C5:16', tempo: 60 } }).join(), /lasts 32\.00 s/);
  assert.match(Sound.check({ jingle: { notes: 'C5:0.25', tempo: 200 } }).join(), /lasts 0\.07 s/);
  assert.match(Sound.check({ timbre: 'kazoo' }).join(), /not one of soft, glass/);
  assert.deepEqual(Sound.check({ timbre: { base: 'bell', release: 1.2 } }), []);
  assert.match(Sound.check({ timbre: { base: 'bell', wave: 'noise' } }).join(), /wave/);
  assert.match(Sound.check({ transpose: 1.5 }).join(), /transpose/);
  assert.match(Sound.check({ jingel: {} }).join(), /unknown field jingel/);
});
test('sound: every name in the palette plays something; win ends on the jingle; transpose moves the palette', () => {
  const pip = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).sound;
  for (const name of Sound.NAMES) assert.ok(Sound.plan(name, pip).events.length > 0, name);
  assert.equal(Sound.plan('tap', pip).events.length, 0, 'no sound for an ordinary tap');
  const win = Sound.plan('win', pip), jingle = Sound.plan('jingle', pip);
  assert.ok(win.length > jingle.length);
  assert.deepEqual(win.events.slice(-jingle.events.length).map((e) => e.f), jingle.events.map((e) => e.f), 'the fanfare ends on the mascot\'s jingle');
  const up = Sound.plan('success', { transpose: 12 }), base = Sound.plan('success', {});
  assert.equal(Math.round(up.events[0].f[0]), Math.round(base.events[0].f[0] * 2), 'twelve semitones up is an octave');
  assert.ok(Sound.plan('jingle', { jingle: { notes: 'nonsense' } }).events.length > 0, 'a broken jingle falls back to the default one');
});
test('sound: vibration patterns are short and follow the sound', () => {
  assert.deepEqual(Sound.pattern('pop'), [12]);
  for (const name of Sound.NAMES) {
    const p = Sound.pattern(name, { jingle: { notes: 'C5:0.5 E5:0.5 G5:0.5 C6:1.5', tempo: 180 } });
    assert.ok(p.length % 2 === 1 && p.every((x) => Number.isInteger(x) && x > 0), `${name}: pulse, gap, pulse… (${p})`);
    assert.ok(p.reduce((a, b) => a + b, 0) <= 2300, `${name}: about two seconds at most`);
  }
  assert.equal(Sound.pattern('jingle', { jingle: { notes: 'C5 E5 G5', tempo: 120 } }).filter((_, i) => i % 2 === 0).length, 3, 'a pulse per note');
});
test('sound: the jingle table in docs/KIT.md: Pip\'s and the seven apps\' (as they shipped), valid and distinct', () => {
  const doc = readFileSync(join(root, 'docs/KIT.md'), 'utf8');
  const block = doc.match(/<!-- jingles -->\s*```json\n([\s\S]*?)```/);
  assert.ok(block, 'docs/KIT.md has the jingles block');
  const all = JSON.parse(block[1]);
  assert.deepEqual(Object.keys(all).sort(), ['bitacora', 'economics-game', 'gym-coach', 'heladero-loco', 'laboratorio-mellis', 'padel-score', 'rvlabs-skeleton', 'school-menu']);
  assert.deepEqual(all['rvlabs-skeleton'], JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).sound, 'Pip\'s row is his app.json sound');
  for (const [app, s] of Object.entries(all)) {
    assert.deepEqual(Sound.check(s), [], app);
    const len = Sound.parse(s.jingle).length;
    assert.ok(len >= 1 && len <= 2, `${app}: ${len} s, 1 to 2 is the brief`);
  }
  assert.equal(new Set(Object.values(all).map((s) => s.jingle.notes)).size, 8, 'eight different motifs');
  assert.ok(!Object.values(all).some((s) => s.jingle.notes === Sound.DEFAULT_JINGLE.notes), 'none is the placeholder');
});

// ---------- kit 1.3: share cards (kit/share.js), the pure part ----------
const fakeMeasure = (s, size = 10) => Array.from(String(s)).length * size * 0.55;
test('share: wrap never cuts text: words move to the next line, a word longer than a line is split', () => {
  const m = (s) => fakeMeasure(s, 10);
  const lines = Share.wrap(m, 'the quick brown fox jumps over the lazy dog', 60);
  assert.ok(lines.length > 1);
  assert.ok(lines.every((l) => m(l) <= 60), lines.join('|'));
  assert.equal(lines.join(' '), 'the quick brown fox jumps over the lazy dog', 'nothing lost');
  const long = Share.wrap(m, 'Supercalifragilisticexpialidocious', 40);
  assert.equal(long.join(''), 'Supercalifragilisticexpialidocious');
  assert.ok(long.every((l) => m(l) <= 40));
  assert.deepEqual(Share.wrap(m, 'a\nb', 100), ['a', 'b'], 'a line break stays');
});
test('share: the layout fits everything in every size, long text shrinks the mascot first and then the type', () => {
  const measure = (s, size, w) => fakeMeasure(s, size) * (w >= 800 ? 1.08 : 1);
  const short = { title: 'My lab with Pip', value: '7/10', label: 'discoveries', lines: ['💧 Steam', '🌋 Lava'], mascot: true, name: 'RV Labs Skeleton', url: 'skeleton.rvlabs.app' };
  const long = { ...short, title: 'A very long headline that goes on and on about the wonderful afternoon in the lab with Pip and friends', value: '123456789012345678', lines: Array(4).fill('A rather long line of text that has to wrap at least once or twice on a card') };
  for (const [W, H] of Object.values(Share.SIZES)) {
    for (const spec of [short, long]) {
      const L = Share.layout(measure, spec, W, H);
      assert.ok(L.fits, `${W}×${H}`);
      for (const b of L.blocks) for (const l of b.lines) {
        assert.ok(measure(l.text, b.size, b.weight) <= L.inner + 0.5, `${W}×${H} ${b.kind}: «${l.text}» is wider than the card`);
        assert.ok(l.y + b.size / 2 <= L.band.y, `${W}×${H} ${b.kind}: «${l.text}» runs into the footer`);
      }
      assert.ok(L.mascot && L.mascot.y >= 0 && L.mascot.y + L.mascot.h <= L.band.y, 'the mascot is on the card');
      assert.equal(L.blocks.flatMap((b) => b.lines).map((l) => l.text).join(' ').replace(/\s+/g, ''), [spec.title, spec.value, spec.label, ...spec.lines].join('').replace(/\s+/g, ''), 'every word is there');
    }
    const a = Share.layout(measure, short, W, H), b = Share.layout(measure, long, W, H);
    assert.ok(b.mascot.h < a.mascot.h, `${W}×${H}: the mascot made room`);
  }
  const a = Share.layout(measure, short, 1080, 1350);
  assert.equal(a.k, 1, 'a short card keeps the full type size');
  assert.equal(a.blocks.find((x) => x.kind === 'value').lines.length, 1, 'the big value stays on one line');
  const noMascot = Share.layout(measure, { ...short, mascot: false }, 1080, 1350);
  assert.equal(noMascot.mascot, null);
  assert.equal(noMascot.band.name.text, 'RV Labs Skeleton');
});
test('share: card colours keep their contrast, light and dark', () => {
  const c = { light: '#eef3ff', dark: '#0b0b3d', theme: '#0000a8', og: '#0000a8', ogInk: '#fefe54' };
  for (const dark of [false, true]) {
    const p = Share.palette(c, dark);
    assert.ok(Share.contrast(p.ink, p.bg) >= 7, `ink on bg (${dark ? 'dark' : 'light'})`);
    assert.ok(Share.contrast(p.accent, p.bg) >= 3, `the big value on bg (${dark ? 'dark' : 'light'}: ${p.accent})`);
    assert.ok(Share.contrast(p.bandInk, p.band) >= 3, 'the footer');
  }
});

// ---------- kit 1.3.1: what the seven apps found ----------
test('share (1.3.1): a separator never starts or ends a line; it breaks with the words around it', () => {
  const m = (s) => fakeMeasure(s, 10);
  for (const text of ['¡Gana Guillermina Echeverría • Fernanda Villalobos!', 'Pádel · 2 h 47 min · 28 sept 2026 · Club de Pádel', 'Palma (PMI) → Marrakech (RAK) → Fez → Palma (PMI)', 'Ana - Bea contra Carla - Dani', 'Una línea — El Titán dice algo largo']) {
    for (const max of [120, 150, 200, 260]) { // each separator with its two words fits a line (narrower: they break as before)
      const lines = Share.wrap(m, text, max);
      assert.equal(lines.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''), 'nothing lost');
      for (const l of lines) assert.ok(!/^[·•→\-—]\s|\s[·•→\-—]$/.test(l) && !/^[·•→\-—]$/.test(l), `${max}: «${l}» starts or ends on a separator (${lines.join(' | ')})`);
    }
  }
  assert.ok(Share.wrap(m, 'Echeverría • Fernanda', 70).every((l) => m(l) <= 70 || !/\s/.test(l)));
  assert.deepEqual(Share.wrap(m, '6-4 7-5', 30), ['6-4', '7-5'], 'a hyphen inside a word is no separator');
});
test('share (1.3.1): the big value fits one line with a margin, measured at the size it is drawn', () => {
  // A measure that does not scale exactly with the size (as real type does not): a little wider at smaller sizes.
  const measure = (s, size, w) => Array.from(String(s)).length * size * 0.55 * (w >= 800 ? 1.08 : 1) * (1 + 6 / Math.max(10, size));
  for (const value of ['1.638.400 €', '1.638.400 €\u200a', '99.999.999 €', '12:34:56', '6-7, 7-6, 10-8']) {
    for (const [W, H] of Object.values(Share.SIZES)) {
      const L = Share.layout(measure, { title: 'Te lo llevas', value, label: 'x', mascot: true, name: 'n', url: 'u' }, W, H);
      const v = L.blocks.find((b) => b.kind === 'value');
      assert.equal(v.lines.length, 1, `${value} at ${W}×${H}: ${v.lines.map((l) => l.text).join(' | ')}`);
      assert.ok(measure(v.lines[0].text, v.size, 900) <= L.inner, `${value} at ${W}×${H}: drawn at ${v.size} it fits`);
      assert.equal(v.size, Math.floor(v.size * 10) / 10, 'drawn at the size it was measured at');
    }
  }
});
test('share (1.3.1): a mascot wider or taller than square keeps its shape and stays inside the text column', () => {
  const measure = (s, size) => fakeMeasure(s, size);
  const base = { title: 'Hola', value: '7', name: 'n', url: 'u' };
  for (const aspect of [0.5, 1, 1.9, 3]) {
    const L = Share.layout(measure, { ...base, mascot: aspect }, 1080, 1350);
    assert.ok(Math.abs(L.mascot.w / L.mascot.h - aspect) < 0.02, `aspect ${aspect}: ${L.mascot.w}×${L.mascot.h}`);
    assert.ok(L.mascot.w <= L.inner, 'never wider than the text');
    assert.ok(Math.abs(L.mascot.x + L.mascot.w / 2 - 540) <= 1, 'centred');
  }
  const square = Share.layout(measure, { ...base, mascot: true }, 1080, 1350);
  assert.ok(square.mascot.h >= 1350 * 0.3, `with little text the mascot is big (${square.mascot.h})`);
  const top = square.mascot.y - square.pad, bottom = square.band.y - (square.blocks.at(-1).lines.at(-1).y + square.blocks.at(-1).size / 2);
  assert.ok(Math.abs(top - bottom) < 1350 * 0.08, `balanced: ${Math.round(top)} above, ${Math.round(bottom)} below`);
});
test('share (1.3.1): the value and the headline read on the card, whatever the app\'s colours; explicit colours win', () => {
  const apps = {
    padel: { light: '#eaf2ff', dark: '#0d1a33', theme: '#0d1a33', og: '#1f5fbf' },
    pale: { light: '#ffe9f5', dark: '#1f1a3d', theme: '#ffe9f5', og: '#ff6fb5', ogInk: '#ffffff' },
    grey: { light: '#888888', dark: '#777777', theme: '#808080' },
    mint: { light: '#fff7e8', dark: '#1d1830', theme: '#8fe0c4' },
  };
  const grey = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) < 30; };
  for (const [name, c] of Object.entries(apps)) for (const dark of [false, true]) {
    const p = Share.palette(c, dark);
    assert.ok(Share.contrast(p.ink, p.bg) >= (name === 'grey' ? 4.5 : 7), `${name} ${dark ? 'dark' : 'light'}: the headline (${p.ink} on ${p.bg})`);
    assert.ok(Share.contrast(p.accent, p.bg) >= 3.2, `${name} ${dark ? 'dark' : 'light'}: the value (${p.accent} on ${p.bg})`);
  }
  const navy = Share.palette(apps.padel, true);
  assert.ok(!grey(navy.accent), `padel-score on a dark card: a blue, not a grey (${navy.accent})`);
  assert.ok(Share.contrast(navy.accent, navy.bg) >= 4.5);
  assert.equal(Share.palette(apps.padel, true, { accent: '#ffcf24' }).accent, '#ffcf24', 'an explicit colour is kept');
  const onBg = Share.palette(apps.padel, false, { bg: '#101010' });
  assert.ok(Share.contrast(onBg.ink, '#101010') >= 7, 'the headline is worked out against the app\'s own background');
  // the colours an app already got, when they read, are unchanged
  assert.deepEqual(Share.palette({ light: '#eef3ff', dark: '#0b0b3d', theme: '#0000a8', og: '#0000a8', ogInk: '#fefe54' }, true).accent, '#fefe54');
});
test('share (1.3.1): the circles keep clear of every line of text, the mascot and the footer', () => {
  const measure = (s, size, w) => fakeMeasure(s, size) * (w >= 800 ? 1.08 : 1);
  const spec = { title: 'Un titular bastante largo para la tarjeta', value: '1.638.400 €', label: 'me lo llevo', lines: ['Ana · Escalón 15/15', '¿Me superas? Una línea larga de verdad'], mascot: true, name: 'n', url: 'u' };
  for (const [W, H] of Object.values(Share.SIZES)) {
    const L = Share.layout(measure, spec, W, H);
    const circles = Share.decor(L, measure, W, H);
    for (const c of circles) {
      for (const b of L.blocks) for (const l of b.lines) {
        const w = measure(l.text, b.size, b.weight), x0 = l.x - w / 2, x1 = l.x + w / 2, y0 = l.y - b.size / 2, y1 = l.y + b.size / 2;
        const d = Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(y0 - c.y, 0, c.y - y1));
        assert.ok(d >= c.r, `${W}×${H}: a circle at ${Math.round(c.x)},${Math.round(c.y)} r ${Math.round(c.r)} touches «${l.text}»`);
      }
      assert.ok(c.y + c.r <= L.band.y, 'not over the footer');
    }
  }
});
test('sound (1.3.1): transpose leaves the jingle as written unless transposeJingle; overlap and transposeJingle are checked', () => {
  const s = { transpose: 2, jingle: { notes: 'C5:0.5 E5:0.5 G5', tempo: 180 } };
  assert.deepEqual(Sound.plan('jingle', s).events.map((e) => e.f[0]), Sound.plan('jingle', { jingle: s.jingle }).events.map((e) => e.f[0]), 'the jingle as written');
  const win = Sound.plan('win', s).events, tail = win.slice(-3).map((e) => Math.round(e.f[0]));
  assert.deepEqual(tail, [523, 659, 784], 'the end of win is the jingle as written');
  assert.ok(Math.abs(win[0].f[0] / Sound.note('C5') - Math.pow(2, 2 / 12)) < 1e-6, 'the fanfare that opens win moves');
  const up = Sound.plan('jingle', { ...s, transposeJingle: true }).events.map((e) => e.f[0]);
  assert.ok(Math.abs(up[0] / Sound.note('C5') - Math.pow(2, 2 / 12)) < 1e-6, 'transposeJingle: true moves it');
  assert.ok(Math.abs(Sound.plan('win', { ...s, transposeJingle: true }).events.at(-1).f[0] / Sound.note('G5') - Math.pow(2, 2 / 12)) < 1e-6, 'and the end of win');
  assert.deepEqual(Sound.check({ ...s, transposeJingle: true }), []);
  assert.match(Sound.check({ transposeJingle: 'yes' }).join(), /transposeJingle/);
});
test('app.json (1.3.1): "share": { "invite" } is checked', async () => {
  const { problems } = await import('../kit/tools/app-json.mjs');
  const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  for (const invite of ['play', 'made', 'none', false, { es: 'Hecho con {name}: {url}', en: 'Made with {name}: {url}' }]) assert.deepEqual(problems({ ...app, share: { invite } }), [], JSON.stringify(invite));
  for (const share of [{ invite: 'game' }, { invite: { de: 'x' } }, { other: 1 }, 'made']) assert.match(problems({ ...app, share }).join(), /share is not valid/, JSON.stringify(share));
});

// ---------- kit 1.3.2: what the polish pass found ----------
test('share (1.3.2): a no-break space keeps a number with its unit, drawn as a plain space', () => {
  const m = (s) => fakeMeasure(s, 10); // 5.5 px a character
  const text = 'Bebida 280\u00a0ml · Goma xantana 45\u00a0g'; // a no-break space between each number and its unit
  for (const max of [60, 90, 140, 200]) {
    const lines = Share.wrap(m, text, max);
    assert.equal(lines.join(' '), text.replace(/\u00a0/g, ' '), `${max}: nothing lost (${lines.join(' | ')})`);
    for (const q of ['280 ml', '45 g']) assert.ok(lines.some((l) => l.includes(q)), `${max}: «${q}» stays on one line (${lines.join(' | ')})`);
  }
  assert.deepEqual(Share.wrap(m, text, 140), ['Bebida 280 ml · Goma', 'xantana 45 g'], 'at 140 px: each quantity with its unit, the no-break space drawn as a plain space (as 1.3.1 drew it; apps read the lines)');
  assert.deepEqual(Share.wrap(m, 'Total 1\u202f638\u202f400\u00a0€', 70), ['Total', '1\u202f638\u202f400 €'], 'a narrow no-break space (U+202F) does not break either');
  // Text with ordinary spaces only wraps exactly as in 1.3.1 (which split on \s: the same there).
  const old = (t, max) => { const out = []; let line = ''; for (const w of t.split(/\s+/).filter(Boolean)) { const j = line ? `${line} ${w}` : w; if (m(j) <= max) line = j; else { if (line) out.push(line); line = w; } } if (line) out.push(line); return out; };
  for (const t of ['the quick brown fox jumps over the lazy dog', 'Una tarde\tde laboratorio con Pip']) for (const max of [70, 100, 150]) assert.deepEqual(Share.wrap(m, t, max), old(t, max), `${max}: «${t}»`);
  // Tabs and the other breaking spaces (a thin space here) still break, as before.
  assert.deepEqual(Share.wrap(m, 'abc\u2009def', 20), ['abc', 'def']);
});
test('season (1.3.2): an anchor for one pose in one season, written either way; the most specific wins; old costumes unchanged', () => {
  const base = { into: '.body', head: { x: 100, y: 30, w: 50 }, hand: { x: 170, y: 180, w: 40 },
    poses: { cheer: { head: { y: 20, tilt: -8 } } }, seasons: { christmas: { head: { w: 60 } } } };
  const hat = (c, s, p) => Season.place(s, c, p).parts[0].svg.match(/translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\) scale\(([-\d.]+)\)/).slice(1).map(Number);
  assert.deepEqual(hat(base, 'christmas', 'cheer'), [100, 20, -8, 0.6], 'pose and season merge as before');
  const a = { ...base, poses: { cheer: { head: { y: 20, tilt: -8 }, seasons: { christmas: { head: { x: 90, tilt: 4 } } } } } };
  assert.deepEqual(hat(a, 'christmas', 'cheer'), [90, 20, 4, 0.6], 'poses.cheer.seasons.christmas goes over the pose and the season');
  assert.deepEqual(hat(a, 'christmas', 'idle'), [100, 30, 0, 0.6], 'other poses keep the season\'s anchor');
  assert.deepEqual(hat(a, 'birthday', 'cheer'), [100, 20, -8, 0.5], 'other seasons keep the pose\'s anchor');
  const b = { ...base, seasons: { christmas: { head: { w: 60 }, poses: { cheer: { head: { x: 80 } } } } } };
  assert.deepEqual(hat(b, 'christmas', 'cheer'), [80, 20, -8, 0.6], 'seasons.christmas.poses.cheer, the other way round');
  const both = { ...a, seasons: b.seasons };
  assert.deepEqual(hat(both, 'christmas', 'cheer'), [80, 20, 4, 0.6], 'both: seasons.<season>.poses.<pose> goes last');
  const mode = { ...base, poses: { cheer: { seasons: { christmas: { mode: 'beside' } } } } };
  assert.match(Season.place('christmas', mode, 'cheer').parts[0].svg, /translate\(170 180\)/, 'a mode for one pose in one season (a present in the hand)');
  assert.match(Season.place('christmas', mode, 'idle').parts[0].svg, /translate\(100 30\)/);
  const room = { ...base, seasons: { christmas: { poses: { cheer: { room: 0.3 } } } } };
  assert.deepEqual([Season.place('christmas', room, 'cheer').room, Season.place('christmas', room, 'idle').room], [0.3, null], 'room too');
  // Every costume without the new keys gives exactly what 1.3.1 gave: the 1.3.1 rule, written out, against place().
  const merge = (x, y) => { const o = { ...x }; for (const [k, v] of Object.entries(y || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && typeof o[k] === 'object' ? { ...o[k], ...v } : v; return o; };
  const costumes = [base, { head: { x: 100, y: 64, w: 62, into: '.hat' }, eyes: { x: 100, y: 118, w: 80 }, hand: { x: 190, y: 138, w: 40 }, mode: 'top',
    poses: { cheer: { head: { y: 92, tilt: 4 } }, holiday: { head: { tilt: -9 }, eyes: null, hand: { x: 190, y: 138, w: 40, tilt: 10 } } },
    seasons: { santjordi: { mode: 'on', head: { into: '.mascot-hat', x: 100, y: 64, w: 62, tilt: 0 } }, summer: { mode: 'beside' } }, room: { christmas: 0.2 } },
    [{ into: '.a', head: { x: 60, y: 40, w: 50 }, seasons: { halloween: { head: { w: 62, tilt: -8 } } } }, { into: '.b', head: { x: 140, y: 40, w: 50 }, poses: { cheer: { off: true } } }]];
  for (const c of costumes) for (const s of Season.NAMES) for (const p of ['idle', 'cheer', 'holiday', 'think']) {
    const old = [].concat(c).map((x) => merge(merge(x, x.poses && x.poses[p]), x.seasons && x.seasons[s]));
    const now = Season.place(s, c, p);
    const want = Season.place(s, old.map(({ poses, seasons, ...rest }) => rest), p);
    assert.deepEqual(now, want, `${s} · ${p}`);
  }
});
// The footer's tap areas (kit/footer.js), the pure part: boxes in a few lines, like a footer at 360 px.
const box = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
const grow = (b, g) => ({ left: b.left - g.l, top: b.top - g.t, right: b.right + g.r, bottom: b.bottom + g.b });
const meets = (a, b) => a.left < b.right - 0.01 && b.left < a.right - 0.01 && a.top < b.bottom - 0.01 && b.top < a.bottom - 0.01;
function footerReach(boxes, region) { // the two passes footer.js makes: what each wants, then what each gets
  const others = (i) => boxes.filter((_, j) => j !== i);
  const wants = boxes.map((b, i) => (b.target ? Footer.desire(b, region, others(i)) : b.want ?? null));
  boxes.forEach((b, i) => { b.want = wants[i]; });
  return boxes.map((b, i) => (b.target ? Footer.reach(b, region, others(i)) : null));
}
test('footer (1.3.2): tap areas grow towards 44 px, never into another link, the version or past the free room', () => {
  const region = { left: 0, right: 328, top: 300, bottom: 430 };
  const lay = () => [
    { ...box(90, 310, 150, 38), target: true }, // the install button
    { ...box(20, 360, 120, 17), want: { t: 0, r: 0, b: 0, l: 0 } }, // the version: wants nothing (a long press on its text)
    { ...box(152, 360, 70, 17), target: true }, // What's new
    { ...box(234, 360, 26, 17), target: true }, // More
    { ...box(140, 380, 50, 17), target: true }, // RV Labs, on a second line
  ];
  const boxes = lay(), got = footerReach(boxes, region);
  boxes.forEach((b, i) => {
    if (!got[i]) return;
    const g = grow(b, got[i]);
    assert.ok(g.left >= region.left && g.right <= region.right && g.top >= region.top && g.bottom <= region.bottom, `${i}: stays in the free room`);
    boxes.forEach((o, j) => { if (j !== i) assert.ok(!meets(g, o), `${i} covers ${j}: ${JSON.stringify(got[i])}`); });
  });
  const h = (i) => boxes[i].height + got[i].t + got[i].b, w = (i) => boxes[i].width + got[i].l + got[i].r;
  assert.equal(h(0), 44, 'the install button: 44 tall, taking its room above rather than the gap the link below needs');
  assert.equal(got[0].b, 0);
  assert.ok(h(2) >= 30, `What's new grows into the gap under the install button (${h(2)})`);
  assert.ok(w(3) > 26, 'More grows sideways into the gaps beside it');
  assert.equal(h(4), 44, 'the last line grows down into the free room');
  // Nothing to grow: a box already 44 px or more, or no room at all.
  assert.deepEqual(Footer.reach(box(0, 0, 60, 50), { left: 0, right: 60, top: 0, bottom: 50 }), { t: 0, r: 0, b: 0, l: 0 });
  assert.deepEqual(Footer.reach(box(10, 10, 20, 20), { left: 10, right: 30, top: 10, bottom: 30 }), { t: 0, r: 0, b: 0, l: 0 });
  assert.deepEqual(Footer.reach(box(100, 100, 30, 20), { left: 0, right: 400, top: 0, bottom: 400 }), { t: 12, r: 7, b: 12, l: 7 }, 'with room: 44 × 44, centred');
  // Random footers: no tap area ever covers another box.
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 600; k++) { // lines far apart (buttons of all heights), then close together (a footer of text links)
    const bs = [], dense = k % 2;
    for (let row = 0; row < (dense ? 5 : 3); row++) {
      let x = rnd() * 20;
      while (x < 300) { const w = 20 + rnd() * 90; bs.push({ ...box(x, dense ? 300 + row * 21 + rnd() * 2 : 300 + row * 46 + rnd() * 10, w, dense ? 14 + rnd() * 4 : 14 + rnd() * 18), target: rnd() > 0.2 }); x += w + 4 + rnd() * 12; }
    }
    const reg = { left: 0, right: 330, top: 290 - rnd() * 20, bottom: 460 };
    const gs = footerReach(bs, reg);
    bs.forEach((b, i) => { if (gs[i]) bs.forEach((o, j) => { if (j !== i) assert.ok(!meets(grow(b, gs[i]), o), `random footer ${k}: ${i} covers ${j}`); }); });
  }
});
test('new-app (1.3.2): a new app starts with the Sound button the right way round and the steadier intro test', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-newapp-'));
  try {
    cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules|speech)([/\\]|$)/.test(src.slice(root.length)) });
    execFileSync(process.execPath, [join(tmp, 'scripts/new-app.mjs'), '--id', 'star-cards', '--name', 'Star Cards', '--mascot', 'Nova', '--short', 'Stars'], { cwd: tmp, stdio: 'ignore' });
    const app = readFileSync(join(tmp, 'app.js'), 'utf8'), tb = readFileSync(join(tmp, 'scripts/test-browser.mjs'), 'utf8');
    assert.match(app, /const ID = 'star-cards'/, 'it is the new app');
    assert.match(app, /setAttribute\('aria-pressed', m \? 'false' : 'true'\)/, 'renderMute: "Sound" is pressed while the sound is on');
    assert.match(tb, /link\[rel="stylesheet"\]'\)\]\.some\(\(l\) => !l\.sheet\)/, 'the first-frame probe skips frames before the stylesheets loaded');
    assert.match(tb, /'aria-pressed'\), 'false', 'muted: "Sound" is not pressed'/, 'and the test that says so');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('new-app (kit 1.5): a new app starts with the kit\'s language switch, first-open rule and speech bubble', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-newapp-'));
  try {
    cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules|speech)([/\\]|$)/.test(src.slice(root.length)) });
    execFileSync(process.execPath, [join(tmp, 'scripts/new-app.mjs'), '--id', 'star-cards', '--name', 'Star Cards', '--mascot', 'Nova', '--short', 'Stars'], { cwd: tmp, stdio: 'ignore' });
    const own = (ext) => readdirSync(tmp).filter((f) => f.endsWith(ext) && f !== 'sw.js').map((f) => readFileSync(join(tmp, f), 'utf8')).join('\n');
    const html = readFileSync(join(tmp, 'index.html'), 'utf8');
    assert.match(html, /<div class="langs kit-langs"><\/div>/, 'an empty container: the kit builds the buttons');
    assert.deepEqual(langProblems({ html, js: own('.js'), css: own('.css') }), []);
    assert.match(readFileSync(join(tmp, 'scripts/validate.mjs'), 'utf8'), /langProblems/, 'its npm test keeps checking it');
    assert.match(own('.js'), /class="bubble kit-bubble" data-tail="left"/, 'the kit\'s speech bubble, tail on the left');
    assert.deepEqual(bubbleProblems({ html, js: own('.js'), css: own('.css') }), [], 'no tail or outline of its own');
    assert.match(readFileSync(join(tmp, 'scripts/validate.mjs'), 'utf8'), /bubbleProblems/, 'its npm test keeps checking the bubble too');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('new-app (kit 1.5.1): a new app starts with its own address, https://<short>.rvlabs.app/, and a CNAME for it', () => {
  for (const [extra, sub] of [[[], 'stars'], [['--subdomain', 'starcards'], 'starcards']]) {
    const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-newapp-'));
    try {
      cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules|speech)([/\\]|$)/.test(src.slice(root.length)) });
      execFileSync(process.execPath, [join(tmp, 'scripts/new-app.mjs'), '--id', 'star-cards', '--name', 'Star Cards', '--mascot', 'Nova', '--short', 'Stars', ...extra], { cwd: tmp, stdio: 'ignore' });
      const app = JSON.parse(readFileSync(join(tmp, 'app.json'), 'utf8'));
      assert.deepEqual([app.subdomain, app.url], [sub, `https://${sub}.rvlabs.app/`]);
      assert.equal(readFileSync(join(tmp, 'CNAME'), 'utf8'), `${sub}.rvlabs.app\n`, 'CNAME is ready for the first push');
      assert.deepEqual(AppJson.problems(app), []);
      assert.ok(AppJson.compare(tmp, app).every((r) => r.ok), 'every place follows app.json');
      assert.match(readFileSync(join(tmp, 'index.html'), 'utf8'), new RegExp(`<meta property="og:url" content="https://${sub}\\.rvlabs\\.app/">`));
      const tb = readFileSync(join(tmp, 'scripts/test-browser.mjs'), 'utf8');
      assert.ok(!/skeleton\\?\.rvlabs/.test(tb + readFileSync(join(tmp, 'README.md'), 'utf8')), 'nothing keeps the skeleton\'s address');
      assert.ok(tb.includes(`${sub}\\.rvlabs\\.app`), 'the share tests expect the new address');
      assert.ok(!existsSync(join(tmp, 'scripts/subdomain.mjs')), 'the tool stays in the skeleton');
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
});

// ---------- kit 1.6.1: scripts/subdomain.mjs reads its options strictly; the og:url check reads app.json ----------
const subdomainTmp = (edit, at = 'grojasv.github.io/demo-app') => {
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-sub-'));
  cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules|speech)([/\\]|$)/.test(src.slice(root.length)) });
  const app = JSON.parse(readFileSync(join(tmp, 'app.json'), 'utf8'));
  delete app.subdomain;
  Object.assign(app, { id: 'demo-app', url: 'https://grojasv.github.io/demo-app/', repo: 'https://github.com/grojasv/demo-app' });
  writeFileSync(join(tmp, 'app.json'), `${JSON.stringify(app, null, 2)}\n`);
  writeFileSync(join(tmp, 'index.html'), readFileSync(join(tmp, 'index.html'), 'utf8').replaceAll('skeleton.rvlabs.app', at)); // where the app is now
  edit?.(tmp);
  execFileSync('git', ['init', '-q'], { cwd: tmp }); execFileSync('git', ['add', '-A'], { cwd: tmp });
  return tmp;
};
const sub = (...a) => { try { return { code: 0, out: execFileSync(process.execPath, [join(root, 'scripts/subdomain.mjs'), ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; } };
test('subdomain (1.6.1): --help prints the help and writes nothing; an unknown option stops with the usage line before anything is written', () => {
  const tmp = subdomainTmp();
  const status = () => execFileSync('git', ['status', '--porcelain'], { cwd: tmp, encoding: 'utf8' }), before = status();
  try {
    for (const h of ['--help', '-h']) {
      const r = sub(tmp, h);
      assert.equal(r.code, 0, h);
      assert.match(r.out, /Moves an RV Labs app to its own address/, h);
      assert.match(r.out, /--dry-run/, h);
    }
    assert.equal(sub('--help').code, 0, 'no folder needed for the help');
    for (const bad of [['--hepl'], ['--dryrun'], ['-n'], ['--name'], ['--wait', 'soon'], []]) {
      const r = sub(...(bad.length ? [tmp, ...bad] : bad));
      assert.equal(r.code, 1, `${bad.join(' ') || 'no folder'} stops`);
      assert.match(r.out, /usage: node scripts\/subdomain\.mjs <app folder>/, `${bad.join(' ')}: the usage line`);
    }
    assert.equal(status(), before, 'not one file written');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('subdomain (1.6.1): the og:url check of the app\'s validate.mjs is made to read app.json url; the release note says nothing about data', () => {
  const OG = /^\s*if \(ogUrl && ogUrl !== appJson\.url\) err\(.*\);$/m;
  assert.match(readFileSync(join(root, 'scripts/validate.mjs'), 'utf8'), OG, 'the skeleton\'s own check reads app.json (so does every new app\'s: it is this file)');
  // The three shapes the apps had: the old template, the old address written out, the new one written by hand (bitacora, heladero, padel).
  for (const [was, args] of [
    ['`https://grojasv.github.io/${ID}/`', ['--name', 'demo']],
    ['`https://grojasv.github.io/demo-app/`', ['--name', 'demo']],
    ["'https://demo.rvlabs.app/'", []],
  ]) {
    const tmp = subdomainTmp((t) => {
      const v = readFileSync(join(t, 'scripts/validate.mjs'), 'utf8').replace(OG, `if (ogUrl && ogUrl !== ${was}) err(\`index.html: og:url \${ogUrl} != ${was.slice(1, -1)}\`);`);
      writeFileSync(join(t, 'scripts/validate.mjs'), v);
      if (!args.length) { const a = JSON.parse(readFileSync(join(t, 'app.json'), 'utf8')); a.subdomain = 'demo'; a.url = 'https://demo.rvlabs.app/'; writeFileSync(join(t, 'app.json'), `${JSON.stringify(a, null, 2)}\n`); }
    }, args.length ? undefined : 'demo.rvlabs.app');
    try {
      const r = sub(tmp, '--local', ...args);
      assert.ok([0, 3].includes(r.code), `${was}: ${r.out}`);
      const v = readFileSync(join(tmp, 'scripts/validate.mjs'), 'utf8');
      assert.match(v, /const appJsonUrl = JSON\.parse\(readFileSync\(new URL\('\.\.\/app\.json', import\.meta\.url\), 'utf8'\)\)\.url;/, was);
      assert.match(v, /if \(ogUrl && ogUrl !== appJsonUrl\) err\(`index\.html: og:url \$\{ogUrl\} != app\.json url \$\{appJsonUrl\}`\);/, was);
      assert.ok(!v.includes(was.slice(1, -1)), `${was}: no address written out is left`);
      assert.match(r.out, /the og:url check reads app\.json url/, was);
      execFileSync(process.execPath, ['--check', join(tmp, 'scripts/validate.mjs')]);
      const out = (() => { try { return execFileSync(process.execPath, [join(tmp, 'scripts/validate.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return `${e.stdout}${e.stderr}`; } })();
      assert.ok(!/og:url/.test(out), `${was}: the rewritten check runs and passes (${out.split('\n').filter((l) => /og:url/.test(l)).join(' ')})`);
      if (args.length) {
        assert.match(r.out, /release\.mjs --patch --note "New address: https:\/\/demo\.rvlabs\.app\/ \(the old one redirects\)"/, 'the release note it suggests');
        assert.ok(!/stays there|saved at the old/.test(r.out), 'and nothing about data (the rule stays in CONVENTIONS § 2)');
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
});

// ---------- kit 1.3: releases and kit updates by themselves ----------
const tmpApps = [];
// A small app of either shape, on disk: single (app.js) or hub (shared/app.js), with the heading style it uses.
// ---------- kit 1.4.0: the family rules (icons, the name under the icon) ----------
test('app-json (1.4.0): the name under the icon is one short word, and it reaches the manifest and the iPhone tag', async () => {
  const { problems, headRegion, manifestFields, labelWidth, LABEL_MAX } = await import('../kit/tools/app-json.mjs');
  const base = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  for (const ok of ['Padel', 'Gym', 'Heladero', 'Mellis', 'Economía', 'Bitácora', 'Menú', 'Lluc', 'Skeleton']) assert.ok(labelWidth(ok) <= LABEL_MAX, `${ok} fits (${labelWidth(ok)})`);
  for (const long of ['Padel Score', 'School Menu', 'Gym Coach', 'Camí a Lluc', 'Laboratorio Mellis']) assert.ok(labelWidth(long) > LABEL_MAX, `${long} is cut (${labelWidth(long)})`);
  assert.deepEqual(problems({ ...base, short: 'Stars' }), []);
  assert.match(problems({ ...base, short: 'School Menu' }).join(), /too long for the line under the icon/);
  const noShort = { ...base, name: 'A Rather Long Name' }; delete noShort.short;
  assert.match(problems(noShort).join(), /too long for the line under the icon/, 'the default label (the name) is checked too');
  assert.match(headRegion({ ...base, short: 'Menú' }), /<meta name="apple-mobile-web-app-title" content="Menú">/);
  assert.equal(manifestFields({ ...base, short: 'Menú' }).short_name, 'Menú');
  assert.deepEqual(problems({ ...base, colors: { ...base.colors, ink: '#14124a' } }), []);
  assert.match(problems({ ...base, colors: { ...base.colors, ink: 'navy' } }).join(), /colors is not valid/);
});
test('app-json (1.5.1): the address is https://<subdomain>.rvlabs.app/, the subdomain a DNS label, and CNAME follows it', () => {
  const { problems, foldSubdomain, subdomainProblem, address, write, compare } = AppJson;
  const base = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  assert.deepEqual(['Gym', 'Padel', 'Menú', 'Mellis', 'Economía', 'Heladero', 'Bitácora', 'Lluc', 'Skeleton', 'Camí a Lluc', 'Ça va'].map(foldSubdomain),
    ['gym', 'padel', 'menu', 'mellis', 'economia', 'heladero', 'bitacora', 'lluc', 'skeleton', 'cami-a-lluc', 'ca-va']);
  for (const ok of ['gym', 'a', 'cami-a-lluc', 'x2']) assert.equal(subdomainProblem(ok), null, ok);
  for (const bad of ['www', 'Gym', 'menú', '-gym', 'gym-', 'a.b', '', 'a'.repeat(64)]) assert.ok(subdomainProblem(bad), bad);
  assert.equal(address('gym'), 'https://gym.rvlabs.app/');
  assert.deepEqual(problems(base), []);
  assert.match(problems({ ...base, url: `https://grojasv.github.io/${base.id}/` }).join(), /url is not valid/, 'a subdomain fixes the url');
  assert.match(problems({ ...base, subdomain: 'www' }).join(), /subdomain is not valid/);
  const old = { ...base, url: `https://grojasv.github.io/${base.id}/` }; delete old.subdomain;
  assert.deepEqual(problems(old), [], 'an app not moved yet is still valid (the audit\'s address check says it must move)');
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-cname-'));
  try {
    assert.deepEqual(compare(tmp, old), [], 'no subdomain, no CNAME: nothing to check');
    assert.deepEqual(compare(tmp, base).map((r) => [r.where, r.ok]), [['CNAME', false]]);
    assert.deepEqual(write(tmp, base), ['CNAME']);
    assert.equal(readFileSync(join(tmp, 'CNAME'), 'utf8'), 'skeleton.rvlabs.app\n');
    assert.ok(compare(tmp, base).every((r) => r.ok));
    assert.deepEqual(write(tmp, base), [], 'idempotent');
    assert.deepEqual(compare(tmp, old).map((r) => [r.where, r.ok]), [['CNAME', false]], 'a CNAME without a subdomain in app.json disagrees');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('app-json (1.4.0): --write moves a hand-written apple-mobile-web-app-title into the region', async () => {
  const { write, compare } = await import('../kit/tools/app-json.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-label-'));
  try {
    const j = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
    const html = readFileSync(join(root, 'index.html'), 'utf8').replace('<link rel="manifest"', '<meta name="apple-mobile-web-app-title" content="Old Name">\n  <link rel="manifest"');
    writeFileSync(join(tmp, 'index.html'), html);
    write(tmp, { ...j, short: 'Stars' });
    const out = readFileSync(join(tmp, 'index.html'), 'utf8');
    assert.equal((out.match(/apple-mobile-web-app-title/g) || []).length, 1, 'one tag only');
    assert.match(out, /<meta name="apple-mobile-web-app-title" content="Stars">/);
    assert.ok(compare(tmp, { ...j, short: 'Stars' }).filter((r) => r.where.startsWith('index.html')).every((r) => r.ok));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('icons (1.4.0): the app has the icons the kit makes, listed in the manifest, and the checker says what is wrong', async () => {
  const { checkIcons, ICONS, FRAME, DECO } = await import('../kit/tools/icons.mjs');
  assert.deepEqual(checkIcons(root), []);
  assert.ok(DECO.includes('.mascot-deco'));
  const svg = readFileSync(join(root, 'icons/icon.svg'), 'utf8'), app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  assert.ok(svg.includes(`<rect width="512" height="512" fill="${app.colors.icon}"/>`), 'one flat colour to every edge');
  assert.ok(!/<polygon points="256,256/.test(svg) && svg.includes(`flood-color="${app.colors.ink}"`), 'no rays; the outline in the mascot\'s ink');
  assert.ok(readFileSync(join(root, 'docs/mascot.svg'), 'utf8').startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAME.w} ${FRAME.h}"`));
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-icons-'));
  try {
    mkdirSync(join(tmp, 'icons')); mkdirSync(join(tmp, 'docs'));
    writeFileSync(join(tmp, 'manifest.webmanifest'), JSON.stringify({ icons: ICONS.slice(0, 2) }));
    writeFileSync(join(tmp, 'icons/icon.svg'), '<svg/>'); writeFileSync(join(tmp, 'docs/mascot.svg'), '<svg viewBox="0 0 200 220"/>');
    const bad = checkIcons(tmp).join('\n');
    for (const re of [/maskable-192\.png is missing/, /"icons" is not the list/, /icon\.svg was not made by/, /not in the shared 238 × 220 frame/]) assert.match(bad, re);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('kit.css (1.4.0): the rim is four hard shadows in a warm ink, and the skeleton wears it on dark only', () => {
  const css = readFileSync(join(root, 'kit/kit.css'), 'utf8'), own = readFileSync(join(root, 'style.css'), 'utf8');
  const rim = css.match(/--kit-rim: ([^;]+);/)[1];
  assert.equal((rim.match(/drop-shadow\(/g) || []).length, 4);
  assert.ok(!/drop-shadow\([^)]*\b0 0 [1-9]/.test(rim), 'no blur');
  assert.equal((own.match(/--halo: var\(--kit-rim\);/g) || []).length, 2, 'dark by the system and dark by choice');
  assert.match(own, /--halo: none;/);
});

function fixture({ hub = false, version = '0.3.4', sep = ' - ', id = 'star-cards', kit = null, edit } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'rvlabs-release-'));
  tmpApps.push(d);
  const core = hub ? 'shared/app.js' : 'app.js';
  if (hub) mkdirSync(join(d, 'shared'));
  writeFileSync(join(d, 'index.html'), '<!doctype html><title>x</title>');
  writeFileSync(join(d, 'app.json'), JSON.stringify({ id }));
  writeFileSync(join(d, core), `(() => {\n  const VERSION = '${version}'; // keep in sync\n  const ID = '${id}';\n})();\n`);
  writeFileSync(join(d, 'sw.js'), `const CACHE = '${id}-${version}';\nconst SHELL = ['./'];\n`);
  writeFileSync(join(d, 'CHANGELOG.md'), `# Changelog\n\nIntro.\n\n## [${version}]${sep}2026-12-01\n### Fixed\n- Something.\n\n## [0.0.1]${sep}2026-01-01\n- First.\n`);
  if (kit) {
    cpSync(join(root, 'kit'), join(d, 'kit'), { recursive: true });
    writeFileSync(join(d, 'kit/VERSION'), `${kit}\n`);
    const m = JSON.parse(readFileSync(join(d, 'kit/MANIFEST.json'), 'utf8'));
    writeFileSync(join(d, 'kit/MANIFEST.json'), JSON.stringify({ ...m, kit }));
  }
  edit?.(d, core);
  return { d, core, read: (f) => readFileSync(join(d, f), 'utf8') };
}
test('release: bump', () => {
  assert.deepEqual(['patch', 'minor', 'major'].map((k) => bump('1.44.1', k)), ['1.44.2', '1.45.0', '2.0.0']);
  assert.throws(() => bump('1.2', 'patch'));
});
test('release: a single app (app.js) and a hub (shared/app.js), each in its own heading style', () => {
  for (const [hub, sep] of [[false, ' - '], [true, ' — ']]) {
    const f = fixture({ hub, sep });
    assert.deepEqual(inspect(f.d).problems, []);
    const r = release(f.d, { kind: 'patch', notes: ['**Kit 1.3.0** (from 1.2.1).'], date: '2026-12-06' });
    assert.deepEqual([r.from, r.to], ['0.3.4', '0.3.5']);
    assert.deepEqual(r.files.sort(), [f.core, 'CHANGELOG.md', 'sw.js'].sort());
    assert.match(f.read(f.core), /const VERSION = '0\.3\.5'; \/\/ keep in sync/, 'the comment after it stays');
    assert.match(f.read('sw.js'), /const CACHE = 'star-cards-0\.3\.5';/);
    const log = f.read('CHANGELOG.md');
    assert.ok(log.startsWith(`# Changelog\n\nIntro.\n\n## [0.3.5]${sep}2026-12-06\n### Changed\n- **Kit 1.3.0** (from 1.2.1).\n- Service worker cache \`star-cards-0.3.5\`.\n\n## [0.3.4]${sep}2026-12-01`), log);
    assert.equal(inspect(f.d).version, '0.3.5', 'the app agrees with itself afterwards');
  }
});
test('release: it fails loudly, and changes nothing, when it would have to guess', () => {
  const cases = [
    ['VERSION somewhere unusual', (d, core) => { rmSync(join(d, core)); writeFileSync(join(d, 'version.js'), "const VERSION = '0.3.4';\n"); }, /unusual place/],
    ['no VERSION at all', (d, core) => writeFileSync(join(d, core), 'const V = 1;\n'), /where does this app keep its version/],
    ['two VERSION lines', (d, core) => writeFileSync(join(d, core), "const VERSION = '0.3.4';\nconst VERSION = '0.3.4';\n"), /2 VERSION lines/],
    ['a second VERSION elsewhere', (d) => { mkdirSync(join(d, 'games')); writeFileSync(join(d, 'games/quiz.js'), "const VERSION = '9.9.9';\n"); }, /another VERSION in games\/quiz\.js/],
    ['a cache that disagrees', (d) => writeFileSync(join(d, 'sw.js'), "const CACHE = 'star-cards-v7';\n"), /sw\.js CACHE is 'star-cards-v7'/],
    ['a changelog that disagrees', (d) => writeFileSync(join(d, 'CHANGELOG.md'), '## [0.3.3] - 2026-12-01\n'), /newest section is 0\.3\.3/],
    ['an Unreleased section', (d) => writeFileSync(join(d, 'CHANGELOG.md'), '## [Unreleased]\n- x\n\n## [0.3.4] - 2026-12-01\n'), /Unreleased/],
    ['no app.json', (d) => rmSync(join(d, 'app.json')), /no app\.json/],
  ];
  for (const [what, edit, re] of cases) {
    const f = fixture({ edit });
    const before = ['sw.js', 'CHANGELOG.md'].map((x) => f.read(x));
    assert.throws(() => release(f.d, { kind: 'patch', notes: ['x'] }), re, what);
    assert.deepEqual(['sw.js', 'CHANGELOG.md'].map((x) => f.read(x)), before, `${what}: nothing written`);
  }
  const f = fixture();
  assert.throws(() => release(f.d, { to: '0.3.4', notes: ['x'] }), /not newer/);
  assert.throws(() => release(f.d, { kind: 'patch', notes: [] }), /say what changed/);
  release(f.d, { kind: 'minor', notes: ['x'], dry: true });
  assert.match(f.read('sw.js'), /0\.3\.4/, 'a dry run writes nothing');
});
test('kit update: same major updates, a new major never, an older or equal kit nothing', () => {
  assert.equal(kitCompare('1.2.1', '1.3.0'), 'update');
  assert.equal(kitCompare('1.2.1', '1.2.2'), 'update');
  assert.equal(kitCompare('1.3.0', '1.3.0'), 'none');
  assert.equal(kitCompare('1.3.1', '1.3.0'), 'ahead');
  assert.equal(kitCompare('1.9.9', '2.0.0'), 'major');
  assert.equal(kitCompare(null, '1.3.0'), 'nokit');
  assert.equal(kitCompare('1.10.0', '1.9.0'), 'ahead', 'numbers, not text');
  const v = readFileSync(join(root, 'kit/VERSION'), 'utf8').trim();
  assert.deepEqual(kitPlan(root), { action: 'self', from: v, to: v }, 'the skeleton has nothing to update from');
});
test('kit update: an app with an older kit gets the new one and a patch release; a new major changes nothing', () => {
  const kitNow = readFileSync(join(root, 'kit/VERSION'), 'utf8').trim();
  const run = (d, ...a) => execFileSync(process.execPath, [join(root, 'scripts/kit-update.mjs'), d, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const kv = (s) => Object.fromEntries(s.trim().split('\n').map((l) => l.split(/=(.*)/s).slice(0, 2)));
  for (const hub of [false, true]) {
    const f = fixture({ hub, sep: hub ? ' — ' : ' - ', kit: '1.2.0' });
    assert.deepEqual(kv(run(f.d, '--plan')), { action: 'update', from: '1.2.0', to: kitNow });
    const out = kv(run(f.d));
    assert.equal(out.version, '0.3.5');
    assert.deepEqual(out.files.split(' ').sort(), [f.core, 'CHANGELOG.md', 'sw.js'].sort());
    assert.equal(f.read('kit/VERSION').trim(), kitNow, 'the kit is synced');
    execFileSync(process.execPath, [join(f.d, 'kit/tools/check.mjs')], { stdio: 'ignore' }); // and verifies
    assert.match(f.read('CHANGELOG.md'), new RegExp(`## \\[0\\.3\\.5\\]${hub ? ' — ' : ' - '}\\d{4}-\\d{2}-\\d{2}\\n### Changed\\n- \\*\\*Kit ${kitNow.replace(/\./g, '\\.')}\\*\\* \\(from 1\\.2\\.0\\)`));
    assert.deepEqual(kv(run(f.d, '--plan')).action, 'none', 'and the next run finds nothing to do');
  }
  const major = fixture({ kit: '0.9.0' });
  const before = major.read('sw.js');
  assert.equal(kv(run(major.d)).action, 'major');
  assert.equal(major.read('kit/VERSION').trim(), '0.9.0', 'a new major version is never applied by itself');
  assert.equal(major.read('sw.js'), before);
});
for (const d of tmpApps) rmSync(d, { recursive: true, force: true });

if (failed) { console.error(`\n✗ ${failed} of ${count} tests failed`); process.exit(1); }
console.log(`test: ✓ ${count} tests`);
