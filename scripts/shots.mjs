// Phone screenshots of the app for the README: node scripts/shots.mjs [outDir]
// Takes the intro, the hub and the lab at 390 × 844 (deviceScaleFactor 3), English UI, light theme, from this copy,
// then frames them into docs/phones.png. The single shots stay in outDir (default: a temporary folder) to look at.
// Change the screens below for each app: pick the two or three most attractive ones, with the mascot in at least one.
import { chromium } from 'playwright-core';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve, ROOT } from './serve.mjs';
import { frame } from './frame.mjs';

const ID = readFileSync(join(ROOT, 'app.js'), 'utf8').match(/const ID = '([^']+)'/)[1];
const STORE = readFileSync(join(ROOT, 'app.js'), 'utf8').match(/const STORE = '([^']+)'/)[1]; // the storage prefix
const out = process.argv[2] || mkdtempSync(join(tmpdir(), `${ID}-shots-`));
const server = await serve();
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'en-GB', colorScheme: 'light', hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'no-preference' });
const page = await ctx.newPage();
// English, muted, and a few discoveries so the screens have something to show.
await page.addInitScript((id) => {
  if (localStorage.getItem(`${id}.lang`)) return;
  for (const [k, v] of Object.entries({ lang: 'en', mute: true, found: ['sea', 'plant', 'rain', 'sun'] })) localStorage.setItem(`${id}.${k}`, JSON.stringify(v));
}, STORE);
// A real phone has a status bar on top (env(safe-area-inset-top)); the frame's camera pill stands for it, so leave it room.
const shot = async (name) => { await page.addStyleTag({ content: '.top { padding-top: 40px !important; }' }); await page.screenshot({ path: join(out, `${name}.png`) }); };

await page.goto(`${server.url}?intro`); await page.waitForTimeout(1500); // Pip has landed and the name is in
await shot('1-intro');
await page.waitForTimeout(1500);
await page.evaluate(() => { document.getElementById('bubble').textContent = 'Bubbles ready! What shall we invent today?'; });
await shot('2-hub');
await page.goto(`${server.url}#/lab`);
await page.locator('[data-id=fire]').click(); await page.locator('[data-id=air]').click();
await page.locator('#mixBtn').click(); await page.waitForTimeout(1200); // the burst is over
await page.locator('#toast').evaluate((e) => { e.hidden = true; });
await page.locator('[data-id=water]').click(); await page.locator('[data-id=fire]').click(); // two picks on the bench for the photo
await page.evaluate(() => scrollTo(0, 0));
await shot('3-lab');

await browser.close(); await server.close();
await frame(join(ROOT, 'docs', 'phones.png'), ['1-intro', '2-hub', '3-lab'].map((n) => ({ file: join(out, `${n}.png`) })));
console.log(`docs/phones.png (single shots in ${out})`);
