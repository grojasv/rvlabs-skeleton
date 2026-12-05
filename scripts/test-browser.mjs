// The app in a real browser (Google Chrome through playwright-core): node scripts/test-browser.mjs
// Needs `npm install` once (dev tooling only: the app itself has no dependencies) and Google Chrome.
// Covers: the intro (plays, never flashes the hub, a tap skips it, no replay, ?intro, reduced motion), the language
// switch, the example feature, the footer, What's new, mute and install help, the update flow and offline, and the
// smallest supported screen (docs/CONVENTIONS.md § 10): nothing cut off at 360×640, 390×844, 412×915 and in landscape
// 640×360 and 844×390, light and dark; the main action on screen without scrolling at 360×640; text at 130 % on 360×640
// and 160 % on 390×844. Any page error fails the test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, ROOT } from './serve.mjs';

let chromium;
try { ({ chromium } = await import('playwright-core')); } catch { console.error('playwright-core is missing: run `npm install` first'); process.exit(1); }

const ID = readFileSync(join(ROOT, 'app.js'), 'utf8').match(/const ID = '([^']+)'/)[1];
const STORE = readFileSync(join(ROOT, 'app.js'), 'utf8').match(/const STORE = '([^']+)'/)[1]; // the storage prefix
const VERSION = readFileSync(join(ROOT, 'app.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
let bumped = false; // the update test flips this to serve a newer sw.js
const server = await serve({ rewrite: (file, body) => (bumped && file === '/sw.js' ? body.toString().replace(/const CACHE = '([^']+)'/, "const CACHE = '$1-next'") : body) });
const URL_ = server.url;
const browser = await chromium.launch({ channel: 'chrome' });

let passed = 0, failed = 0;
// text: the player's text size in per cent (130 = 130 %): the browser's default font size, as a text-size setting sets it.
// It reaches what the app sizes in rem/em (so the app writes its font sizes in rem/em, not px, on html and body).
async function test(name, { width = 390, height = 844, dark = false, motion = 'no-preference', sw = false, setup, text = 100 } = {}, fn) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', reducedMotion: motion, locale: 'es-ES', hasTouch: true, serviceWorkers: sw ? 'allow' : 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Muted, so the test makes no noise; the first-paint probe records what the first frame would show.
  await page.addInitScript(([id, s]) => {
    try {
      if (!sessionStorage.getItem('test.init')) { sessionStorage.setItem('test.init', '1'); localStorage.setItem(`${id}.mute`, 'true'); for (const [k, v] of Object.entries(s || {})) localStorage.setItem(`${id}.${k}`, JSON.stringify(v)); }
    } catch { /* about:blank and data: pages have no storage */ }
    requestAnimationFrame(() => {
      const top = document.querySelector('.top');
      window.__firstFrame = { intro: document.documentElement.classList.contains('kit-intro'), hubShown: !!top && getComputedStyle(top).visibility !== 'hidden' };
    });
  }, [STORE, setup]);
  if (text !== 100) await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: Math.round(16 * text / 100), fixed: Math.round(13 * text / 100) } });
  try {
    await fn(page, ctx);
    assert.deepEqual(errors, [], 'page errors');
    passed++;
  } catch (e) { failed++; console.error(`✗ ${name} (${width}×${height}${dark ? ' dark' : ''}${text !== 100 ? ` text ${text} %` : ''})\n  ${e.message.split('\n').slice(0, 8).join('\n  ')}`); }
  await ctx.close();
}

// ---------- helpers ----------
const playing = (page) => page.evaluate(() => document.documentElement.classList.contains('kit-intro'));
const stored = (page, k) => page.evaluate(([id, key]) => JSON.parse(localStorage.getItem(`${id}.${key}`)), [STORE, k]);
async function hub(page, url = URL_) { // open the app and wait until the intro (if any) is over
  await page.goto(url);
  await page.locator('.hero').waitFor({ state: 'attached' });
  await page.waitForFunction(() => !document.documentElement.classList.contains('kit-intro') && !document.getElementById('intro'), null, { timeout: 4000 });
}
// Nothing wider than the screen, nothing that leaves it sideways, and no text cut by its own box.
async function fits(page, selectors, where) {
  const bad = await page.evaluate((sels) => {
    const out = [], W = innerWidth;
    if (document.documentElement.scrollWidth > W + 1) out.push(`page is ${document.documentElement.scrollWidth}px wide, screen ${W}px`);
    for (const sel of sels) {
      const all = document.querySelectorAll(sel);
      if (!all.length) out.push(`${sel} is missing`);
      for (const e of all) {
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height) continue; // hidden at this size
        const text = `${sel} «${e.textContent.trim().slice(0, 24)}»`;
        if (r.left < -1 || r.right > W + 1) out.push(`${text} leaves the screen (${Math.round(r.left)} to ${Math.round(r.right)})`);
        const cs = getComputedStyle(e);
        if (e.scrollWidth > e.clientWidth + 1 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') out.push(`${text} is cut (${e.scrollWidth}px in ${e.clientWidth}px)`);
      }
    }
    return out;
  }, selectors);
  assert.deepEqual(bad, [], where);
}
// The bottom nav must not hide the last thing on the page: scrolled to the end, the footer sits above it.
async function clearOfNav(page, where) {
  const gap = await page.evaluate(() => {
    scrollTo(0, document.documentElement.scrollHeight);
    const nav = document.getElementById('nav');
    return nav.hidden ? 1 : nav.getBoundingClientRect().top - document.querySelector('.foot .ver').getBoundingClientRect().bottom;
  });
  assert.ok(gap >= 0, `${where}: the footer is under the bottom nav (${gap}px)`);
}
const SHELL = ['.top', '.brand', '.langs', '#muteBtn', '.foot .ver', '.nav a'];

// ---------- the smallest supported screen (docs/CONVENTIONS.md § 10) ----------
// The floor is 360×640 in portrait and 640×360 in landscape; 390×844 and 412×915 are the common phones. Below the floor nothing is tested.
const SIZES = [[360, 640], [390, 844], [412, 915], [640, 360], [844, 390]];
async function everyScreen(page) { // hub, lab with a result, What's new, changelog: nothing cut off, nothing sideways
  await hub(page);
  await fits(page, [...SHELL, '.hero', '.mascot', '.bubble', '.lab-card', '.lab-card .btn', '#installBtn'], 'hub');
  await clearOfNav(page, 'hub');
  await page.locator('.nav a[href="#/lab"]').click();
  await page.locator('.elements').waitFor();
  await page.locator('[data-act=pick][data-id=earth]').click();
  await page.locator('[data-act=pick][data-id=air]').click();
  await page.locator('#mixBtn').click();
  await page.locator('#result').waitFor();
  await fits(page, [...SHELL, '.bench', '.slot', '.element', '#mixBtn', '#result', '.found li', '.toast'], 'lab after a mix');
  await clearOfNav(page, 'lab');
  await page.goto(`${URL_}#/news`);
  await fits(page, [...SHELL, '.news li', '.news p'], 'What\'s new');
  await page.locator('a[href="#/changelog"]').click();
  await page.locator('#clog h3').first().waitFor();
  await fits(page, [...SHELL, '#clog', '#clog li'], 'changelog');
}
// The main action is on screen without scrolling: inside the viewport and above the bottom nav.
async function onScreen(page, sel, where) {
  const r = await page.evaluate((s) => {
    const nav = document.getElementById('nav'), b = document.querySelector(s).getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, limit: nav && !nav.hidden ? nav.getBoundingClientRect().top : innerHeight, scrolled: scrollY };
  }, sel);
  assert.ok(r.scrolled === 0 && r.top >= 0 && r.bottom <= r.limit + 1, `${where}: ${sel} is not on screen without scrolling (${Math.round(r.top)} to ${Math.round(r.bottom)}, visible to ${Math.round(r.limit)})`);
}
for (const [width, height] of SIZES) for (const dark of [false, true]) {
  await test('screens fit: hub, lab with a result, What\'s new, changelog', { width, height, dark }, everyScreen);
}
await test('text at 130 % on the floor: screens fit', { width: 360, height: 640, text: 130 }, everyScreen);
await test('text at 160 % on 390×844: screens fit', { width: 390, height: 844, text: 160 }, everyScreen);
await test('one screen at the floor: the hub\'s and the lab\'s main action show without scrolling', { width: 360, height: 640 }, async (page) => {
  await hub(page);
  await onScreen(page, '.lab-card .btn', 'hub');
  await page.goto(`${URL_}#/lab`);
  await page.locator('.elements').waitFor();
  for (const id of ['earth', 'air']) await page.locator(`[data-act=pick][data-id=${id}]`).click();
  await page.evaluate(() => scrollTo(0, 0));
  await onScreen(page, '#mixBtn', 'lab');
});

// ---------- the intro ----------
await test('intro: plays with no flash of the hub, a tap skips it, no replay, ?intro forces it, the hub works after', {}, async (page) => {
  await page.goto(URL_);
  await page.locator('#intro').waitFor();
  assert.ok(await playing(page), 'the intro plays when the app opens');
  const first = await page.evaluate(() => window.__firstFrame);
  assert.ok(first.intro && !first.hubShown, `the first frame hides the hub (${JSON.stringify(first)})`);
  assert.equal(await page.locator('.top').evaluate((e) => getComputedStyle(e).visibility), 'hidden', 'the hub is hidden under the intro');
  await page.mouse.click(8, 600); // a tap anywhere
  assert.ok(!(await playing(page)), 'a tap skips the intro');
  await page.locator('#intro').waitFor({ state: 'detached', timeout: 600 });
  await page.reload();
  await page.locator('.hero').waitFor();
  assert.ok(!(await playing(page)) && !(await page.locator('#intro').count()), 'a reload in the same session does not replay it');
  await page.goto(`${URL_}?intro`);
  await page.locator('#intro').waitFor();
  assert.ok(await playing(page), '?intro forces the intro');
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 3000 }); // it ends by itself, in about 2 s
  await page.locator('.lab-card').click(); // the hub works after the intro: nothing left on top of it
  await page.locator('.elements').waitFor();
});
await test('intro: never on a deep link', {}, async (page) => {
  await page.goto(`${URL_}#/lab`);
  await page.locator('.elements').waitFor();
  assert.ok(!(await playing(page)) && !(await page.locator('#intro').count()), 'no intro outside the hub');
});
await test('reduced motion: no intro even with ?intro, no bursts', { motion: 'reduce' }, async (page) => {
  await page.goto(`${URL_}?intro`);
  await page.locator('.hero').waitFor();
  assert.ok(!(await playing(page)) && !(await page.locator('#intro').count()), 'no intro with reduced motion');
  await page.goto(`${URL_}#/lab`);
  for (const id of ['water', 'water']) await page.locator(`[data-act=pick][data-id=${id}]`).click();
  await page.locator('#mixBtn').click();
  await page.locator('#result').waitFor();
  assert.equal(await page.locator('.fx-bubble, .fx-star').count(), 0, 'no burst with reduced motion');
});

// ---------- languages ----------
await test('languages: ES from the phone, EN and CA by tap, remembered', {}, async (page) => {
  await hub(page);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'es', 'Spanish from the phone\'s language');
  assert.equal((await page.locator('.nav a').first().innerText()).trim().split('\n').pop(), 'Inicio');
  await page.locator('.langs [data-lang=en]').click();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
  assert.match(await page.locator('.nav').innerText(), /Home[\s\S]*Lab/);
  assert.match(await page.locator('.lab-card').innerText(), /Discovered: 0 of 10/);
  assert.equal(await page.locator('.langs [data-lang=en]').getAttribute('aria-pressed'), 'true');
  await page.reload();
  await page.locator('.hero').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', 'the choice is remembered');
  await page.locator('.langs [data-lang=ca]').click();
  assert.match(await page.locator('.lab-card').innerText(), /Descoberts: 0 de 10/);
  assert.equal(await stored(page, 'lang'), 'ca');
});

// ---------- the example feature ----------
await test('lab: pick, mix, discover, saved, the mascot speaks, an effect plays, restart', {}, async (page) => {
  await hub(page);
  await page.locator('.langs [data-lang=en]').click();
  await page.locator('.nav a[href="#/lab"]').click();
  assert.ok(await page.locator('#mixBtn').isDisabled(), 'Mix waits for two elements');
  await page.locator('[data-act=pick][data-id=water]').click();
  await page.locator('[data-act=pick][data-id=fire]').click();
  assert.match(await page.locator('.slot').first().getAttribute('aria-label'), /Slot 1: Water/);
  await page.locator('#mixBtn').click();
  assert.match(await page.locator('#result').innerText(), /Steam/);
  assert.ok(await page.locator('.fx-bubble').count() > 0, 'bubbles burst from a new discovery');
  assert.match(await page.locator('#toast').innerText(), /Steam/, 'Pip says a line with the result');
  assert.deepEqual(await stored(page, 'found'), ['steam'], 'saved under the app\'s prefix');
  assert.match(await page.locator('.sec').innerText(), /1 of 10/);
  await page.locator('[data-act=pick][data-id=fire]').click(); // the other order is the same mix
  await page.locator('[data-act=pick][data-id=water]').click();
  await page.locator('#mixBtn').click();
  assert.deepEqual(await stored(page, 'found'), ['steam'], 'a mix found twice counts once');
  await page.locator('[data-act=pick][data-id=air]').click(); // a tap on a full slot empties it
  await page.locator('.slot').first().click();
  assert.equal(await page.locator('.slot.full').count(), 0);
  await page.reload();
  await page.locator('.found').waitFor();
  assert.equal(await page.locator('.found li.on').count(), 1, 'a reload keeps the discovery');
  await page.goto(URL_);
  assert.match(await page.locator('.lab-card').innerText(), /1 of 10/, 'the hub card shows the progress');
  await page.goto(`${URL_}#/lab`);
  await page.locator('[data-act=restart]').click();
  assert.equal(await stored(page, 'found'), null, 'start again clears it');
});

// ---------- the shell ----------
await test('shell: footer, What\'s new, mute, install help, mascot', {}, async (page) => {
  await hub(page);
  const lab = page.locator('.foot .ver a.lab');
  assert.equal(await lab.getAttribute('href'), 'https://rvlabs.app/');
  assert.equal((await lab.innerText()).trim(), 'RV Labs');
  assert.ok((await page.locator('.foot .ver').innerText()).includes(`v${VERSION}`), 'the footer shows the version');
  assert.equal(await page.locator('.news-card').count(), 0, 'a first visit has no news to show');
  await page.evaluate((id) => localStorage.setItem(`${id}.newsSeen`, '0'), STORE); // as if a release came out since the last visit
  await page.reload();
  await page.locator('.news-card').waitFor();
  assert.equal(await page.locator('.foot .kit-dot').count(), 1, 'the footer marks the news');
  assert.equal(await page.locator('.foot .dot').count(), 0, 'with the kit\'s own class only, so an app\'s .dot never styles it');
  const dot = await page.locator('.foot .kit-dot').evaluate((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return [Math.round(r.width), Math.round(r.height), cs.borderRadius, cs.backgroundColor]; });
  assert.deepEqual(dot, [8, 8, '50%', 'rgb(255, 59, 107)'], 'kit.css draws the dot by itself');
  await page.locator('.news-card').click();
  await page.locator('.news li').first().waitFor();
  assert.ok(await page.locator('.news li.kit-news-item').count() > 0 && !(await page.locator('.news li.card').count()), 'What\'s new entries carry the kit\'s own class, not the app\'s .card');
  await page.goto(URL_);
  assert.equal(await page.locator('.news-card').count(), 0, 'seen news leave the hub');
  assert.equal(await page.locator('#muteBtn').getAttribute('aria-pressed'), 'true');
  await page.locator('#muteBtn').click();
  assert.equal(await stored(page, 'mute'), false, 'one tap unmutes, saved');
  await page.locator('#muteBtn').click();
  assert.equal(await stored(page, 'mute'), true);
  assert.ok(await page.locator('#installHelp').isHidden());
  await page.locator('#installBtn').click(); // no install prompt in a test browser: the help shows instead
  assert.ok(await page.locator('#installHelp').isVisible(), 'the install help shows when the browser cannot prompt');
  const before = await page.locator('#bubble').innerText();
  await page.locator('#heroMascot').click();
  await page.waitForTimeout(50);
  assert.notEqual(await page.locator('#bubble').innerText(), before, 'a tap on Pip gets a new line');
});

// ---------- the kit: costumes, backup, secrets ----------
await test('costume: ?season= dresses Pip inside his own groups, follows a redraw, ?season=none leaves him bare', {}, async (page) => {
  await hub(page, `${URL_}?season=christmas`);
  await page.locator('#heroMascot svg[data-kit-costume="christmas"] .mascot-cork .kit-costume-christmas').waitFor({ state: 'attached' });
  await page.locator('#heroMascot').click(); // Pip is drawn again with another pose: the costume comes back by itself
  await page.waitForTimeout(50);
  assert.equal(await page.locator('#heroMascot .kit-costume').count(), 1, 'one hat, also after a redraw');
  await hub(page, `${URL_}?season=summer`);
  await page.locator('#heroMascot .mascot-body > .kit-costume-summer').waitFor({ state: 'attached' });
  await hub(page, `${URL_}?season=none`);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.kit-costume').count(), 0, 'no costume when forced off');
});
for (const [width, height, text] of [[360, 640, 100], [360, 640, 130], [640, 360, 100], [390, 844, 160]]) for (const dark of [false, true]) {
  await test('backup sheet fits', { width, height, dark, text }, async (page) => {
    await hub(page);
    await page.locator('.kit-more-btn').click();
    await page.locator('.kit-bk-export').waitFor();
    await fits(page, ['.kit-sheet', '.kit-sheet-head h2', '.kit-bk-hint', '.kit-bk-export', '.kit-bk-import'], 'More sheet');
  });
}
await test('backup: export a file, change things, import it back: exactly restored; another app\'s file is refused', { setup: { found: ['sea', 'sun'], lang: 'en' } }, async (page) => {
  await hub(page);
  await page.locator('.kit-more-btn').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.kit-bk-export').click()]);
  assert.match(dl.suggestedFilename(), new RegExp(`^${ID}-\\d{4}-\\d{2}-\\d{2}\\.json$`));
  const file = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  assert.equal(file.app, ID);
  assert.equal(file.version, VERSION);
  assert.deepEqual(file.data.found, ['sea', 'sun']);
  assert.ok(!('backupAt' in file.data), 'the kit\'s own note is not in the file');
  assert.match(await page.locator('.kit-bk-last').innerText(), /Last copy/, 'the sheet says when');
  await page.evaluate((id) => { localStorage.setItem(`${id}.found`, '["steam"]'); localStorage.setItem(`${id}.junk`, '1'); }, STORE);
  const input = page.locator('.kit-bk-import input');
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, app: 'padel-score' })) });
  await page.locator('.kit-bk-msg').waitFor();
  assert.match(await page.locator('.kit-bk-msg').innerText(), /another app \(padel-score\)/);
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await page.waitForFunction(() => /not a RV Labs Skeleton copy/.test(document.querySelector('.kit-bk-msg').textContent), null, { timeout: 2000 }); // the file is read asynchronously
  await input.setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.locator('.kit-bk-confirm').waitFor();
  const facts = await page.locator('.kit-bk-facts').innerText();
  assert.match(facts, /Discovered: 2 of 10/, 'the app describes what the file holds');
  assert.match(facts, /What is on this phone now is wiped and the copy takes its place/, 'the count line in plain words');
  await page.locator('.kit-bk-no').click(); // cancel changes nothing
  assert.equal(await stored(page, 'found').then((x) => x.join()), 'steam');
  await input.setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  const reloaded = page.waitForEvent('load');
  await page.locator('.kit-bk-yes').click();
  await reloaded;
  await page.locator('.hero').waitFor();
  assert.deepEqual(await stored(page, 'found'), ['sea', 'sun'], 'restored');
  assert.equal(await stored(page, 'junk'), null, 'what the copy did not have is gone');
  assert.match(await page.locator('.lab-card').innerText(), /2 of 10/);
});
await test('secrets: five quick taps make Pip do something silly and say a secret line; the Konami code starts the party', {}, async (page) => {
  await hub(page);
  await page.locator('.langs [data-lang=en]').click();
  for (let i = 0; i < 5; i++) await page.locator('#heroMascot').click();
  await page.waitForFunction(() => /secret|dizzy/i.test(document.getElementById('bubble').textContent), null, { timeout: 2000 });
  assert.ok(await page.evaluate(() => !!document.querySelector('#heroMascot.kit-spin, #heroMascot.kit-jump')), 'a silly move');
  for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) await page.keyboard.press(k);
  await page.locator('.kit-party img').first().waitFor({ state: 'attached' });
  assert.ok(await page.locator('.kit-party img').count() > 10, 'it rains Pips');
  assert.equal(await page.locator('.kit-party').evaluate((e) => getComputedStyle(e).pointerEvents), 'none', 'the party never takes a tap');
  await page.locator('.lab-card .btn').click(); // the app works under it
  await page.locator('.elements').waitFor();
});
await test('secrets: a long press on the version starts the party; never while busy', {}, async (page) => {
  await hub(page);
  await page.evaluate(() => App.busy(true));
  const v = await page.locator('.kit-ver-name').boundingBox();
  await page.mouse.move(v.x + 5, v.y + 5); await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up();
  assert.equal(await page.locator('.kit-party').count(), 0, 'no party while busy');
  await page.evaluate(() => App.busy(false));
  await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up();
  await page.locator('.kit-party').waitFor({ state: 'attached' });
});
for (const dark of [false, true]) await test('secrets: with reduced motion nothing moves, the mascot glows over its own filter, the party is a still row', { motion: 'reduce', dark }, async (page) => {
  await hub(page);
  for (let i = 0; i < 5; i++) await page.locator('#heroMascot').click();
  await page.locator('#heroMascot.kit-glow').waitFor({ state: 'attached' });
  const filter = await page.locator('#heroMascot').evaluate((e) => getComputedStyle(e).filter);
  assert.match(filter, /rgb\(255, 210, 63\)/, `the glow wins over the app's .mascot filter (${filter})`);
  if (dark) assert.match(filter, /rgb\(200, 214, 255\)/, 'and the app\'s own halo stays under it');
  assert.equal(await page.locator('#heroMascot.kit-spin, #heroMascot.kit-jump, .kit-confetti').count(), 0);
  await page.evaluate(() => Kit.secrets.party());
  await page.locator('.kit-party-calm').waitFor();
  assert.equal(await page.locator('.kit-party-calm img').first().evaluate((e) => getComputedStyle(e).animationName), 'none');
});

// ---------- kit 1.2: the fixes the apps asked for ----------
await test('intro: a held tap skips it and ends there: the button under the finger is not tapped', {}, async (page, ctx) => {
  await page.goto(URL_);
  await page.locator('#intro').waitFor();
  await page.locator('.lab-card .btn').waitFor({ state: 'attached' });
  const b = await page.locator('.lab-card .btn').boundingBox(); // laid out under the intro, hidden
  const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const cdp = await ctx.newCDPSession(page); // a real finger: touch down, hold, lift
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await page.waitForTimeout(450);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
  assert.ok(!(await playing(page)), 'the tap skipped the intro');
  assert.equal(await page.evaluate(() => location.hash), '', 'the lift did not open the Lab');
  await page.locator('.lab-card .btn').click(); // and the next tap works as usual
  await page.locator('.elements').waitFor();
});
await test('intro: a first open on a deep link does not use up the session: the hub still gets it', {}, async (page) => {
  await page.goto(`${URL_}#/lab`);
  await page.locator('.elements').waitFor();
  assert.equal(await page.evaluate((id) => sessionStorage.getItem(`${id}.intro`), ID), null, 'not marked as played');
  await page.goto(URL_);
  await page.locator('#intro').waitFor();
});
await test('intro: plays in place inside an element, and the rest of the page shows and works', {}, async (page) => {
  await page.route(`${URL_}inplace.html*`, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head>
    <script src="kit/intro.js" data-id="fixture" data-inplace></script><link rel="stylesheet" href="kit/kit.css"></head>
    <body><header id="top">Top</header><div id="box" style="width:200px;height:120px;margin:20px"></div><button id="under" onclick="window.tapped=1">Tap</button>
    <script src="kit/core.js"></script><script>window.r = Kit.intro.play({ html: '<p>Hi</p>', into: '#box', ms: 1200, layerClass: 'mine' });</script></body></html>` }));
  await page.goto(`${URL_}inplace.html?intro`);
  await page.locator('#box > #intro.kit-intro-layer.mine').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#top').evaluate((e) => getComputedStyle(e).visibility), 'visible', 'the page is not hidden');
  const [layer, box] = await Promise.all([page.locator('#intro').boundingBox(), page.locator('#box').boundingBox()]);
  assert.deepEqual([layer.x, layer.y, layer.width, layer.height], [box.x, box.y, box.width, box.height], 'the layer covers the box only');
  await page.locator('#under').click();
  assert.equal(await page.evaluate(() => window.tapped), 1, 'the page works while it plays');
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 2500 });
});
await test('core: Kit.base never throws, on about:blank or a data: page', {}, async (page) => {
  const core = readFileSync(join(ROOT, 'kit/core.js'), 'utf8');
  for (const where of ['about:blank', 'data:text/html,<p>icons</p>']) {
    await page.goto(where);
    await page.addScriptTag({ content: core });
    const r = await page.evaluate(async () => ({ base: Kit.base, url: Kit.url('app.json'), app: await Kit.app() }));
    assert.equal(typeof r.base, 'string', where);
    assert.equal(r.url, 'app.json', `${where}: a path stays a path`);
    assert.deepEqual(r.app, {}, `${where}: no app.json, no error`);
  }
});
await test('secrets: five taps count even when the app redraws the mascot inside its own click handler', {}, async (page) => {
  await hub(page);
  await page.locator('.langs [data-lang=en]').click();
  await page.evaluate(() => document.getElementById('heroMascot').addEventListener('click', (e) => { e.currentTarget.innerHTML = App.mascot('think'); }));
  for (let i = 0; i < 5; i++) await page.locator('#heroMascot').click();
  await page.waitForFunction(() => /secret|dizzy/i.test(document.getElementById('bubble').textContent), null, { timeout: 2000 });
});
await test('footer: redraws itself on a language change; before as a function, extra links, version only', {}, async (page) => {
  await hub(page);
  await page.locator('.langs [data-lang=en]').click();
  await page.waitForFunction(() => document.querySelector('.foot .kit-more-btn')?.textContent === 'More', null, { timeout: 1000 });
  const r = await page.evaluate(async () => {
    const el = document.body.appendChild(document.createElement('div'));
    let n = 0, clicked = 0;
    Kit.footer.mount(el, { install: false, before: () => `<p class="b">draw ${++n}</p>`,
      links: [{ label: { es: 'Ayuda', ca: 'Ajuda', en: 'Help' }, href: '#/help' }, { key: 'news', onClick: () => { clicked++; } }] });
    const first = el.querySelector('.b').textContent;
    el.querySelector('.kit-link-btn').click();
    document.querySelector('.langs [data-lang=ca]').click();
    await new Promise((ok) => setTimeout(ok, 50));
    const v = document.body.appendChild(document.createElement('div'));
    Kit.footer.mount(v, { versionOnly: true, name: 'Quiz', version: '1.0.0', before: '<p>Hi</p>' });
    return { first, after: el.querySelector('.b').textContent, help: el.querySelector('a.kit-link').textContent, href: el.querySelector('a.kit-link').getAttribute('href'),
      btn: el.querySelector('.kit-link-btn').textContent, clicked, line: el.querySelector('.kit-ver').textContent.replace(/\s+/g, ' '), only: v.textContent.replace(/\s+/g, ' ').trim(), lab: v.querySelectorAll('.kit-lab, .kit-more-btn').length };
  });
  assert.equal(r.first, 'draw 1');
  assert.equal(r.after, 'draw 2', 'before() is called again on the redraw a language change makes');
  assert.deepEqual([r.help, r.href, r.btn, r.clicked], ['Ajuda', '#/help', 'Novetats', 1], 'links in the current language; onClick runs');
  assert.match(r.line, /Ajuda · Novetats · RV Labs$/, 'the links sit before RV Labs');
  assert.equal(r.only, 'HiQuiz v1.0.0');
  assert.equal(r.lab, 0, 'version only: nothing else on the line');
  assert.equal(await page.locator('.foot .kit-more-btn').innerText(), 'Més', 'the app\'s own footer followed too, with no render() call');
});
await test('costume: the room a hat needs is reported and reserved, so the hat stays below the top bar', {}, async (page) => {
  await hub(page, `${URL_}?season=christmas`);
  await page.locator('#heroMascot svg[data-kit-costume]').waitFor({ state: 'attached' });
  const r = await page.evaluate(() => {
    const m = document.getElementById('heroMascot'), cs = getComputedStyle(m);
    return { share: Kit.season.room('#heroMascot svg'), v: cs.getPropertyValue('--kit-hat-room').trim(), px: cs.getPropertyValue('--kit-hat-room-px').trim(), pad: cs.paddingTop,
      hat: m.querySelector('.kit-costume').getBoundingClientRect().top, top: document.querySelector('.top').getBoundingClientRect().bottom };
  });
  assert.ok(r.share > 0.05 && r.share < 0.6, `a Santa hat needs room (${r.share})`);
  assert.equal(+r.v, r.share);
  assert.equal(r.pad, r.px, 'Pip\'s holder reserves it (style.css)');
  assert.ok(r.hat >= r.top - 4, `the hat (${r.hat}) stays below the top bar (${r.top})`);
  await hub(page, `${URL_}?season=summer`);
  await page.locator('#heroMascot svg[data-kit-costume]').waitFor({ state: 'attached' });
  assert.ok(await page.evaluate(() => Kit.season.room('#heroMascot svg')) < 0.03, 'sunglasses need no room');
});
await test('backup: collect() puts outside data in the file, restore() gets it back before the reload; a failing restore changes nothing', { setup: { found: ['sea'] } }, async (page) => {
  await hub(page);
  await page.evaluate(() => Kit.backup.start({ collect: async () => ({ db: [1, 2, 3] }), restore: async () => { throw new Error('no db'); }, icons: { export: '', import: '⬆️' } }));
  await page.locator('.kit-more-btn').click();
  assert.equal((await page.locator('.kit-bk-export').innerText()).trim(), 'Exportar mis datos', 'no icon when the app says so');
  assert.match(await page.locator('.kit-bk-import').innerText(), /^⬆️ Importar/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.kit-bk-export').click()]);
  const file = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  assert.deepEqual(file.extra, { db: [1, 2, 3] }, 'collect() went into the file');
  await page.evaluate((id) => localStorage.setItem(`${id}.found`, '["steam"]'), STORE);
  const input = page.locator('.kit-bk-import input');
  await input.setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.locator('.kit-bk-yes').click();
  await page.locator('.kit-bk-fail').waitFor();
  assert.match(await page.locator('.kit-bk-fail').innerText(), /No se ha podido recuperar/);
  assert.deepEqual(await stored(page, 'found'), ['steam'], 'a failing restore() leaves localStorage alone');
  await page.locator('.kit-bk-no').click();
  await page.evaluate(() => Kit.backup.start({ restore: async (extra, f) => { await new Promise((ok) => setTimeout(ok, 50)); localStorage.setItem('test.restored', JSON.stringify([extra, f.app])); } }));
  await input.setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  const reloaded = page.waitForEvent('load');
  await page.locator('.kit-bk-yes').click();
  await reloaded;
  await page.locator('.hero').waitFor();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('test.restored'))), [{ db: [1, 2, 3] }, ID], 'restore() was awaited with the extra data');
  assert.deepEqual(await stored(page, 'found'), ['sea'], 'then localStorage was restored');
});
await test('backup: accept() sees every chosen file first and may take it over (a shared journal); anything else goes on as usual', { setup: { found: ['sea'], lang: 'en' } }, async (page) => {
  await hub(page);
  await page.evaluate(() => {
    window.seen = [];
    Kit.backup.start({ accept: async (file, parsed, { box, close }) => {
      window.seen.push([file.name, parsed && Object.keys(parsed).sort().join(), !!box]);
      if (parsed && parsed.trip) { await new Promise((ok) => setTimeout(ok, 30)); close(); window.opened = parsed.trip; return true; }
      if (parsed && parsed.boom) throw new Error('broken');
    } });
  });
  await page.locator('.kit-more-btn').click();
  const input = page.locator('.kit-bk-import input');
  await input.setInputFiles({ name: 'trip.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'bitacora-journal', trip: { id: 7 } })) });
  await page.waitForFunction(() => window.opened, null, { timeout: 2000 });
  assert.deepEqual(await page.evaluate(() => window.opened), { id: 7 }, 'the app opened it as its own');
  assert.equal(await page.locator('dialog.kit-sheet').count(), 0, 'close() closed the More sheet');
  assert.equal(await page.locator('.kit-bk-confirm, .kit-bk-msg:not([hidden])').count(), 0, 'the kit neither asked nor complained');
  assert.deepEqual(await stored(page, 'found'), ['sea'], 'nothing imported');
  await page.locator('.kit-more-btn').click();
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await page.waitForFunction(() => /not a RV Labs Skeleton copy/.test(document.querySelector('.kit-bk-msg').textContent), null, { timeout: 2000 });
  await input.setInputFiles({ name: 'boom.json', mimeType: 'application/json', buffer: Buffer.from('{"boom":1}') });
  await page.waitForFunction(() => window.seen.length === 3, null, { timeout: 2000 });
  assert.match(await page.locator('.kit-bk-msg').innerText(), /not a RV Labs Skeleton copy/, 'a throwing accept() stops with the plain message');
  const copy = { rvlabs: 'backup', app: ID, version: VERSION, date: '2026-12-05T10:00:00.000Z', data: { found: ['sun'] } };
  await input.setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(copy)) });
  await page.locator('.kit-bk-confirm').waitFor();
  assert.deepEqual(await page.evaluate(() => window.seen), [['trip.json', 'app,trip', true], ['bad.json', null, true], ['boom.json', 'boom', true], ['copy.json', 'app,data,date,rvlabs,version', true]],
    'accept() got each file, its JSON (null when not JSON) and the box');
  await page.locator('.kit-bk-no').click();
  const r = await page.evaluate(async () => {
    const f = new File([JSON.stringify({ trip: { id: 8 } })], 't.json', { type: 'application/json' });
    const skip = Kit.backup.importFile(f, null, { accept: false }); // straight to the kit: not a copy, says so
    return [await skip, window.seen.length];
  });
  assert.deepEqual(r, [{ ok: false, error: 'shape' }, 4], '{ accept: false } skips the hook');
});
await test('voice picker: a long voice name wraps inside the sheet at 160 % text on the smallest phone', { width: 360, height: 640, text: 160 }, async (page) => {
  await hub(page);
  await page.evaluate(() => {
    const sh = Kit.sheet.open({ title: 'Voz' });
    sh.body.innerHTML = '<div class="kit-row"><select class="kit-sp-pick"><option>Automática: Microsoft Helena Online (Natural) - Spanish (Spain)</option></select><button type="button" class="btn small kit-btn kit-sp-try">🔈 Probar la voz</button></div>';
  });
  await fits(page, ['.kit-sheet', '.kit-sp-pick', '.kit-sp-try'], 'voice picker at 160 %');
});
await test('voice picker: in boxes sized to their content (a fieldset grid, an inline grid, a flex item) it never grows past the screen', { width: 360, height: 640, text: 160 }, async (page) => {
  await hub(page);
  await page.evaluate(() => {
    const row = '<div class="kit-row"><select class="kit-sp-pick"><option>Automática: Microsoft Helena Online (Natural) - Spanish (Spain), a very long name</option></select><button type="button" class="btn small kit-btn kit-sp-try">🔈 Probar la voz</button></div>';
    const box = document.createElement('section');
    box.id = 'shrink';
    box.innerHTML = `<fieldset style="border:0;margin:0;padding:0;display:grid;gap:8px"><legend>Voz</legend><div class="voice">${row}</div></fieldset>
      <div style="display:inline-grid"><div>${row}</div></div><div style="display:flex"><div>${row}</div></div>`;
    document.querySelector('main').prepend(box);
  });
  await fits(page, ['#shrink fieldset', '#shrink .kit-sp-pick', '#shrink .kit-sp-try'], 'voice picker in shrink-to-fit boxes at 160 %');
});

// ---------- updates and offline (a real service worker) ----------
await test('updates: no reload on first install, waits while busy, reloads once, works offline', { sw: true }, async (page, ctx) => {
  bumped = false;
  await hub(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 });
  await page.evaluate(() => { window.__same = 1; });
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__same), 1, 'the first install does not reload the page');
  const cache = await page.evaluate(() => caches.keys().then((k) => k.filter((n) => !n.endsWith('-speech')))); // recorded voice clips live in their own cache, kept across releases
  assert.deepEqual(cache, [`${ID}-${VERSION}`], 'the cache is named after the version');
  bumped = true; // a new release is out
  await page.evaluate(() => { App.busy(true); document.dispatchEvent(new Event('visibilitychange')); }); // the app comes back to the screen
  await page.waitForFunction((v) => navigator.serviceWorker.controller && caches.keys().then((k) => k.includes(v)), `${ID}-${VERSION}-next`, { timeout: 8000, polling: 200 });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__same), 1, 'no reload while the app is busy');
  const reloaded = page.waitForEvent('load', { timeout: 5000 });
  await page.evaluate(() => App.busy(false));
  await reloaded;
  await page.locator('.hero').waitFor();
  assert.equal(await page.evaluate(() => window.__same), undefined, 'reloaded once the app was free');
  assert.deepEqual(await page.evaluate(() => caches.keys().then((k) => k.filter((n) => !n.endsWith('-speech')))), [`${ID}-${VERSION}-next`], 'the old cache is gone');
  bumped = false;
  await ctx.setOffline(true);
  await page.reload();
  await page.locator('.hero').waitFor();
  await page.goto(`${URL_}#/lab`);
  await page.locator('.elements .element').first().waitFor();
  assert.equal(await page.locator('.element').count(), 4, 'offline, the app and its data load from the cache');
  await ctx.setOffline(false);
});

await browser.close();
await server.close();
console.log(`test-browser: ${passed} passed${failed ? `, ${failed} FAILED` : ''}`);
if (failed) process.exit(1);
