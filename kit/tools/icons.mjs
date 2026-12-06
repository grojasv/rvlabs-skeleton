// The app's icons and its portrait, drawn from the mascot the same way in every RV Labs app (docs/CONVENTIONS.md § 8 in the skeleton):
//   node kit/tools/icons.mjs [app folder] [--out <dir>] [--check]
// From the app's mascot.js (Mascot.head('idle'), Mascot.svg('cheer')) and app.json (colors.icon, colors.ink). An app whose mascot
// lives somewhere else calls makeIcons() from its own scripts/make-icons.mjs with the two SVG strings.
//   import { makeIcons, checkIcons, ICONS, DECO } from './icons.mjs'
// The recipe, decided on 2026-12-06 after a study of the eight apps on a phone's home screen:
// - One flat colour to every edge (app.json colors.icon). No rays, rings or scenery: at 48 px they compete with the face.
// - The mascot's real head, never a redrawn one, without its decoration (sparkles, steam, shadows: DECO below), and with its
//   outer outline made thicker in its own ink (colors.ink), so the silhouette still reads at 48 px.
// - Fitted by what is painted, not by the drawing's box: the longer side of the head is 85% of the ordinary tile
//   (icon.svg, favicon-32, icon-192, icon-512, apple-touch-icon); on the maskable tile (maskable-192, maskable-512) the head sits
//   inside a circle of 38.5% of the tile's width round the centre, just inside the 40% every launcher's mask keeps.
// - docs/mascot.svg, the whole mascot for the README and the rvlabs.app shelf, in one frame for every app (238 × 220, the feet
//   on the same line, the same height), so the mascots stand as a family when they are side by side.
// - The manifest lists exactly those files; this tool rewrites its "icons".
// Google Chrome (through playwright-core) measures the drawing and makes the PNGs. Look at the icons before committing them.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// What a mascot wears round it that is not the mascot: hidden in the icons, and not counted when the portrait is sized.
// A new mascot marks such parts with the class mascot-deco; the others are the names the first mascots already used.
export const DECO = ['.mascot-deco', '.mascot-shadow', '.mascot-spark', '.mascot-steam', '.mascot-confetti', '.mascot-dots', '.mascot-drop',
  '.mascot-glow', '.mascot-puffs', '.mascot-puff', '.mascot-zzz', '.mascot-mark', '.mascot-bubbles'];
export const TILE = 512;          // the icons are composed on a 512 canvas
export const FILL = 0.85;         // the head's longer side on an ordinary tile
export const SAFE = 0.385;        // the head's circle on a maskable tile (the mask keeps 0.40)
export const EDGE = 0.011;        // how much thicker the outer outline gets, as a share of the tile (about half a pixel at 48 px)
export const FRAME = { w: 238, h: 220, foot: 201, tall: 186, wide: 222, pad: 2 }; // the portrait: docs/mascot.svg
export const ICONS = [
  { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
  { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
];

// ---------- measuring what is painted ----------
// Draws an SVG in the middle of a canvas twice its size (so paint outside its viewBox counts too) and returns, in units of the
// drawing's own square (0 to 1 across it): the box of the pixels at least half opaque, and the smallest circle round them.
async function measure(page, svg, hide) {
  const art = hide ? svg.replace(/^(<svg[^>]*>)/, `$1<style>${hide}{display:none!important}</style>`) : svg;
  return page.evaluate(async (src) => {
    const S = 480, M = S * 2;
    const img = new Image();
    const sized = src.replace(/^<svg /, `<svg overflow="visible" x="${S / 2}" y="${S / 2}" width="${S}" height="${S}" `);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${M}" height="${M}" viewBox="0 0 ${M} ${M}">${sized}</svg>`)}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = M;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, M, M).data;
    let x0 = M, y0 = M, x1 = -1, y1 = -1;
    const edge = [];
    const on = (x, y) => x >= 0 && y >= 0 && x < M && y < M && d[(y * M + x) * 4 + 3] >= 128;
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      if (!on(x, y)) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) edge.push([x, y]);
    }
    if (x1 < 0) return null;
    // The smallest circle round the outline: start in the middle of the box and keep stepping towards the farthest point.
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = 0;
    for (let i = 1; i <= 400; i++) {
      let far = null, best = -1;
      for (const p of edge) { const q = (p[0] - cx) ** 2 + (p[1] - cy) ** 2; if (q > best) { best = q; far = p; } }
      r = Math.sqrt(best);
      cx += (far[0] - cx) / (i + 1); cy += (far[1] - cy) / (i + 1);
    }
    r = 0;
    for (const p of edge) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy));
    const u = (v) => (v - S / 2) / S;
    return { x0: u(x0), y0: u(y0), x1: u(x1 + 1), y1: u(y1 + 1), cx: u(cx + 0.5), cy: u(cy + 0.5), r: (r + 0.5) / S };
  }, art);
}

const n = (v) => Number(v.toFixed(2));
const place = (svg, x, y, s, extra = '') => svg.replace(/^<svg /, `<svg x="${n(x)}" y="${n(y)}" width="${n(s)}" height="${n(s)}" overflow="visible" ${extra}`);
const ids = (svg, tag) => svg.replace(/\bid="([^"]+)"/g, `id="$1-${tag}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${tag})`).replace(/href="#([^"]+)"/g, `href="#$1-${tag}"`);

// One tile: the flat colour, then the head with its thicker outline. `fit` says where the head's square goes.
// The outline: the head's shape blurred and cut off hard, which grows it evenly all round, filled with the ink, under the head.
function tile({ head, bg, ink, hide, fit }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE} ${TILE}" width="${TILE}" height="${TILE}">
<style>${hide}{display:none!important}</style>
<defs><filter id="edge" filterUnits="userSpaceOnUse" x="0" y="0" width="${TILE}" height="${TILE}" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="${n((TILE * EDGE) / 1.2)}"/>
<feComponentTransfer result="grown"><feFuncA type="linear" slope="14" intercept="-1.1"/></feComponentTransfer>
<feFlood flood-color="${ink}"/><feComposite in2="grown" operator="in"/>
<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect width="${TILE}" height="${TILE}" fill="${bg}"/>
<g filter="url(#edge)">${place(head, fit.x, fit.y, fit.s)}</g>
</svg>
`;
}

// The whole mascot in the shared frame: the figure (without its decoration) FRAME.tall high or FRAME.wide wide, whichever comes
// first, centred, its lowest paint on FRAME.foot; then smaller, or a little higher, until the decoration fits the frame too.
function portrait(whole, fig, all) {
  const F = FRAME;
  let s = Math.min(F.tall / (fig.y1 - fig.y0), F.wide / (fig.x1 - fig.x0));
  let x = 0, y = 0;
  for (let i = 0; i < 60; i++) {
    x = F.w / 2 - ((fig.x0 + fig.x1) / 2) * s;
    y = F.foot - fig.y1 * s;
    const over = y + all.y1 * s - (F.h - F.pad);
    if (over > 0) y -= Math.min(over, 6);
    if (y + all.y0 * s >= F.pad && x + all.x0 * s >= F.pad && x + all.x1 * s <= F.w - F.pad && y + all.y1 * s <= F.h - F.pad) break;
    s *= 0.985;
  }
  const label = (whole.match(/aria-label="([^"]*)"/) || [])[1];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${F.w} ${F.h}" width="${F.w}" height="${F.h}"${label ? ` role="img" aria-label="${label}"` : ''}>
${place(whole, x, y, s)}
</svg>
`;
}

// head, whole: standalone SVG strings (the mascot's head on a square viewBox, and the whole mascot). bg, ink: #rrggbb.
// deco: more selectors to treat as decoration. out: where icons/ and docs/ go (default: the app). manifest: rewrite its icons.
export async function makeIcons({ root, out = root, head, whole, bg, ink = '#1c1830', deco = [], manifest = true, log = console.log }) {
  const hide = [...DECO, ...deco].join(',');
  const { chromium } = await import('playwright-core').catch(() => { throw new Error('playwright-core is missing: run `npm install` first'); });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const h = await measure(page, head, hide);
    if (!h) throw new Error('the head draws nothing');
    const fig = await measure(page, whole, hide), all = await measure(page, whole, null);
    await page.close();
    const grow = TILE * EDGE; // the thicker outline counts as part of the head
    const sFull = (TILE * FILL - 2 * grow) / Math.max(h.x1 - h.x0, h.y1 - h.y0);
    const full = tile({ head: ids(head, 'i'), bg, ink, hide, fit: { s: sFull, x: TILE / 2 - ((h.x0 + h.x1) / 2) * sFull, y: TILE / 2 - ((h.y0 + h.y1) / 2) * sFull } });
    const sMask = (TILE * SAFE - grow) / h.r;
    const mask = tile({ head: ids(head, 'i'), bg, ink, hide, fit: { s: sMask, x: TILE / 2 - h.cx * sMask, y: TILE / 2 - h.cy * sMask } });
    const at = (dir, name) => { mkdirSync(join(out, dir), { recursive: true }); return join(out, dir, name); };
    writeFileSync(at('icons', 'icon.svg'), full);
    writeFileSync(at('docs', 'mascot.svg'), portrait(whole, fig, all));
    log('icons/icon.svg\ndocs/mascot.svg');
    for (const [svg, size, name] of [[full, 32, 'favicon-32.png'], [full, 180, 'apple-touch-icon.png'], [full, 192, 'icon-192.png'], [full, 512, 'icon-512.png'],
      [mask, 192, 'maskable-192.png'], [mask, 512, 'maskable-512.png']]) {
      const p = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
      await p.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
      await p.screenshot({ path: at('icons', name) });
      await p.close();
      log(`icons/${name} ${size}`);
    }
    const mf = join(root, 'manifest.webmanifest');
    if (manifest && out === root && existsSync(mf)) {
      const before = readFileSync(mf, 'utf8'), m = JSON.parse(before);
      m.icons = ICONS;
      const after = `${JSON.stringify(m, null, 2).replace(/\{\n\s+("src"[^}]*?)\n\s+\}/g, (x) => x.replace(/\n\s+/g, ' '))}\n`;
      if (after !== before) { writeFileSync(mf, after); log('manifest.webmanifest: icons'); }
    }
    return { head: h, figure: fig };
  } finally { await browser.close(); }
}

// What must be true of an app's icons without drawing them again: the files, the manifest's list, the flat colour.
export function checkIcons(root) {
  const bad = [];
  for (const f of ['icons/icon.svg', 'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'docs/mascot.svg', ...ICONS.map((i) => i.src)]) if (!existsSync(join(root, f))) bad.push(`${f} is missing (npm run icons)`);
  try {
    const m = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
    if (JSON.stringify(m.icons) !== JSON.stringify(ICONS)) bad.push('manifest: "icons" is not the list kit/tools/icons.mjs writes (npm run icons)');
  } catch { bad.push('manifest.webmanifest: missing or not JSON'); }
  const svg = existsSync(join(root, 'icons/icon.svg')) ? readFileSync(join(root, 'icons/icon.svg'), 'utf8') : '';
  if (svg && !svg.includes('<filter id="edge"')) bad.push('icons/icon.svg was not made by kit/tools/icons.mjs (npm run icons)');
  const doc = existsSync(join(root, 'docs/mascot.svg')) ? readFileSync(join(root, 'docs/mascot.svg'), 'utf8') : '';
  if (doc && !doc.includes(`viewBox="0 0 ${FRAME.w} ${FRAME.h}"`)) bad.push(`docs/mascot.svg is not in the shared ${FRAME.w} × ${FRAME.h} frame (npm run icons)`);
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const o = args.indexOf('--out');
  const root = resolve(args.find((a, i) => !a.startsWith('--') && i !== o + 1) || join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  if (args.includes('--check')) {
    const bad = checkIcons(root);
    if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
    console.log('icons: ok');
  } else {
    const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
    const Mascot = createRequire(import.meta.url)(join(root, 'mascot.js'));
    await makeIcons({ root, out: o >= 0 ? resolve(args[o + 1]) : root, head: Mascot.head('idle'), whole: Mascot.svg('cheer'), bg: app.colors.icon || app.colors.theme, ink: app.colors.ink });
  }
}
