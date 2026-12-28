// The app in a real browser (Google Chrome through playwright-core): node scripts/test-browser.mjs
// Needs `npm install` once (dev tooling only: the app itself has no dependencies) and Google Chrome.
// Covers: the intro (plays, never flashes the hub, a tap skips it, no replay, ?intro, reduced motion), the language rule and
// the kit's language switch (CA · ES · EN, 44 × 44 taps), the kit's speech bubble (tail on every side, attached, at Pip's mouth, steady
// from one line to three), the example feature, the footer, What's new, mute and install help, the update flow and offline, and the
// smallest supported screen (docs/CONVENTIONS.md § 10): nothing cut off at 360×640, 390×844, 412×915 and on a tablet or computer
// (1280×720), light and dark; the main action on screen without scrolling at 360×640; text at 130 % on 360×640
// and 160 % on 390×844; a phone on its side gets the turn-your-phone screen (640×360, 844×390). Any page error fails the test.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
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
// screen: the phone's own size when the window is smaller (the keyboard is open). sideways: the page is played sideways on purpose.
// ONLY=<regular expression> runs only the tests whose name matches (while working on one feature).
async function test(name, { width = 390, height = 844, dark = false, motion = 'no-preference', sw = false, setup, text = 100, screen, sideways = false } = {}, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  const ctx = await browser.newContext({ viewport: { width, height }, screen, colorScheme: dark ? 'dark' : 'light', reducedMotion: motion, locale: 'es-ES', hasTouch: true, serviceWorkers: sw ? 'allow' : 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Muted, so the test makes no noise; the first-paint probe records what the first frame would show.
  await page.addInitScript(([id, s]) => {
    try {
      if (!sessionStorage.getItem('test.init')) { sessionStorage.setItem('test.init', '1'); localStorage.setItem(`${id}.mute`, 'true'); for (const [k, v] of Object.entries(s || {})) localStorage.setItem(`${id}.${k}`, JSON.stringify(v)); }
    } catch { /* about:blank and data: pages have no storage */ }
    // The first frame that can show the hub's top bar. A frame can run before <html> or .top exist, while the blocking
    // kit/intro.js in <head> still loads, or before a stylesheet has loaded: nothing of the app can be painted then (a pending
    // stylesheet blocks rendering), so such a frame is skipped; on a busy runner it read .top unstyled and failed the test (1.3.2).
    const probe = () => {
      const top = document.documentElement && document.querySelector('.top');
      if (!top || [...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => !l.sheet)) { requestAnimationFrame(probe); return; }
      window.__firstFrame = { intro: document.documentElement.classList.contains('kit-intro'), hubShown: getComputedStyle(top).visibility !== 'hidden' };
    };
    requestAnimationFrame(probe);
  }, [STORE, setup]);
  if (sideways) await page.addInitScript(() => new MutationObserver((_, o) => { if (document.documentElement) { document.documentElement.dataset.sideways = ''; o.disconnect(); } }).observe(document, { childList: true }));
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
// Every animation that ends has ended (docs/CONVENTIONS.md § 9, kit 1.6.1): a bubble measured during its entrance sits a few px off,
// a hat mid-jump is higher than at rest, confetti widens a card. Endless ones (Pip's idle sway) and paused ones are left alone.
async function settle(page) {
  await page.evaluate(async () => {
    const running = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime !== Infinity);
    for (let i = 0; i < 20; i++) {
      const r = running();
      if (!r.length) return;
      await Promise.all(r.map((a) => a.finished.catch(() => {})));
      await new Promise((ok) => requestAnimationFrame(ok));
    }
  });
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
// Phones are upright: the floor is 360×640; 390×844 and 412×915 are the common ones. 1280×720 stands for every tablet and computer.
// Below the floor nothing is tested. A phone on its side has one screen, kit/turn.js's (below).
const SIZES = [[360, 640], [390, 844], [412, 915], [1280, 720]];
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

// ---------- turn your phone (kit/turn.js, 1.8) ----------
const turnUp = (page) => page.evaluate(() => !!Kit.turn.up && !!document.querySelector('.kit-turn[open]'));
const labUp = async (page) => { await page.goto(`${URL_}#/lab`); await page.locator('.elements').waitFor(); };
for (const [width, height, text, dark, url] of [[640, 360, 100, false, ''], [640, 360, 130, true, '?season=christmas'], [844, 390, 100, true, '']]) {
  await test('turn: a phone opened on its side sees Pip, the phone and the sentence, whole, in the three languages', { width, height, text, dark }, async (page) => {
    await page.goto(`${URL_}${url}`); // the intro is under it
    await page.locator('.kit-turn[open]').waitFor();
    if (url) await page.locator('.kit-turn .kit-costume-christmas').first().waitFor({ state: 'attached' });
    for (const lang of ['ca', 'es', 'en']) {
      const r = await page.evaluate((l) => {
        const p = document.querySelector('.kit-turn p'), box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, innerWidth - b.right, innerHeight - b.bottom].map(Math.round); };
        p.textContent = Kit.STR.turnPhone[l];
        document.getAnimations().forEach((a) => a.cancel());
        const hat = document.querySelector('.kit-turn .kit-costume');
        return { out: [p, document.querySelector('.kit-turn-art'), document.querySelector('.kit-turn-mascot svg'), hat].filter(Boolean).map(box).filter((b) => b.some((x) => x < 0)), cut: p.scrollWidth > p.clientWidth + 1, px: parseFloat(getComputedStyle(p).fontSize), seen: getComputedStyle(p).visibility };
      }, lang);
      assert.deepEqual([r.out, r.cut, r.seen], [[], false, 'visible'], `${lang}: all of it is on the screen`);
      assert.ok(r.px >= 24, `${lang}: big letters (${r.px}px)`);
    }
  });
}
await test('turn: never on a computer or a tablet, nor on an upright phone whose keyboard makes the window short', { width: 1280, height: 480, screen: { width: 1280, height: 720 } }, async (page) => {
  await hub(page);
  assert.equal(await turnUp(page), false, 'a short window on a big screen');
});
await test('turn: an upright phone with the keyboard open is upright', { width: 360, height: 300, screen: { width: 360, height: 640 } }, async (page) => {
  await hub(page);
  assert.ok(await page.evaluate(() => matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)').matches), 'the window alone looks like a phone on its side');
  assert.equal(await turnUp(page), false);
});
await test('turn: played sideways on purpose: the whole app or page, and one moment from its own code', { width: 640, height: 360, sideways: true }, async (page) => {
  await hub(page);
  assert.equal(await turnUp(page), false, '<html data-sideways>');
  await page.evaluate(() => document.documentElement.toggleAttribute('data-sideways', false));
  await page.locator('.kit-turn[open]').waitFor(); // the moment is over and the phone is still on its side
  await page.evaluate(() => document.documentElement.toggleAttribute('data-sideways', true));
  await page.locator('.kit-turn').waitFor({ state: 'detached' });
});
await test('turn: the app rests while it is up and goes on where it was: signals, frames, scroll, focus, a sheet, no reload', { width: 360, height: 640 }, async (page) => {
  await labUp(page);
  await page.locator('[data-act=pick][data-id=water]').click();
  await page.evaluate(() => {
    window.__same = 1; window.__log = []; window.__frames = 0;
    document.addEventListener('visibilitychange', () => __log.push(document.hidden === (document.visibilityState === 'hidden') ? `hidden ${document.hidden}` : 'the two disagree'));
    document.addEventListener('kit-turn', (e) => __log.push(`turn ${e.detail.up}`));
    document.addEventListener('click', () => __log.push('click'));
    (function loop() { window.__frames++; requestAnimationFrame(loop); })();
    document.body.insertAdjacentHTML('beforeend', '<div id="box" style="height:80px;overflow:auto"><div style="height:400px"></div></div>');
    document.getElementById('box').scrollTop = 120;
    scrollTo(0, 260);
    document.getElementById('mixBtn').disabled = false;
    document.getElementById('mixBtn').focus({ preventScroll: true });
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // the scroll events
  await page.setViewportSize({ width: 640, height: 360 });
  await page.locator('.kit-turn[open]').waitFor();
  const at = await page.evaluate(() => window.__frames);
  await page.mouse.click(100, 100);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.keyboard.press('Tab');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // put away and taken out: no news
  await page.waitForTimeout(150);
  assert.ok(await turnUp(page), 'the back button does not close it');
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('.kit-turn, body') && !document.activeElement.closest('main, .top, .nav')), 'the focus cannot reach the app');
  assert.ok(await page.evaluate(() => window.__frames) <= at + 1, 'no frames for the app');
  assert.equal(await page.evaluate(() => Kit.sound.play('jingle')), 0, 'and no sound');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.locator('.kit-turn').waitFor({ state: 'detached' });
  await page.waitForFunction((n) => window.__frames > n + 2, at);
  assert.deepEqual(await page.evaluate(() => [window.__same, scrollY, document.getElementById('box').scrollTop, document.activeElement.id, document.hidden, Object.hasOwn(document, 'hidden')]), [1, 260, 120, 'mixBtn', false, false]);
  assert.equal(await page.locator('.slot.full').count(), 1, 'what she had picked is there');
  assert.deepEqual(await page.evaluate(() => __log), ['hidden true', 'turn true', 'hidden false', 'turn false'], 'one signal each way, and no tap reached the app');
  await page.evaluate(() => Kit.sheet.open({ title: 'x', body: 'y' }));
  await page.setViewportSize({ width: 640, height: 360 });
  await page.locator('.kit-turn[open]').waitFor();
  assert.ok(await page.evaluate(() => !!document.elementFromPoint(320, 300).closest('.kit-turn')), 'it is over an open sheet');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.locator('.kit-turn').waitFor({ state: 'detached' });
  assert.ok(await page.locator('.kit-sheet').isVisible(), 'and the sheet is still open after');
});

// ---------- the intro ----------
await test('intro: plays with no flash of the hub, a tap skips it, no replay, ?intro forces it, the hub works after', {}, async (page) => {
  await page.goto(URL_);
  await page.locator('#intro').waitFor();
  assert.ok(await playing(page), 'the intro plays when the app opens');
  const first = await page.evaluate(() => window.__firstFrame) ?? await (await page.waitForFunction(() => window.__firstFrame)).jsonValue();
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
  // The button is labelled "Sound": pressed while the sound is on, not pressed while muted (1.3.2; it was the other way round).
  assert.equal(await page.locator('#muteBtn').getAttribute('aria-label'), 'Sonido');
  assert.equal(await page.locator('#muteBtn').getAttribute('aria-pressed'), 'false', 'muted: "Sound" is not pressed');
  await page.locator('#muteBtn').click();
  assert.equal(await stored(page, 'mute'), false, 'one tap unmutes, saved');
  assert.equal(await page.locator('#muteBtn').getAttribute('aria-pressed'), 'true', 'sound on: "Sound" is pressed');
  await page.locator('#muteBtn').click();
  assert.equal(await stored(page, 'mute'), true);
  assert.equal(await page.locator('#muteBtn').getAttribute('aria-pressed'), 'false');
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
for (const [width, height, text] of [[360, 640, 100], [360, 640, 130], [1280, 720, 100], [390, 844, 160]]) for (const dark of [false, true]) {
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
  if (dark) assert.match(filter, /rgba\(245, 231, 204, 0\.78\)/, 'and the app\'s own rim (the kit\'s --kit-rim, on dark) stays under it');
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
await test('footer (1.9.0): Share the app sends its name and front page, copies them where there is no share sheet, and can be left out', {}, async (page) => {
  await hub(page, `${URL_}?x=1`);
  await page.locator('.langs [data-lang=en]').click();
  const btn = page.locator('.foot .kit-share-app');
  await page.evaluate(() => { window.sent = []; navigator.share = async (o) => { window.sent.push(o); }; });
  await btn.click();
  await page.waitForFunction(() => window.sent.length === 1);
  assert.deepEqual((await page.evaluate(() => window.sent))[0], { title: 'RV Labs Skeleton', text: 'Have a look at this app: RV Labs Skeleton', url: new URL('./', URL_).href }, 'the front page, never the screen or the query');
  const r = await page.evaluate(async () => {
    const out = {}, toasts = []; const own = Kit.toast; Kit.toast = (x) => { toasts.push(x); };
    let copied = ''; Kit.copy = async (x) => { copied = x; return true; };
    navigator.share = async () => { throw new DOMException('closed', 'AbortError'); };
    out.closed = [await Kit.shareApp(), copied, toasts.length];
    navigator.share = async () => { throw new DOMException('no', 'NotAllowedError'); };
    out.refused = await Kit.shareApp();
    navigator.share = undefined;
    out.none = [await Kit.shareApp({ name: 'Quiz', text: { es: 'Juega a {name}', en: 'Play {name}' }, url: 'https://quiz.rvlabs.app/' }), copied, toasts.at(-1)];
    Kit.copy = async () => false;
    out.stuck = [await Kit.shareApp({ url: 'https://quiz.rvlabs.app/' }), toasts.at(-1)];
    Kit.toast = own;
    const v = document.body.appendChild(document.createElement('div'));
    const count = (o) => { Kit.footer.mount(v, o); return v.querySelectorAll('.kit-share-app').length; };
    out.count = [count({}), count({ install: false }), count({ share: false }), count({ versionOnly: true })];
    return out;
  });
  assert.deepEqual(r.closed, ['cancelled', '', 0], 'closed without sending: nothing happens');
  assert.equal(r.refused, 'copied');
  assert.deepEqual(r.none, ['copied', 'Play Quiz https://quiz.rvlabs.app/', 'Link copied: you can paste it now.']);
  assert.deepEqual(r.stuck, ['failed', 'https://quiz.rvlabs.app/'], 'the address, to read');
  assert.deepEqual(r.count, [1, 1, 0, 0]);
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

// ---------- kit 1.3: the sound identity (kit/sound.js) ----------
// Counts what Web Audio is asked to make and what the phone is asked to vibrate (Linux Chrome has no vibration: a stub records it).
const audioProbe = () => {
  window.__osc = 0; window.__vib = [];
  const A = window.AudioContext;
  if (A) { const make = A.prototype.createOscillator; A.prototype.createOscillator = function () { window.__osc++; return make.call(this); }; }
  Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value(p) { window.__vib.push(p); return true; } });
};
const probe = (page) => page.evaluate(() => ({ osc: window.__osc, vib: window.__vib.length, last: window.__vib[window.__vib.length - 1] || null }));
await test('sound: nothing before the first tap; a tap on Pip plays his jingle and vibrates with a pattern; ordinary taps stay silent', { setup: { mute: false } }, async (page) => {
  await page.addInitScript(audioProbe);
  await hub(page);
  assert.equal(await page.evaluate(() => Kit.sound.play('success')), 0, 'no sound before a gesture');
  assert.deepEqual(await probe(page), { osc: 0, vib: 0, last: null });
  await page.locator('#heroMascot').click();
  await page.waitForFunction(() => window.__osc > 0, null, { timeout: 2000 });
  const after = await probe(page);
  assert.ok(after.osc >= 6, `the jingle scheduled its notes (${after.osc} oscillators)`);
  assert.ok(Array.isArray(after.last) && after.last.length >= 3 && after.last.every((x) => x > 0), `vibrated with a pattern (${JSON.stringify(after.last)})`);
  assert.ok(await page.evaluate(() => Kit.sound.unlocked && Kit.sound.context.state === 'running'), 'the tap started the AudioContext');
  assert.ok(await page.evaluate(() => Kit.sound.left()) > 0, 'the voice knows how long to wait');
  await page.locator('.nav a[href="#/lab"]').click();
  const before = (await probe(page)).osc;
  await page.locator('[data-act=pick][data-id=water]').click();
  await page.locator('.langs [data-lang=en]').click();
  assert.equal((await probe(page)).osc, before, 'picking an element or a language makes no sound');
  await page.locator('[data-act=pick][data-id=fire]').click();
  await page.locator('#mixBtn').click();
  assert.ok((await probe(page)).osc > before, 'a discovery is a moment: success');
});
await test('sound: muted means silent and still; the app\'s own vibration setting may still vibrate; never over the voice', { setup: { mute: false } }, async (page) => {
  await page.addInitScript(audioProbe);
  await hub(page);
  await page.locator('.lab-card .btn').click(); // the first gesture
  await page.locator('#muteBtn').click(); // muted now
  const m = await probe(page);
  assert.equal(await page.evaluate(() => Kit.sound.play('win')), 0);
  assert.deepEqual(await probe(page), m, 'muted: no sound, no vibration');
  await page.evaluate(() => Kit.sound.start({ vibrate: () => true })); // the app asks for vibration on its own
  assert.equal(await page.evaluate(() => Kit.sound.play('error')), 0);
  const v = await probe(page);
  assert.equal(v.osc, m.osc, 'still no sound');
  assert.equal(v.vib, m.vib + 1, 'but the vibration the app asked for separately');
  await page.evaluate(() => Kit.sound.start({ vibrate: true }));
  await page.locator('#muteBtn').click(); // sound on
  await page.evaluate(() => Object.defineProperty(Kit.speech, 'talking', { configurable: true, get: () => true }));
  const t0 = (await probe(page)).osc;
  assert.equal(await page.evaluate(() => Kit.sound.play('jingle')), 0, 'a jingle never talks over a line');
  assert.equal((await probe(page)).osc, t0);
  assert.ok(await page.evaluate(() => Kit.sound.play('jingle', { overSpeech: true })) > 0, 'unless the app asks');
});
await test('sound: the sounds page plays every sound of the palette', { setup: { mute: false } }, async (page) => {
  await page.addInitScript(audioProbe);
  await hub(page);
  await page.locator('.nav a[href="#/lab"]').click();
  await page.locator('a[href="#/sounds"]').click();
  await page.locator('.sound-btn').first().waitFor();
  const names = await page.locator('.sound-btn').evaluateAll((els) => els.map((e) => e.dataset.name));
  assert.deepEqual(names.sort(), ['error', 'jingle', 'notice', 'pop', 'success', 'win']);
  for (const n of names) {
    const before = (await probe(page)).osc;
    await page.locator(`.sound-btn[data-name=${n}]`).click();
    assert.ok((await probe(page)).osc > before, `${n} plays`);
  }
  await fits(page, [...SHELL, '.sound-btn'], 'sounds page');
});
await test('sound: no Web Audio at all is a silent no-op, never an error', {}, async (page) => {
  await page.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  await hub(page);
  await page.locator('#muteBtn').click();
  await page.locator('#heroMascot').click();
  assert.equal(await page.evaluate(() => Kit.sound.play('win')), 0);
});

// ---------- kit 1.3: share cards (kit/share.js) ----------
// What a card looks like, read back from its PNG: size, colours, and whether the mascot's box holds a drawing.
const readCard = (page, opts) => page.evaluate(async (o) => {
  const c = await Kit.share.card(o);
  const head = new Uint8Array(await c.blob.slice(0, 8).arrayBuffer());
  const bmp = await createImageBitmap(c.blob);
  const cv = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
  const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data.slice(0, 3)).join();
  const colours = new Set();
  for (let y = 5; y < bmp.height; y += 37) for (let x = 5; x < bmp.width; x += 37) colours.add(px(x, y));
  let inked = 0, total = 0;
  const m = c.layout.mascot;
  if (m) { const bg = px(3, Math.round(m.y + m.h / 2)); for (let y = m.y; y < m.y + m.h; y += 9) for (let x = m.x; x < m.x + m.w; x += 9) { total++; if (px(x, y) !== bg) inked++; } }
  // every line, measured with the font it was drawn in, is inside the card's margins and above the footer
  const gm = c.canvas.getContext('2d'), out = [];
  for (const b of c.layout.blocks) for (const l of b.lines) {
    gm.font = `${b.weight} ${b.size.toFixed(1)}px ${getComputedStyle(document.body).fontFamily}`;
    const w = gm.measureText(l.text).width;
    if (w > c.layout.inner + 1 || l.y + b.size / 2 > c.layout.band.y) out.push(`${b.kind} «${l.text}» ${Math.round(w)} > ${c.layout.inner}`);
  }
  return { png: Array.from(head).join() === '137,80,78,71,13,10,26,10', type: c.blob.type, w: bmp.width, h: bmp.height, colours: colours.size,
    mascot: m ? inked / total : 0, cut: out, fits: c.layout.fits, k: c.layout.k, text: c.text, name: c.name, lines: c.layout.blocks.flatMap((b) => b.lines.map((l) => l.text)) };
}, opts);
await test('share: a card is a PNG of the asked size, not blank, with Pip drawn and the app\'s footer, in every size', {}, async (page) => {
  await hub(page);
  for (const [size, w, h] of [[undefined, 1080, 1350], ['square', 1080, 1080], ['story', 1080, 1920]]) {
    const r = await readCard(page, { title: 'Mi laboratorio', value: '7/10', label: 'descubrimientos', lines: ['💧 Vapor', '🌋 Lava'], size });
    assert.ok(r.png && r.type === 'image/png', 'a PNG');
    assert.deepEqual([r.w, r.h], [w, h], `${size || 'portrait'}: the asked size`);
    assert.ok(r.colours >= 6, `not blank (${r.colours} colours)`);
    assert.ok(r.mascot > 0.15, `Pip is drawn (${Math.round(r.mascot * 100)} % of his box)`);
    assert.deepEqual(r.cut, [], 'nothing cut');
  }
  const r = await readCard(page, { title: { es: 'Hola', ca: 'Hola', en: 'Hello' }, value: '1' });
  assert.match(r.text, /^Hola: 1\nJuega tú también en RV Labs Skeleton: https:\/\/skeleton\.rvlabs\.app\/$/, 'the text in the app\'s language, with the address');
  assert.equal(r.name, 'rvlabs-skeleton-share.png');
});
for (const dark of [false, true]) await test('share: long text still fits (it wraps and shrinks, never cut), light and dark, with today\'s costume', { dark }, async (page) => {
  await hub(page, `${URL_}?season=christmas`);
  const long = 'Un titular larguísimo que no cabe de ninguna manera en una sola línea de la tarjeta y que sigue y sigue';
  const r = await readCard(page, { title: long, value: '12345678901234567890', label: 'puntos de experiencia acumulados', lines: Array(4).fill('Una línea bastante larga que tendrá que partirse en dos o más trozos para caber'), size: 'square' });
  assert.ok(r.fits, 'it fits');
  assert.deepEqual(r.cut, []);
  assert.equal(r.lines.join(' ').replace(/\s+/g, ''), [long, '12345678901234567890', 'puntos de experiencia acumulados', ...Array(4).fill('Una línea bastante larga que tendrá que partirse en dos o más trozos para caber')].join('').replace(/\s+/g, ''), 'every word is on the card');
  assert.ok(r.mascot > 0.1, 'Pip is still there');
});
await test('share: with no navigator.share (GitHub\'s Linux Chrome) Save downloads the image and copies the text', {}, async (page) => {
  await page.addInitScript(() => {
    delete Navigator.prototype.share; delete Navigator.prototype.canShare;
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s) => { window.__copied.push(s); } } });
  });
  await hub(page);
  await page.locator('.langs [data-lang=en]').click();
  await page.goto(`${URL_}#/lab`);
  for (const id of ['water', 'fire']) await page.locator(`[data-act=pick][data-id=${id}]`).click();
  await page.locator('#mixBtn').click();
  await page.locator('.share-btn').click();
  await page.locator('.kit-sh-img').waitFor();
  assert.equal(await page.locator('.kit-sh-share').count(), 0, 'no Share button where the browser cannot share');
  assert.equal(await page.locator('.kit-sh-hint').innerText(), 'This is what you send:');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.kit-sh-save').click()]);
  assert.equal(dl.suggestedFilename(), 'rvlabs-skeleton-share.png');
  const buf = readFileSync(await dl.path());
  assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], [1080, 1350], 'the downloaded PNG');
  await page.locator('.kit-sh-msg:not([hidden])').waitFor();
  assert.match(await page.locator('.kit-sh-msg').innerText(), /Image saved and text copied/);
  const copied = await page.evaluate(() => window.__copied);
  assert.equal(copied.length, 1);
  assert.match(copied[0], /^My lab with Pip: 1\/10 discoveries\n♨️ Steam\nPlay it too on RV Labs Skeleton: https:\/\/skeleton\.rvlabs\.app\/$/);
  assert.equal(await page.evaluate(async () => { const c = await Kit.share.card({ title: 'x' }); return Kit.share.send(c); }), 'saved', 'send() takes the same fallback');
});
await test('share: where the phone can share files, Share sends the PNG through navigator.share', {}, async (page) => {
  await page.addInitScript(() => {
    window.__shared = [];
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: async (d) => { window.__shared.push({ files: (d.files || []).map((f) => [f.name, f.type, f.size]), text: d.text, url: d.url }); } });
  });
  await hub(page);
  await page.goto(`${URL_}#/lab`);
  for (const id of ['earth', 'air']) await page.locator(`[data-act=pick][data-id=${id}]`).click();
  await page.locator('#mixBtn').click();
  await page.locator('.share-btn').click();
  await page.locator('.kit-sh-share:not([disabled])').click();
  await page.waitForFunction(() => window.__shared.length === 1, null, { timeout: 3000 });
  const [s] = await page.evaluate(() => window.__shared);
  assert.equal(s.files.length, 1);
  assert.deepEqual(s.files[0].slice(0, 2), ['rvlabs-skeleton-share.png', 'image/png']);
  assert.ok(s.files[0][2] > 20000, 'a real image');
  assert.match(s.text, /skeleton\.rvlabs\.app/);
  await page.locator('dialog.kit-sheet').waitFor({ state: 'detached' });
  const text = await page.evaluate(async () => {
    window.__shared = [];
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: () => false });
    const c = await Kit.share.card({ title: 'x', value: '1' });
    return [await Kit.share.send(c), window.__shared[0]];
  });
  assert.equal(text[0], 'text', 'no file sharing: the text and the link');
  assert.deepEqual([text[1].files, text[1].url], [[], 'https://skeleton.rvlabs.app/']);
});
for (const [width, height, text] of [[360, 640, 100], [360, 640, 130], [390, 844, 160], [1280, 720, 100]]) for (const dark of [false, true]) {
  await test('share sheet fits', { width, height, dark, text }, async (page) => {
    await hub(page);
    await page.goto(`${URL_}#/lab`);
    for (const id of ['water', 'water']) await page.locator(`[data-act=pick][data-id=${id}]`).click();
    await page.locator('#mixBtn').click();
    await page.locator('.share-btn').click();
    await page.locator('.kit-sh-img').waitFor();
    await page.locator('.kit-sh-img').evaluate((img) => img.decode());
    await fits(page, ['.kit-sheet', '.kit-sh-hint', '.kit-sh-img', '.kit-sh-save'], 'share sheet');
  });
}

// ---------- kit 1.3.1: what the seven apps found ----------
await test('sound (1.3.1): a newer kit sound takes over from an older one (left() is the newer one\'s); overlap: mix keeps both', { setup: { mute: false } }, async (page) => {
  await page.addInitScript(audioProbe);
  await hub(page);
  await page.locator('.lab-card .btn').click(); // the first gesture
  const r = await page.evaluate(async () => {
    const jingle = Kit.sound.play('jingle'), o1 = window.__osc;
    const error = Kit.sound.play('error'), o2 = window.__osc;
    const left = Kit.sound.left();
    Kit.sound.stop();
    const j2 = Kit.sound.play('jingle'), e2 = Kit.sound.play('error', { overlap: 'mix' });
    const leftMix = Kit.sound.left();
    Kit.sound.stop();
    return { jingle, error, o1, o2, left, j2, e2, leftMix };
  });
  assert.ok(r.jingle > 800 && r.error > 0 && r.error < r.jingle, JSON.stringify(r));
  assert.ok(r.o2 > r.o1, 'the newer sound plays (its notes are scheduled)');
  assert.ok(Math.abs(r.left - r.error) < 120, `the older jingle stopped counting: left ${r.left} ms, the error lasts ${r.error} ms`);
  assert.ok(r.leftMix > r.e2 + 200, `overlap: 'mix': the jingle still counts (${r.leftMix} ms left)`);
});
await test('share (1.3.1): the invitation: "Play it too" by default, "Made with" for an app that is not a game (option or app.json)', {}, async (page) => {
  await hub(page);
  await page.locator('.langs [data-lang=en]').click();
  const text = (o) => page.evaluate(async (x) => (await Kit.share.card({ title: 'Trip', value: '6', ...x })).text, o);
  assert.match(await text({}), /\nPlay it too on RV Labs Skeleton: https:\/\/skeleton\.rvlabs\.app\/$/);
  assert.match(await text({ invite: 'made' }), /\nMade with RV Labs Skeleton: https:\/\/skeleton\.rvlabs\.app\/$/);
  assert.match(await text({ invite: { es: 'Hecho con {name}', ca: 'Fet amb {name}', en: 'Kept with {name}: {url}' } }), /\nKept with RV Labs Skeleton: https:/);
  assert.equal(await text({ invite: 'none' }), 'Trip: 6');
  await page.locator('.langs [data-lang=ca]').click();
  assert.match(await text({ invite: 'made' }), /\nFet amb RV Labs Skeleton: /);
});
await test('share (1.3.1): app.json "share": { "invite": "made" } sets the app\'s invitation', {}, async (page) => {
  await page.route(/\/app\.json$/, async (route) => { const r = await route.fetch(); const j = await r.json(); route.fulfill({ response: r, json: { ...j, share: { invite: 'made' } } }); });
  await hub(page);
  assert.match(await page.evaluate(async () => (await Kit.share.card({ title: 'x', value: '1' })).text), /\nHecho con RV Labs Skeleton: https:/);
});
await test('share (1.3.1): with real type a big value never drops a piece to a second line; Pip is cropped to his drawing', {}, async (page) => {
  await hub(page);
  const r = await page.evaluate(async () => {
    const out = [];
    for (const value of ['1.638.400 €', '1.638.400 €\u200a', '819.200 €', '99.999.999 €', '6-7, 7-6, 10-8', '12:34:56']) {
      for (const size of ['portrait', 'square', 'story']) {
        const c = await Kit.share.card({ title: '¿Te lo llevas?', value, label: '¡Me lo he llevado todo!', lines: ['Ana · Escalón 15/15'], size });
        const v = c.layout.blocks.find((b) => b.kind === 'value');
        if (v.lines.length !== 1) out.push(`${value} ${size}: ${v.lines.map((l) => l.text).join(' | ')}`);
      }
    }
    const c = await Kit.share.card({ title: 'Hola', value: '7' });
    return { out, m: c.layout.mascot, H: c.height };
  });
  assert.deepEqual(r.out, []);
  assert.ok(r.m.h >= r.H * 0.3, `with little text Pip is big: ${r.m.w}×${r.m.h}`);
});
for (const [width, height] of [[640, 360], [360, 640]]) for (const dark of [false, true]) { // 640×360: in an app that is played sideways
  await test('share sheet (1.3.1): with tall app buttons and text at 130 % both buttons are on the screen', { width, height, dark, text: 130, sideways: width > height }, async (page) => {
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: async () => {} }); Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: () => true }); });
    await hub(page);
    await page.addStyleTag({ content: '.btn { min-height: 64px; padding: 16px 28px; font-size: 1.25rem; }' }); // an app with big buttons (padel-score's are tall)
    await page.goto(`${URL_}#/lab`);
    for (const id of ['water', 'fire']) await page.locator(`[data-act=pick][data-id=${id}]`).click();
    await page.locator('#mixBtn').click();
    await page.locator('.share-btn').click();
    await page.locator('.kit-sh-img').waitFor();
    await page.locator('.kit-sh-img').evaluate((img) => img.decode());
    await page.waitForTimeout(450); // the sheet's opening animation
    const r = await page.evaluate(() => {
      const sheet = document.querySelector('.kit-sheet').getBoundingClientRect();
      const btn = (sel) => document.querySelector(sel).getBoundingClientRect();
      const img = document.querySelector('.kit-sh-img').getBoundingClientRect();
      return { bottom: Math.min(sheet.bottom, innerHeight), share: btn('.kit-sh-share').bottom, save: btn('.kit-sh-save').bottom, img: Math.round(img.height), scroll: document.querySelector('.kit-sheet').scrollTop };
    });
    assert.ok(r.share <= r.bottom + 0.5 && r.save <= r.bottom + 0.5, `Share ends at ${Math.round(r.share)}, Save at ${Math.round(r.save)}, the sheet at ${Math.round(r.bottom)}`);
    assert.equal(r.scroll, 0, 'without scrolling');
    assert.ok(r.img >= 64, `the card still shows (${r.img} px)`);
    await fits(page, ['.kit-sheet', '.kit-sh-hint', '.kit-sh-img', '.kit-sh-share', '.kit-sh-save'], 'share sheet');
  });
}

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
  assert.equal(await page.evaluate(() => {
    const r = Kit.update.registration, looked = [];
    r.update = async () => { looked.push(1); };
    document.dispatchEvent(Object.assign(new Event('visibilitychange'), { kitTurn: true }));
    delete r.update;
    return looked.length;
  }), 0, 'turning the phone (kit/turn.js) is no return to the app: no look for a new version, so no reload');
  bumped = true; // a new release is out
  await page.evaluate(() => { App.busy(true); document.dispatchEvent(new Event('visibilitychange')); }); // the app comes back to the screen
  for (let i = 0; !(await page.evaluate((v) => caches.has(v), `${ID}-${VERSION}-next`)); i++) { assert.ok(i < 80, 'the new release is not in the cache'); await page.waitForTimeout(100); } // waitForFunction takes a promise for a yes, so it cannot ask the caches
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

// ---------- kit 1.3.2: the footer's separators and tap areas, the sheet's close button ----------
// In the page: the footer's separators that are shown sit on one line with both neighbours; the hidden ones sit at a break.
const SEPS = () => [...document.querySelectorAll('.kit-ver .kit-sep')].map((s) => {
  const mid = (r) => (r.top + r.bottom) / 2, me = s.getBoundingClientRect();
  const a = [...s.previousElementSibling.getClientRects()].pop(), b = s.nextElementSibling.getClientRects()[0];
  const apart = mid(me) < a.top || mid(me) > a.bottom || mid(me) < b.top || mid(me) > b.bottom;
  return { cut: s.classList.contains('kit-sep-cut'), shown: getComputedStyle(s).visibility !== 'hidden', apart, around: `${s.previousElementSibling.textContent} · ${s.nextElementSibling.textContent}` };
});
const twoFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
for (const [width, height, text] of [[360, 640, 100], [360, 640, 130], [390, 844, 160], [1280, 720, 100]]) {
  await test('footer (1.3.2): a separator never starts or ends a line, in every footer the apps have', { width, height, text }, async (page) => {
    await hub(page);
    // Footers like the apps': links (a changelog, a room, a button), `before`, the news dot, a long name, versionOnly.
    await page.evaluate(() => {
      const add = (o, cls = '') => { const el = document.createElement('footer'); el.className = `foot test-foot ${cls}`; document.body.append(el); return Kit.footer.mount(el, o); };
      // school-menu keeps each part of the line whole: `.foot .ver > * { white-space: nowrap }` (the line still breaks between them)
      document.head.insertAdjacentHTML('beforeend', '<style>.test-foot.whole .ver > * { white-space: nowrap; }</style>');
      window.__feet = [
        add({ name: 'Economics Game', version: '0.7.2', install: false, more: false, news: { href: '#/news', unseen: () => true },
          links: [{ label: { es: 'Registro de cambios', ca: 'Registre de canvis', en: 'Changelog' }, href: 'CHANGELOG.md' }, { label: '🎵 Sala de música', href: 'music/' }, { label: '💾 Tus datos', onClick: () => {} }] }),
        add({ name: 'Gym Coach', version: '0.20.4', before: () => '<p>No es consejo médico. Si algo duele, para.</p>', news: { href: '#/news', unseen: () => false } }),
        add({ name: '', version: '1.45.2', install: false, more: false }),
        add({ name: 'Laboratorio Mellis', version: '1.45.2', versionOnly: true }),
        add({ name: 'School Menu', version: '1.3.3', news: { href: '#/news', unseen: () => true } }, 'whole'),
      ];
    });
    for (let w = 360; w >= 180; w -= 6) { // every wrap a footer can get, narrower and narrower
      await page.evaluate((px) => document.querySelectorAll('.foot').forEach((f) => { f.style.width = `${px}px`; f.style.maxWidth = 'none'; }), Math.min(w, width - 32));
      await twoFrames(page); // the footer measures itself again (ResizeObserver)
      const bad = (await page.evaluate(SEPS)).filter((x) => (x.shown && x.apart) || (!x.shown && !x.apart) || x.cut === x.shown);
      assert.deepEqual(bad, [], `${w}px: a separator at a line's edge is hidden, every other one shows`);
      // (an item kept whole that is itself wider than the line, as big text on a narrow footer can make it, is not a line that failed to wrap)
      const wide = await page.evaluate(() => [...document.querySelectorAll('.test-foot .kit-ver')].filter((p) => p.scrollWidth > p.clientWidth + 1 && [...p.children].every((c) => c.getBoundingClientRect().width <= p.clientWidth + 1)).map((p) => p.textContent));
      assert.deepEqual(wide, [], `${w}px: every line still wraps (school-menu's nowrap parts too)`);
    }
    const line = await page.locator('.test-foot .kit-ver').first().evaluate((p) => p.textContent);
    assert.match(line, /Economics Game v0\.7\.2 · Novedades · Registro de cambios · 🎵 Sala de música · 💾 Tus datos · RV Labs/s, 'the same text as before: " · " between the items');
    assert.equal(await page.locator('.test-foot .kit-ver').nth(3).evaluate((p) => p.innerHTML), '<span class="kit-ver-name">Laboratorio Mellis v1.45.2</span>', 'versionOnly: the version alone, as before');
  });
}
// From the middle of an element, how far a tap still lands on it, across and down (as a finger finds it). A link broken over two
// lines is measured from the middle of its first line (`split`).
const TAP = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width).map((e) => {
  e.scrollIntoView({ block: 'center' });
  const split = e.getClientRects().length > 1;
  const b = split ? e.getClientRects()[0] : e.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  const on = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); };
  const reach = (dx, dy) => { let k = 0; while (k < 40 && on(cx + dx * (k + 1), cy + dy * (k + 1))) k++; return k; };
  // Every point of its own box takes the tap: no neighbour's tap area covers it.
  let own = true;
  for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.15, 0.5, 0.85]) own = own && on(b.left + b.width * fx, b.top + b.height * fy);
  const [t, r, bo, l] = [reach(0, -1), reach(1, 0), reach(0, 1), reach(-1, 0)];
  // Where the tap area stops, is it against something (real room used up), or in empty space? Just beyond each edge: another
  // control or the version, anything outside the footer that is not its background, or the end of the page.
  const foot = e.closest('.foot, footer') || e.parentElement;
  const SEL = 'a[href], button, [role="button"], .kit-ver-name';
  const against = (x, y) => {
    if (y >= innerHeight) return scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    const h = document.elementFromPoint(x, y);
    if (!h || h === e || e.contains(h) || h.contains(foot)) return false;
    return !!h.closest(SEL) || !foot.contains(h);
  };
  const edge = (pts) => pts.some(([x, y]) => against(x, y));
  const along = (a, z) => Array.from({ length: 9 }, (_, i) => a + (z - a) * i / 8);
  const stop = {
    t: edge([1, 2].flatMap((d) => along(cx - l, cx + r).map((x) => [x, cy - t - d]))),
    b: edge([1, 2].flatMap((d) => along(cx - l, cx + r).map((x) => [x, cy + bo + d]))),
    l: edge([1, 2].flatMap((d) => along(cy - t, cy + bo).map((y) => [cx - l - d, y]))),
    r: edge([1, 2].flatMap((d) => along(cy - t, cy + bo).map((y) => [cx + r + d, y]))),
  };
  return { split, what: e.textContent.trim().slice(0, 20) || e.getAttribute('aria-label'), w: l + r + 1, h: t + bo + 1, bw: Math.round(b.width), bh: Math.round(b.height), own, stop };
});
// ---------- the language switch (kit 1.5): the kit builds it, CA · ES · EN, 44 × 44 to tap, the app sets only its look ----------
// Each button's tap area (the button and its ::after), as a rectangle on the screen.
const LANG_HITS = () => [...document.querySelectorAll('.langs [data-lang]')].map((b) => {
  const r = b.getBoundingClientRect(), a = getComputedStyle(b, '::after'), bw = getComputedStyle(b);
  const px = (v) => parseFloat(v) || 0;
  const pad = { l: r.left + px(bw.borderLeftWidth), t: r.top + px(bw.borderTopWidth), r: r.right - px(bw.borderRightWidth), b: r.bottom - px(bw.borderBottomWidth) };
  const hit = a.position === 'absolute' ? { l: pad.l + px(a.left), t: pad.t + px(a.top), r: pad.r - px(a.right), b: pad.b - px(a.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom };
  const x = { l: Math.min(hit.l, r.left), t: Math.min(hit.t, r.top), r: Math.max(hit.r, r.right), b: Math.max(hit.b, r.bottom) };
  const n = (v) => Math.round(v * 100) / 100;
  return { lang: b.dataset.lang, w: n(x.r - x.l), h: n(x.b - x.t), box: [n(r.width), n(r.height)], ...x };
});
async function langSwitch(page, where) {
  const s = await page.evaluate(() => {
    const g = document.querySelector('.langs');
    return {
      order: [...g.querySelectorAll('button')].map((b) => b.dataset.lang),
      attrs: [...g.querySelectorAll('button')].map((b) => [b.type, b.getAttribute('lang'), b.getAttribute('aria-label'), b.getAttribute('aria-pressed'), b.classList.contains('active')]),
      group: [g.classList.contains('kit-langs'), g.getAttribute('role'), g.getAttribute('aria-label')],
      widths: [...g.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().width)),
    };
  });
  assert.deepEqual(s.order, ['ca', 'es', 'en'], `${where}: CA, ES, EN, whatever order app.js lists them in`);
  const cur = await page.evaluate(() => document.documentElement.lang);
  assert.deepEqual(s.attrs, [['button', 'ca', 'Català', String(cur === 'ca'), cur === 'ca'], ['button', 'es', 'Español', String(cur === 'es'), cur === 'es'], ['button', 'en', 'English', String(cur === 'en'), cur === 'en']], where);
  assert.deepEqual(s.group.slice(0, 2), [true, 'group'], where);
  assert.equal(s.group[2], { es: 'Idioma', ca: 'Idioma', en: 'Language' }[cur], `${where}: the group's label in the current language`);
  assert.equal(new Set(s.widths).size, 1, `${where}: every button the same width (${s.widths})`);
  const hits = await page.evaluate(LANG_HITS);
  for (const h of hits) assert.ok(h.w >= 43.99 && h.h >= 43.99, `${where}: ${h.lang} takes a tap of ${h.w}×${h.h} (drawn ${h.box.join('×')})`);
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i].l >= hits[i - 1].r - 0.5, `${where}: the tap areas of ${hits[i - 1].lang} and ${hits[i].lang} overlap`);
  // Every point of each tap area takes that button's tap (nothing in the top bar covers it).
  const own = await page.evaluate((hs) => hs.every((h) => [0.05, 0.5, 0.95].every((fx) => [0.05, 0.5, 0.95].every((fy) => {
    const e = document.elementFromPoint(h.l + (h.r - h.l) * fx, h.t + (h.b - h.t) * fy);
    return e && e.closest('[data-lang]')?.dataset.lang === h.lang;
  }))), hits);
  assert.ok(own, `${where}: every point of each tap area is its own button's`);
  // The top bar: nothing leaves the screen, nothing overlaps.
  const bar = await page.evaluate(() => {
    const W = innerWidth, els = ['.brand', '#muteBtn', '.langs'].map((q) => document.querySelector(q).getBoundingClientRect());
    const cross = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    return { out: els.some((r) => r.left < -0.5 || r.right > W + 0.5), overlap: cross(els[1], els[2]) || cross(els[0], els[1]) || cross(els[0], els[2]), page: document.documentElement.scrollWidth - W };
  });
  assert.deepEqual(bar, { out: false, overlap: false, page: 0 }, `${where}: the top bar fits`);
}
for (const [width, height, text, dark] of [[360, 640, 100, false], [360, 640, 130, true], [390, 844, 100, true], [390, 844, 160, false]]) {
  await test('language switch (kit 1.5): CA · ES · EN, the same width, 44 × 44 to tap with no overlap, the top bar fits', { width, height, text, dark }, async (page) => {
    await hub(page);
    await langSwitch(page, 'Spanish');
    await page.locator('.langs [data-lang=en]').click();
    await langSwitch(page, 'English');
  });
}
await test('language switch (kit 1.5): --kit-langs-gap above 0 draws separate buttons, still 44 × 44 with no overlap', { width: 360, height: 640, text: 130 }, async (page) => {
  await page.route(/style\.css$/, async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: `${await res.text()}\n.langs { --kit-langs-gap: 6px; --kit-langs-radius: 12px; }` }); });
  await hub(page);
  await langSwitch(page, 'apart');
  const look = await page.evaluate(() => ({ joined: document.querySelector('.langs').classList.contains('kit-langs-joined'), border: getComputedStyle(document.querySelector('.langs [data-lang=ca]')).borderTopWidth, group: getComputedStyle(document.querySelector('.langs')).borderTopWidth }));
  assert.deepEqual(look, { joined: false, border: '2px', group: '0px' }, 'each button has its own outline, the group none');
});
await test('language switch (kit 1.5): a joined pill by default: the outline is the group\'s, the buttons inside are flat', { width: 360, height: 640 }, async (page) => {
  await hub(page);
  const look = await page.evaluate(() => ({ joined: document.querySelector('.langs').classList.contains('kit-langs-joined'), border: getComputedStyle(document.querySelector('.langs [data-lang=es]')).borderTopWidth, group: getComputedStyle(document.querySelector('.langs')).borderTopWidth, h: document.querySelector('.langs').getBoundingClientRect().height }));
  assert.deepEqual(look, { joined: true, border: '0px', group: '2px', h: 44 });
});
// Kit 1.6.1: one button's own look (a flag per language): --kit-lang-bg and --kit-lang-on-bg on that button. --kl-bg, which Mellis
// set on its buttons before there was a token, keeps working.
for (const gap of ['0px', '6px']) await test(`language switch (kit 1.6.1): each button can have its own background (${gap === '0px' ? 'joined' : 'apart'})`, { width: 360, height: 640 }, async (page) => {
  await page.route(/style\.css$/, async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: `${await res.text()}
.langs { --kit-langs-gap: ${gap}; }
.langs > [data-lang="ca"] { --kit-lang-bg: linear-gradient(rgb(255, 0, 0), rgb(255, 0, 0)); --kit-lang-on-bg: rgb(0, 128, 0); }
.langs > [data-lang="en"] { --kl-bg: rgb(0, 0, 255); }` }); });
  await hub(page);
  const look = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.langs [data-lang]')].map((b) => { const c = getComputedStyle(b); return [b.dataset.lang, `${c.backgroundColor} ${c.backgroundImage}`]; })));
  const rest = await look();
  assert.match(rest.ca, /linear-gradient\(rgb\(255, 0, 0\)/, `CA at rest wears its own background (${rest.ca})`);
  if (gap === '6px') assert.match(rest.en, /^rgb\(0, 0, 255\)/, `--kl-bg on a button still works (${rest.en})`);
  await page.locator('.langs [data-lang=ca]').click();
  const on = await look();
  assert.match(on.ca, /^rgb\(0, 128, 0\)/, `CA, the current one, has its own pressed background (${on.ca})`);
  assert.notEqual(on.es, on.ca, 'the others keep the switch\'s');
  await langSwitch(page, 'with a background per button');
  const css = readFileSync(join(ROOT, 'style.css'), 'utf8');
  const { langProblems } = await import('../kit/tools/langs.mjs');
  assert.deepEqual(langProblems({ css: `${css}\n.langs > [data-lang="ca"] { --kit-lang-bg: red; --kit-lang-on-bg: green; }\n.langs > [data-lang] { --kl-bg: blue; }` }), [], 'the lang-switch check accepts both');
});
// The first open (kit 1.5): the phone's languages in order; the first that is CA, ES or EN wins; none: English, never the app's default.
for (const [phone, want, home] of [[['fr-FR'], 'en', 'Home'], [['fr', 'es-MX'], 'es', 'Inicio'], [['de-DE', 'ca-ES', 'es-ES'], 'ca', 'Inici'], [['en-GB', 'ca'], 'en', 'Home']]) {
  await test(`languages (kit 1.5): a first open on a phone set to ${phone.join(', ')} shows ${want.toUpperCase()}`, { width: 360, height: 640 }, async (page) => {
    await page.addInitScript((l) => { Object.defineProperty(Navigator.prototype, 'languages', { get: () => l }); Object.defineProperty(Navigator.prototype, 'language', { get: () => l[0] }); }, phone);
    await hub(page);
    assert.equal(await page.evaluate(() => document.documentElement.lang), want);
    assert.equal((await page.locator('.nav a').first().innerText()).trim().split('\n').pop(), home);
    assert.equal(await page.locator(`.langs [data-lang=${want}]`).getAttribute('aria-pressed'), 'true');
    await page.reload(); // the same after a reload
    await page.locator('.hero').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.lang), want);
  });
}

for (const [width, height, dark] of [[360, 640, false], [390, 844, true], [1280, 720, false]]) {
  await test('footer (1.3.2): its links, More and the install button take a tap of about 44 px, without moving anything or covering each other', { width, height, dark }, async (page) => {
    await hub(page);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const before = await page.evaluate(() => ({ items: [...document.querySelectorAll('.foot .kit-ver > *, .foot .kit-install, .foot .kit-share-app')].map((e) => JSON.stringify(e.getBoundingClientRect())), page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] }));
    const taps = await page.evaluate(TAP, '.foot .kit-ver a, .foot .kit-ver button, .foot .kit-install, .foot .kit-share-app');
    assert.equal(taps.length, 5, 'What\'s new, More, RV Labs, the share and the install button');
    for (const t of taps) {
      assert.ok(t.own, `«${t.what}»: every point of it takes its own tap`);
      // A link the line broke in two ("RV / Labs" with some fonts) keeps its own box: the kit does not grow it. Smaller than 40
      // only where there is no more room: both edges of that side against a neighbour (two lines of links 19 px apart share them).
      if (t.split) continue;
      assert.ok(t.h >= 40 || (t.stop.t && t.stop.b), `«${t.what}» (${t.bw}×${t.bh}) takes a tap ${t.w}×${t.h}, with room left (${JSON.stringify(t.stop)})`);
      assert.ok(t.w >= 40 || (t.stop.l && t.stop.r), `«${t.what}» (${t.bw}×${t.bh}) takes a tap ${t.w}×${t.h}, with room left (${JSON.stringify(t.stop)})`);
    }
    const name = await page.evaluate(TAP, '.foot .kit-ver-name');
    assert.ok(name[0].own, 'the version (a long press starts the party) is never under a link\'s tap area');
    // Without the tap areas, everything is exactly where it was, and the page is not one pixel bigger: they move nothing.
    const without = await page.evaluate(() => {
      document.querySelectorAll('.foot .kit-ver a, .foot .kit-ver button, .foot .kit-install, .foot .kit-share-app').forEach((e) => ['t', 'r', 'b', 'l'].forEach((k) => e.style.setProperty(`--kit-hit-${k}`, '0px')));
      return { items: [...document.querySelectorAll('.foot .kit-ver > *, .foot .kit-install, .foot .kit-share-app')].map((e) => JSON.stringify(e.getBoundingClientRect())), page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] };
    });
    assert.deepEqual(without, before, 'the tap areas move nothing and do not make the page bigger');
    // The app's controls above the footer keep every tap of theirs.
    const near = await page.evaluate(TAP, '.lab-card .btn, .bubble, #heroMascot');
    for (const t of near) assert.ok(t.own, `«${t.what}» keeps its taps`);
    // A link broken over two lines (as "RV Labs" is with some fonts) is one box per line: its neighbours still grow beside it,
    // and no tap area covers either of its lines.
    await page.evaluate(() => { document.querySelector('.foot .kit-lab').innerHTML = 'RV<br>Labs'; const f = document.querySelector('.foot'); f.style.width = `${f.getBoundingClientRect().width - 1}px`; });
    await twoFrames(page);
    const broken = await page.evaluate(() => {
      const e = document.querySelector('.foot .kit-lab');
      e.scrollIntoView({ block: 'center' });
      const rs = [...e.getClientRects()];
      const on = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); };
      return { lines: rs.length, own: rs.every((b) => [0.15, 0.5, 0.85].every((fx) => [0.2, 0.5, 0.8].every((fy) => on(b.left + b.width * fx, b.top + b.height * fy)))) };
    });
    assert.equal(broken.lines, 2);
    assert.ok(broken.own, 'every point of both lines of «RV Labs» takes its own tap');
    const more = (await page.evaluate(TAP, '.foot .kit-more-btn'))[0];
    assert.ok(more.own && more.w >= 40 && more.h >= 40, `«Más» beside it still takes a tap of ${more.w}×${more.h}`);
  });
}
await test('sheet (1.3.2): the close button takes a tap of 44 × 44 (it is drawn at 36), the title and the sheet stay as they were', { width: 360, height: 640 }, async (page) => {
  await hub(page);
  await page.locator('.foot .kit-more-btn').click();
  const x = page.locator('.kit-sheet-x');
  await x.waitFor();
  const [t] = await page.evaluate(TAP, '.kit-sheet-x');
  assert.deepEqual([t.bw, t.bh], [36, 36], 'drawn as before');
  assert.ok(t.w >= 44 && t.h >= 44 && t.own, `a tap of ${t.w}×${t.h}`);
  const title = await page.evaluate(TAP, '.kit-sheet-head h2');
  assert.ok(title[0].own, 'the title is not under it');
  const first = await page.evaluate(TAP, '.kit-sheet-body .kit-more-sec:first-child .kit-btn');
  assert.ok(first.length && first.every((f) => f.own), `nor the first buttons of the sheet (${JSON.stringify(first)})`);
  // An app that draws it at 40 px (economics-game) still gets 44, and an app's own hit area (school-menu's inset: -6px) wins.
  await page.addStyleTag({ content: '.kit-sheet-x { width: 40px; height: 40px; }' });
  const [t40] = await page.evaluate(TAP, '.kit-sheet-x');
  assert.ok(t40.w >= 44 && t40.w <= 46 && t40.h >= 44, `40 px drawn: ${t40.w}×${t40.h}`);
  await page.addStyleTag({ content: '.kit-sheet-x::after { content: ""; position: absolute; inset: -6px; }' });
  const [own] = await page.evaluate(TAP, '.kit-sheet-x');
  assert.ok(own.w >= 47 && own.w > t40.w, `the app's own rule wins: ${own.w}×${own.h}`);
  await x.click();
  await page.locator('.kit-sheet').waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
  assert.equal(await page.locator('.kit-sheet[open]').count(), 0, 'a tap closes it');
});
// ---------- the speech bubble (kit 1.5): the kit's .kit-bubble, tail joined and anchored, the app sets only its look ----------
const ONE = '¡Vamos!', THREE = '¡Bienvenido al laboratorio! Hoy toca mezclar elementos y descubrir qué sale de verdad.';
// Where the tail is, from the bubble's own box: its middle along its side, how far it sits from that side, and what it draws.
const tailOf = async (page) => (await settle(page), page.evaluate(() => {
  const b = document.getElementById('bubble'), cs = getComputedStyle(b), side = b.dataset.tail;
  const r = b.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(b);
  const lines = new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size; // the lines the text takes
  const pe = (p) => { const s = getComputedStyle(b, p); return { content: s.content, x: parseFloat(s.left) + parseFloat(cs.borderLeftWidth), y: parseFloat(s.top) + parseFloat(cs.borderTopWidth), w: parseFloat(s.width), clip: s.clipPath, events: s.pointerEvents }; };
  return { side, width: r.width, height: r.height, lines, before: pe('::before'), after: pe('::after'), text: b.innerText, scroll: document.documentElement.scrollWidth, screen: innerWidth };
}));
for (const [width, height] of [[360, 640], [390, 844]]) await test('bubble (kit 1.5): the tail is on every side asked for, attached, at the same place for one line and three, nothing sideways', { width, height }, async (page) => {
  await hub(page);
  assert.deepEqual(await page.evaluate(() => { const b = document.getElementById('bubble'); return [b.tagName, b.classList.contains('kit-bubble'), b.dataset.tail, b.closest('[aria-live]')?.id]; }), ['P', true, 'left', 'view'], 'the hub\'s bubble is the kit\'s, a <p> with its tail on the left, inside the live region');
  for (const side of ['left', 'right', 'top', 'bottom']) {
    const seen = [];
    for (const text of [ONE, THREE]) {
      await page.evaluate(([s, t]) => { const b = document.getElementById('bubble'); b.dataset.tail = s; b.textContent = t; }, [side, text]);
      const t = await tailOf(page);
      const where = `${side}, «${text.slice(0, 12)}»`;
      for (const p of ['before', 'after']) {
        assert.equal(t[p].content, '""', `${where}: ::${p} is drawn, with no text (nothing for a screen reader)`);
        assert.ok(t[p].w > 10 && t[p].clip.startsWith('polygon'), `${where}: ::${p} is a triangle`);
        assert.equal(t[p].events, 'none', `${where}: ::${p} takes no taps`);
      }
      assert.equal(t.text, text, `${where}: the bubble's text is only the line`);
      // Attached: the tail's middle is on the bubble's outer edge, on its side.
      const edge = { left: [t.before.x, 0], right: [t.before.x, t.width], top: [t.before.y, 0], bottom: [t.before.y, t.height] }[side];
      assert.ok(Math.abs(edge[0] - edge[1]) < 0.75, `${where}: the tail sits on the edge (${edge[0].toFixed(2)} vs ${edge[1].toFixed(2)})`);
      assert.ok(Math.abs(t.before.x - t.after.x) < 0.01 && Math.abs(t.before.y - t.after.y) < 0.01, `${where}: outline and fill triangles together`);
      seen.push({ at: side === 'left' || side === 'right' ? t.before.y : t.before.x, lines: t.lines });
      assert.ok(t.scroll <= t.screen, `${where}: the page is ${t.scroll}px wide on a ${t.screen}px screen`);
    }
    assert.equal(seen[0].lines, 1, `${side}: «${ONE}» takes one line`);
    assert.ok(seen[1].lines >= 3, `${side}: the long line takes three lines or more (${seen[1].lines})`);
    assert.ok(Math.abs(seen[0].at - seen[1].at) < 0.5, `${side}: the tail stays put from one line to three (${seen[0].at} → ${seen[1].at})`);
  }
  // data-tail="none" (and no attribute): no tail at all.
  await page.evaluate(() => { document.getElementById('bubble').dataset.tail = 'none'; });
  assert.equal((await tailOf(page)).before.content, 'none', 'data-tail="none": no tail');
});
// Pip's mouth: the tail points at it, one line or three, bare or in a hat (the room a hat needs moves Pip down, not the tail off him).
for (const [width, height, season] of [[360, 640, 'none'], [390, 844, 'none'], [390, 844, 'christmas'], [360, 640, 'christmas']]) {
  await test(`bubble (kit 1.5): the tail points at Pip's mouth (${season})`, { width, height, motion: 'reduce' }, async (page) => {
    await hub(page, `${URL_}?season=${season}`);
    for (const text of [ONE, THREE]) {
      await page.evaluate((t) => { document.getElementById('bubble').textContent = t; }, text);
      await settle(page); // a hat's jump, a pop: measured at rest
      const { tail, mouth, gap } = await page.evaluate(() => {
        const b = document.getElementById('bubble'), r = b.getBoundingClientRect(), s = getComputedStyle(b, '::before');
        const m = document.querySelector('#heroMascot .mascot-mouth').getBoundingClientRect(), pip = document.querySelector('#heroMascot svg').getBoundingClientRect();
        return { tail: r.top + parseFloat(s.top) + parseFloat(getComputedStyle(b).borderTopWidth), mouth: m.top + m.height / 2, gap: r.left - pip.right };
      });
      assert.ok(Math.abs(tail - mouth) <= 8, `«${text.slice(0, 12)}»: the tail is at ${tail.toFixed(1)}, Pip's mouth at ${mouth.toFixed(1)}`);
      assert.ok(gap >= 12, `the bubble leaves the tail its room beside Pip (${gap.toFixed(1)}px)`);
    }
  });
}
for (const [width, height, text, dark] of [[360, 640, 130, false], [390, 844, 160, true]]) await test('bubble (kit 1.5): with large text the tail stays attached and the line fits', { width, height, text, dark }, async (page) => {
  await hub(page);
  await page.evaluate((t) => { document.getElementById('bubble').textContent = t; }, THREE);
  const t = await tailOf(page);
  assert.ok(Math.abs(t.before.x) < 0.75 && t.before.y > 0 && t.before.y < t.height, 'the tail is on the left edge, inside its height');
  await settle(page);
  await fits(page, ['.hero', '.bubble'], 'the hub with a long line');
});
await test('bubble (kit 1.5): .pop plays the kit\'s pop, and nothing moves with reduced motion', {}, async (page) => {
  await hub(page);
  await page.locator('#heroMascot').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('bubble')).animationName), 'kit-bubble-pop', 'a new line pops');
});
await test('bubble (kit 1.5): with reduced motion a new line does not pop', { motion: 'reduce' }, async (page) => {
  await hub(page);
  await page.locator('#heroMascot').click();
  assert.ok(await page.evaluate(() => document.getElementById('bubble').classList.contains('pop')), 'the app still adds .pop');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('bubble')).animationName), 'none');
});
for (const dark of [false, true]) await test('bubble (kit 1.5): the tail is really drawn, in the bubble\'s colours', { dark, motion: 'reduce' }, async (page) => {
  await hub(page);
  const t = await tailOf(page), b = await page.locator('#bubble').boundingBox();
  const shot = () => page.screenshot({ clip: { x: Math.round(b.x - 8), y: Math.round(b.y + t.before.y - 3), width: 6, height: 6 } });
  const withTail = await shot();
  await page.evaluate(() => { document.getElementById('bubble').dataset.tail = 'none'; });
  assert.ok(!withTail.equals(await shot()), 'the pixels just outside the left edge change when the tail goes');
});
// Kit 1.6.1: whole words. A bubble's smallest width is its longest word, never one letter; a word breaks only where it is longer
// than the room the layout gives; and the bubble never carries a word off the screen. Small pages with the kit's own CSS.
const kitPage = (page, body, css = '') => page.setContent(`<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${URL_}kit/kit.css"><style>body { margin: 16px; font: 18px/1.3 sans-serif; } ${css}</style></head><body>${body}</body></html>`, { waitUntil: 'load' });
const WORDS = () => [...document.querySelectorAll('.kit-bubble')].map((b) => {
  const r = b.getBoundingClientRect(), split = [];
  const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) for (const m of n.data.matchAll(/\p{L}+/gu)) {
    const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
    if (new Set([...rg.getClientRects()].map((q) => Math.round(q.top))).size > 1) split.push(m[0]);
  }
  return { id: b.id, w: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right), split, page: document.documentElement.scrollWidth, screen: innerWidth };
});
await test('bubble (kit 1.6.1): whole words: the bubble\'s smallest width is its longest word, and only a word longer than the room breaks', { width: 360, height: 640 }, async (page) => {
  await kitPage(page, `
    <div style="display:grid;grid-template-columns:minmax(110px,190px) minmax(min-content,1fr);column-gap:12px"><i style="height:90px;background:#ccc"></i><p class="kit-bubble" data-tail="left" id="track">¡Menuda remontada, campeona!</p></div>
    <div style="position:relative;height:120px"><p class="kit-bubble" data-tail="bottom" id="abs" style="position:absolute;left:150px;top:0">¡Qué remontada!</p></div>
    <div style="width:210px"><p class="kit-bubble" data-tail="left" id="long" style="width:fit-content">Supercalifragilisticoexpialidosamente dicho</p></div>
    <div style="display:flex;gap:14px"><i style="flex:none;width:150px;height:90px;background:#ccc"></i><p class="kit-bubble" data-tail="left" id="row" style="flex:1">Supercalifragilisticoexpialidosamente</p></div>`);
  const [track, abs, long, row] = await page.evaluate(WORDS);
  // A min-content track (the way to let the words win over the mascot): the mascot's column gives way, no word is cut.
  assert.deepEqual(track.split, [], `a min-content track keeps «remontada» whole (bubble ${track.w}px)`);
  // Sized by its text (position: absolute, beside the edge): the bubble keeps its words (before 1.6.1: «remon-tada»).
  assert.deepEqual(abs.split, [], `an absolutely placed bubble keeps its words (${abs.w}px)`);
  // A word longer than the room breaks, inside the box it was given; and in a row whose mascot does not give way, it breaks too:
  // the bubble never takes the row off the screen.
  assert.deepEqual(long.split, ['Supercalifragilisticoexpialidosamente'], 'a word longer than the line breaks');
  assert.ok(long.w <= 210, `and the bubble stays in its 210px (${long.w}px)`);
  assert.deepEqual(row.split, ['Supercalifragilisticoexpialidosamente'], 'beside a mascot that does not give way, a too-long word breaks');
  assert.ok(row.right <= 344 && row.page <= 360, `nothing leaves the screen (${row.right}px, page ${row.page}px)`);
});
// The rule (docs/CONVENTIONS.md § 10): no word broken at the floor up to 130 % text. (At 160 % on 390 × 844 «descubrimiento» is longer than the room.)
for (const [width, height, text] of [[360, 640, 100], [360, 640, 130], [390, 844, 100]]) await test('bubble (kit 1.6.1): no line of Pip\'s breaks a word on the hub, in any language', { width, height, text, motion: 'reduce' }, async (page) => {
  await hub(page);
  const lines = JSON.parse(readFileSync(join(ROOT, 'data/lines.json'), 'utf8'));
  const all = Object.values(lines).flatMap((pool) => ['es', 'ca', 'en'].flatMap((l) => pool[l] || []));
  const bad = [];
  for (const line of all) {
    await page.evaluate((t) => { document.getElementById('bubble').textContent = t; }, line);
    const [b] = await page.evaluate(WORDS);
    if (b.split.length || b.page > b.screen) bad.push(`«${line}»: ${b.split.join(', ') || `page ${b.page}px`}`);
  }
  assert.ok(all.length > 20, 'the lines are there');
  assert.deepEqual(bad, [], 'every hub line keeps its words');
});
// Kit 1.6.1: a percentage --kit-tail-at (a top or bottom tail on a bubble the layout sizes) only places the tail. Before, the kit put
// it in the bubble's min-width too, where a percentage is of the parent: Mellis' clock bubble ran 40 px off the screen.
await test('bubble (kit 1.6.1): a percentage --kit-tail-at places the tail and does not stretch the bubble', { width: 360, height: 640 }, async (page) => {
  await kitPage(page, `
    <div style="display:flex;gap:4px;align-items:flex-end"><i style="flex:none;width:64px;height:60px;background:#ccc"></i><div class="kit-bubble" data-tail="top" id="clock" style="flex:1;--kit-tail-at:calc(100% - 34px)">¿Qué hora es?</div></div>
    <div style="display:flex;flex-direction:column;align-items:center;margin-top:30px"><p class="kit-bubble" data-tail="top" id="half" style="--kit-tail-at:50%">¡Sí!</p></div>
    <div style="width:240px;margin-top:30px"><p class="kit-bubble" data-tail="bottom" id="px" style="width:fit-content;--kit-tail-at:150px">Hola</p></div>`);
  const at = await page.evaluate(() => [...document.querySelectorAll('.kit-bubble')].map((b) => {
    const r = b.getBoundingClientRect(), s = getComputedStyle(b, '::before');
    return { w: r.width, right: r.right, tail: parseFloat(s.left) + parseFloat(getComputedStyle(b).borderLeftWidth), page: document.documentElement.scrollWidth };
  }));
  const [clock, half, px] = at;
  assert.ok(clock.right <= 344.5 && clock.page <= 360, `the clock's bubble stays on the screen (right edge ${clock.right}, page ${clock.page})`);
  assert.ok(Math.abs(clock.tail - (clock.w - 34)) < 5, `its tail is about 34 px from its right end (a percentage is of the inside width) (${clock.tail} of ${clock.w})`);
  assert.ok(half.w < 100, `a short line with a 50 % tail is as wide as its text needs (${half.w}px), not half the page`);
  assert.ok(Math.abs(half.tail - half.w / 2) < 1, 'and its tail is in the middle');
  assert.ok(px.w >= 150 + 30 - 0.5, `a length still makes the side long enough for the tail (${px.w}px for 150px)`);
});
// Kit 1.6.1: the top bar's name, like any small link, takes a 44 px tap with class="kit-tap", drawn and placed as it was.
for (const [width, height, text] of [[360, 640, 100], [360, 640, 130], [390, 844, 160]]) await test('top bar (kit 1.6.1): the app\'s name takes a tap of 44 px (kit-tap), nothing moves', { width, height, text }, async (page) => {
  await hub(page);
  await settle(page);
  const [brand] = await page.evaluate(TAP, '.brand');
  assert.ok(brand.h >= 44 && brand.own, `«${brand.what}» (${brand.bw}×${brand.bh}) takes a tap ${brand.w}×${brand.h}`);
  const others = await page.evaluate(TAP, '.langs [data-lang], #muteBtn');
  for (const t of others) assert.ok(t.own, `«${t.what}» keeps its taps`);
  const box = async () => { await settle(page); return page.evaluate(() => ['.brand', '.langs', '#muteBtn', '.hero'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height].map(Math.round).join(); })); };
  const before = await box();
  await page.evaluate(() => document.querySelector('.brand').classList.remove('kit-tap'));
  assert.deepEqual(await box(), before, 'kit-tap moves and resizes nothing');
  const [bare] = await page.evaluate(TAP, '.brand');
  if (text === 100) assert.ok(bare.h < 40, `without it the name is ${bare.h}px to tap (the audit's tap-size failure in four apps)`);
});
// The skeleton's own audit (not in an app made by new-app.mjs): the tap-size check measures in Chrome.
if (existsSync(join(ROOT, 'scripts/audit.mjs')) && !process.env.ONLY) {
  // The audit exits 1 when a check fails: its JSON is on stdout all the same.
  const run = (dir, ...more) => { try { return JSON.parse(execFileSync(process.execPath, [join(ROOT, 'scripts/audit.mjs'), dir, '--json', ...more], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch (e) { return JSON.parse(e.stdout); } };
  try {
    const mine = run(ROOT).checks.find((c) => c.id === 'tap-size');
    assert.equal(mine.status, 'PASS', `the skeleton passes its own tap-size check (${mine.reason})`);
    assert.equal(mine.tag, 'behaviour');
    const tmp = mkdtempSync(join(tmpdir(), 'rvlabs-taps-'));
    try {
      cpSync(ROOT, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules|speech)([/\\]|$)/.test(src.slice(ROOT.length)) });
      writeFileSync(join(tmp, 'style.css'), `${readFileSync(join(tmp, 'style.css'), 'utf8')}\n.icon-btn::after { display: none; }\n`);
      const small = run(tmp).checks.find((c) => c.id === 'tap-size');
      assert.equal(small.status, 'FAIL');
      assert.match(small.reason, /button#muteBtn «Sonido» 38×38/, small.reason);
      assert.match(small.reason, /add class="kit-tap" to each/, 'it names the one-line fix (kit 1.6.1)');
      writeFileSync(join(tmp, 'index.html'), readFileSync(join(tmp, 'index.html'), 'utf8').replace('class="brand kit-tap"', 'class="brand"'));
      assert.match(run(tmp).checks.find((c) => c.id === 'tap-size').reason, /a\.brand «RV Labs Skeleton» \d+×(1|2|3)\d\b/, 'the name in the top bar without kit-tap is too small');
      assert.equal(run(tmp, '--no-browser').checks.find((c) => c.id === 'tap-size').status, 'N/A', '--no-browser skips it');
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    passed++;
  } catch (e) {
    failed++; console.error(`✗ audit (1.3.2): tap-size\n  ${e.message.split('\n').slice(0, 6).join('\n  ')}`);
  }
}

await browser.close();
await server.close();
console.log(`test-browser: ${passed} passed${failed ? `, ${failed} FAILED` : ''}`);
if (failed) process.exit(1);
