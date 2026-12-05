// The link preview card, 1200 × 630, the same layout for every RV Labs app: node scripts/og.mjs
// Reads the name, the pitch and the colours (colors.og, colors.ogInk) from app.json, and draws the mascot's cheer pose.
// Without app.json it falls back to <title> and og:description in index.html. Writes icons/og.png. When the card changes,
// change the ?v= on og:image in index.html so chat apps fetch it again (node kit/tools/app-json.mjs --write keeps it).
// Options (override app.json): --bg #rrggbb (the app's main colour) --ink #rrggbb (a readable colour on it) --out path
import { chromium } from 'playwright-core';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const html = readFileSync(join(root, 'index.html'), 'utf8');
const app = existsSync(join(root, 'app.json')) ? JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) : null;
const name = app?.name || html.match(/<title>([^<·]+)/)[1].trim();
const line = app?.pitch || html.match(/<meta property="og:description" content="([^"]+)">/)[1];
const bg = arg('bg', app ? app.colors.og || app.colors.theme : '#0000a8'), ink = arg('ink', app?.colors.ogInk || (app ? '#ffffff' : '#fefe54')), out = arg('out', join(root, 'icons', 'og.png'));
const mascot = createRequire(import.meta.url)(join(root, 'mascot.js')).svg('cheer');
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const page = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0}
#c{width:1200px;height:630px;background:${bg};color:${ink};display:flex;align-items:center;gap:56px;padding:0 80px;box-sizing:border-box;position:relative;overflow:hidden;font-family:-apple-system,"SF Pro Display","Helvetica Neue",Arial,sans-serif}
#c:before{content:"";position:absolute;inset:0;background-image:radial-gradient(currentColor 2px,transparent 2px);background-size:34px 34px;opacity:.1}
#c:after{content:"";position:absolute;inset:22px;border:5px solid currentColor;border-radius:34px;opacity:.9}
.m{flex:0 0 380px;display:grid;place-items:center;position:relative;filter:drop-shadow(6px 0 0 #fff) drop-shadow(-6px 0 0 #fff) drop-shadow(0 6px 0 #fff) drop-shadow(0 -6px 0 #fff) drop-shadow(0 12px 0 rgba(0,0,0,.22));transform:rotate(-5deg)}
.m svg{width:380px;height:auto;max-height:440px}
.t{position:relative;flex:1;min-width:0}
h1{font-size:${name.length > 14 ? 84 : 104}px;line-height:.95;letter-spacing:-.035em;margin:0 0 26px;font-weight:900}
p{font-size:38px;line-height:1.22;margin:0;font-weight:500;opacity:.92}
.tag{position:absolute;right:64px;bottom:50px;font:700 24px ui-monospace,Menlo,monospace;letter-spacing:.14em;background:${ink};color:${bg};padding:6px 16px;border-radius:8px}
</style><div id="c"><div class="m">${mascot}</div><div class="t"><h1>${esc(name)}</h1><p>${esc(line)}</p></div><div class="tag">RV LABS</div></div>`;

const browser = await chromium.launch({ channel: 'chrome' });
const pg = await (await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 1200, height: 630 } })).newPage();
await pg.setContent(page); await pg.waitForTimeout(200);
await pg.locator('#c').screenshot({ path: out });
await browser.close();
console.log(`${out}: ${name} · ${line}`);
