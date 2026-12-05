// Tests for the pure logic: node scripts/test.mjs. No dependencies, no browser.
// Pure files are UMD (like mix.js and mascot.js), so Node can require them as they are.
// Every rule change in a pure file gets a test here.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync, mkdirSync } from 'node:fs';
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
const mixes = JSON.parse(readFileSync(join(root, 'data/mixes.json'), 'utf8'));

let failed = 0, count = 0;
function test(name, fn) {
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
test('audit: a phone test is a browser test; a title without the mascot passes when app.json says so; max-height in any stylesheet counts', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-audit-'));
  try {
    for (const f of ['index.html', 'app.js', 'app.json', 'style.css', 'sw.js', 'CHANGELOG.md', 'README.md']) cpSync(join(root, f), join(tmp, f));
    mkdirSync(join(tmp, 'scripts'));
    writeFileSync(join(tmp, 'scripts/test-phone.mjs'), "import { chromium } from 'playwright-core';\n");
    const app = JSON.parse(readFileSync(join(tmp, 'app.json'), 'utf8'));
    app.title = 'Skeleton';
    writeFileSync(join(tmp, 'app.json'), JSON.stringify(app));
    writeFileSync(join(tmp, 'index.html'), readFileSync(join(tmp, 'index.html'), 'utf8').replace(/<title>[^<]*<\/title>/, '<title>Skeleton</title>'));
    writeFileSync(join(tmp, 'style.css'), readFileSync(join(tmp, 'style.css'), 'utf8').replace(/max-height: 700px/g, 'max-height: 600px'));
    mkdirSync(join(tmp, 'games/quiz'), { recursive: true });
    writeFileSync(join(tmp, 'games/quiz/quiz.css'), '@media (max-height: 700px) { .q { margin: 0; } }');
    let out;
    try { out = execFileSync(process.execPath, [join(root, 'scripts/audit.mjs'), tmp, '--json'], { encoding: 'utf8' }); } catch (e) { out = e.stdout; }
    const byId = Object.fromEntries(JSON.parse(out).checks.map((c) => [c.id, c]));
    assert.equal(byId['pure-tests'].status, 'FAIL', 'test-phone.mjs drives Chrome: it is no pure test');
    assert.equal(byId.title.status, 'PASS', byId.title.reason);
    assert.equal(byId['short-screens'].status, 'PASS', byId['short-screens'].reason);
    assert.match(byId['short-screens'].reason, /games\/quiz\/quiz\.css/);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('news: a first visit counts everything as seen, a returning player gets the newest; the changelog Markdown', () => {
  const items = [{ id: 3 }, { id: 2 }, { id: 1 }];
  assert.equal(News.firstSeen(items, null, false), 3);
  assert.equal(News.firstSeen(items, null, true), 2);
  assert.equal(News.firstSeen(items, 1, true), 1, 'a saved value stays');
  assert.equal(News.md('## [1.0.0] - x\n- **Bold** and `code` [link](https://a.b)\n\ntext <b>'), '<h3>[1.0.0] - x</h3><ul><li><b>Bold</b> and <code>code</code> link</li></ul><p>text &lt;b&gt;</p>');
});
test('i18n: the saved choice, else the phone, else the default', () => {
  assert.equal(I18n.pick('ca', ['en-GB'], ['es', 'ca', 'en'], 'es'), 'ca');
  assert.equal(I18n.pick(null, ['fr-FR', 'en-US'], ['es', 'ca', 'en'], 'es'), 'en', 'any of the phone\'s languages');
  assert.equal(I18n.pick('de', ['fr'], ['ca', 'es', 'en'], 'ca'), 'ca');
  assert.equal(I18n.pick('"es"', [], ['es'], 'es'), 'es');
});

if (failed) { console.error(`\n✗ ${failed} of ${count} tests failed`); process.exit(1); }
console.log(`test: ✓ ${count} tests`);
