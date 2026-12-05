// The app in a real browser (Google Chrome through playwright-core): node scripts/test-browser.mjs
// Needs `npm install` once (dev tooling only: the app itself has no dependencies) and Google Chrome.
// Covers: the intro (plays, never flashes the hub, a tap skips it, no replay, ?intro, reduced motion), the language
// switch, the example feature, the footer, What's new, mute and install help, the update flow and offline, and
// that nothing is cut off at 320×568 and 390×844 in light and dark. Any page error fails the test.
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
async function test(name, { width = 390, height = 844, dark = false, motion = 'no-preference', sw = false, setup } = {}, fn) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', reducedMotion: motion, locale: 'es-ES', hasTouch: true, serviceWorkers: sw ? 'allow' : 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Muted, so the test makes no noise; the first-paint probe records what the first frame would show.
  await page.addInitScript(([id, s]) => {
    if (!sessionStorage.getItem('test.init')) { sessionStorage.setItem('test.init', '1'); localStorage.setItem(`${id}.mute`, 'true'); for (const [k, v] of Object.entries(s || {})) localStorage.setItem(`${id}.${k}`, JSON.stringify(v)); }
    requestAnimationFrame(() => {
      const top = document.querySelector('.top');
      window.__firstFrame = { intro: document.documentElement.classList.contains('intro'), hubShown: !!top && getComputedStyle(top).visibility !== 'hidden' };
    });
  }, [STORE, setup]);
  try {
    await fn(page, ctx);
    assert.deepEqual(errors, [], 'page errors');
    passed++;
  } catch (e) { failed++; console.error(`✗ ${name} (${width}×${height}${dark ? ' dark' : ''})\n  ${e.message.split('\n').slice(0, 8).join('\n  ')}`); }
  await ctx.close();
}

// ---------- helpers ----------
const playing = (page) => page.evaluate(() => document.documentElement.classList.contains('intro'));
const stored = (page, k) => page.evaluate(([id, key]) => JSON.parse(localStorage.getItem(`${id}.${key}`)), [STORE, k]);
async function hub(page, url = URL_) { // open the app and wait until the intro (if any) is over
  await page.goto(url);
  await page.locator('.hero').waitFor({ state: 'attached' });
  await page.waitForFunction(() => !document.documentElement.classList.contains('intro') && !document.getElementById('intro'), null, { timeout: 4000 });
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

// ---------- every screen at both phone sizes, light and dark ----------
for (const [width, height] of [[320, 568], [390, 844]]) for (const dark of [false, true]) {
  await test('screens fit: hub, lab with a result, What\'s new, changelog', { width, height, dark }, async (page) => {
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
  });
}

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
  assert.equal(await page.locator('.foot .dot').count(), 1, 'the footer marks the news');
  await page.locator('.news-card').click();
  await page.locator('.news li').first().waitFor();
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
for (const [width, height] of [[320, 568], [390, 844]]) for (const dark of [false, true]) {
  await test('backup sheet fits', { width, height, dark }, async (page) => {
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
  assert.match(await page.locator('.kit-bk-msg').innerText(), /not a RV Labs Skeleton copy/);
  await input.setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.locator('.kit-bk-confirm').waitFor();
  const facts = await page.locator('.kit-bk-facts').innerText();
  assert.match(facts, /Discovered: 2 of 10/, 'the app describes what the file holds');
  assert.match(facts, /In the copy: \d+ saved items/);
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
await test('secrets: with reduced motion nothing moves, the line is still said, the party is a still row', { motion: 'reduce' }, async (page) => {
  await hub(page);
  for (let i = 0; i < 5; i++) await page.locator('#heroMascot').click();
  await page.locator('#heroMascot.kit-glow').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#heroMascot.kit-spin, #heroMascot.kit-jump, .kit-confetti').count(), 0);
  await page.evaluate(() => Kit.secrets.party());
  await page.locator('.kit-party-calm').waitFor();
  assert.equal(await page.locator('.kit-party-calm img').first().evaluate((e) => getComputedStyle(e).animationName), 'none');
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
