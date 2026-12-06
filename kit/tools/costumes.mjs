// A contact sheet of the app's mascot in every seasonal costume and every pose, light and dark, to tune the costume anchors:
//   node kit/tools/costumes.mjs [app folder] [--out costumes.png] [--poses idle,cheer] [--seasons christmas,summer] [--size 150]
// It reads app.json "costume" and draws the mascot the way costume.preview says (default: mascot.js, Mascot.svg(pose)):
//   "preview": { "scripts": ["mascot.js"], "svg": "Mascot.svg(pose)", "poses": ["idle", "cheer"], "css": ".x { … }" }
// `svg` is a JavaScript expression of `pose` that returns the SVG string. Needs playwright-core and Google Chrome.
// Look at the PNG: every hat must sit on the head, follow its tilt, and never cover the eyes.
// An anchor for one pose in one season (1.3.2: costume.poses.<pose>.seasons.<season> or costume.seasons.<season>.poses.<pose>)
// is drawn like the rest, and its cell is labelled "(own anchor)"; a pose named only there is added to the sheet.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const dir = resolve(args.find((a, i) => !a.startsWith('--') && !(i && args[i - 1].startsWith('--'))) || join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const app = JSON.parse(readFileSync(join(dir, 'app.json'), 'utf8'));
if (!app.costume) { console.error('costumes: app.json has no costume'); process.exit(1); }
const first = [].concat(app.costume)[0];
const pv = first.preview || {};
const scripts = pv.scripts || ['mascot.js'];
const expr = pv.svg || 'Mascot.svg(pose)';
const out = resolve(opt('out', join(dir, 'costumes.png')));
const size = +opt('size', 150);

// Every kit module first (core.js leads), so an app script that calls the kit at load time runs; no service worker here.
const kitScripts = ['core.js', ...readdirSync(join(dir, 'kit')).filter((f) => /^[\w-]+\.js$/.test(f) && f !== 'core.js' && f !== 'intro.js').sort()];
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path === '/__costumes.html') {
    res.writeHead(200, { 'content-type': TYPES['.html'] }).end(`<!doctype html><meta charset="utf-8"><body></body>
      <script>navigator.serviceWorker && Object.defineProperty(navigator, 'serviceWorker', { value: undefined });</script>
      ${kitScripts.map((s) => `<script src="kit/${s}"></script>`).join('')}${scripts.map((s) => `<script src="${s}"></script>`).join('')}`);
    return;
  }
  let body; try { body = await readFile(join(dir, path)); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1400, height: 900 } });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/__costumes.html?season=none`); // the app's own Kit.season.start must not dress the cells too
const info = await page.evaluate(({ costume, expr, poses, seasons, size, css }) => {
  // eslint-disable-next-line no-new-func
  const draw = new Function('pose', `return ${expr};`);
  const list = [].concat(costume);
  const obj = (o) => (o && typeof o === 'object' ? o : {});
  // The pose-and-season anchors (1.3.2), either way round: { pose: Set(seasons) }.
  const own = {};
  for (const c of list) {
    for (const [p, v] of Object.entries(obj(obj(c).poses))) for (const s of Object.keys(obj(obj(v).seasons))) (own[p] ||= new Set()).add(s);
    for (const [s, v] of Object.entries(obj(obj(c).seasons))) for (const p of Object.keys(obj(obj(v).poses))) (own[p] ||= new Set()).add(s);
  }
  const P = poses ? poses.split(',') : [...(list[0] || {}).preview?.poses || (window.Mascot?.POSES) || ['idle']];
  if (!poses) for (const p of Object.keys(own)) if (!P.includes(p)) P.push(p);
  const S = seasons ? seasons.split(',') : ['none', ...Kit.season.NAMES];
  const cell = (season, pose, dark) => {
    const box = document.createElement('div');
    box.style.cssText = `width:${size}px;padding:14px 10px 4px;background:${dark ? '#151530' : '#f4f6ff'};color:${dark ? '#eee' : '#222'};font:11px system-ui;text-align:center`;
    box.innerHTML = draw(pose);
    const svg = box.querySelector('svg');
    svg.style.cssText = `width:100%;height:auto;overflow:visible;display:block;${dark ? 'filter:drop-shadow(0 0 1.5px #c8d6ff)' : ''}`;
    if (season !== 'none') {
      const c0 = [].concat(costume)[0] || {};
      const m = String(svg.getAttribute('class') || '').match(new RegExp(c0.pose || '(?:^|\\s)pose-([\\w-]+)'));
      const { parts, hide } = Kit.season.place(season, costume, m ? m[1] : pose);
      for (const p of parts) ((p.into && svg.querySelector(p.into)) || svg).insertAdjacentHTML('beforeend', p.svg);
      for (const sel of hide) svg.querySelectorAll(sel).forEach((e) => e.setAttribute('visibility', 'hidden'));
    }
    box.insertAdjacentHTML('beforeend', `<div style="margin-top:6px">${season} · ${pose}${own[pose] && own[pose].has(season) ? ' (own anchor)' : ''}</div>`);
    return box;
  };
  const grid = document.createElement('div');
  grid.id = 'g';
  grid.style.cssText = `display:grid;grid-template-columns:repeat(${P.length * 2},${size + 20}px);gap:6px;padding:10px;width:max-content;background:#888`;
  for (const s of S) for (const dark of [false, true]) for (const p of P) grid.append(cell(s, p, dark));
  if (css) document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
  document.body.append(grid);
  return { poses: P, seasons: S };
}, { costume: app.costume, expr, poses: opt('poses'), seasons: opt('seasons'), size, css: pv.css || '' });
await page.waitForTimeout(200);
await page.locator('#g').screenshot({ path: out });
await browser.close();
server.close();
console.log(`${out}: ${info.seasons.length} seasons × ${info.poses.length} poses, light and dark`);
