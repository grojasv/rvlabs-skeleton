// Builds the app icons and the README mascot from mascot.js: node scripts/make-icons.mjs [--svg-only]
// Writes icons/icon.svg (the favicon), icons/favicon-32.png, icon-192.png, icon-512.png, apple-touch-icon.png (180, opaque),
// icons/maskable-512.png (the flask inside the maskable safe circle) and docs/mascot.svg (the whole mascot, for the README).
// The background is app.json colors.icon (default colors.theme). The PNGs are drawn by Google Chrome through playwright-core.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Mascot = require(join(root, 'mascot.js'));
const app = existsSync(join(root, 'app.json')) ? JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) : null;
const ICON_BG = app ? app.colors.icon || app.colors.theme : '#0000a8', RING = '#fefe54', INK = '#14124a';
// The rays are the background mixed with a little white, so they follow any background colour.
const RAYS = `#${[1, 3, 5].map((i) => Math.round(parseInt(ICON_BG.slice(i, i + 2), 16) * 0.86 + 255 * 0.14).toString(16).padStart(2, '0')).join('')}`;
mkdirSync(join(root, 'icons'), { recursive: true });
mkdirSync(join(root, 'docs'), { recursive: true });

// Rays around the centre, a ring, and the mascot's head. `head` is its size in px on the 512 canvas:
// 450 fills the icon (readable at 16 px); 330 keeps it inside the maskable safe circle (radius 205).
function icon(head) {
  let rays = '';
  for (let i = 0; i < 24; i += 2) {
    const p = (a) => `${(256 + 400 * Math.cos(a)).toFixed(1)},${(256 + 400 * Math.sin(a)).toFixed(1)}`;
    rays += `<polygon points="256,256 ${p((i * Math.PI) / 12)} ${p(((i + 1) * Math.PI) / 12)}" fill="${RAYS}"/>`;
  }
  const r = head * 0.42;
  const svg = Mascot.head('idle').replace('<svg ', `<svg x="${256 - head / 2}" y="${256 - head / 2}" width="${head}" height="${head}" `);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<rect width="512" height="512" fill="${ICON_BG}"/>
${rays}
<circle cx="256" cy="${256 + head * 0.08}" r="${r.toFixed(0)}" fill="${RING}" stroke="${INK}" stroke-width="${Math.max(4, head / 60).toFixed(0)}"/>
${svg}
</svg>
`;
}

const favicon = icon(470), maskable = icon(330);
writeFileSync(join(root, 'icons', 'icon.svg'), favicon);
writeFileSync(join(root, 'docs', 'mascot.svg'), Mascot.svg('cheer') + '\n');
console.log('icons/icon.svg\ndocs/mascot.svg');
if (process.argv.includes('--svg-only')) process.exit(0);

const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ channel: 'chrome' });
async function png(svg, size, name) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: join(root, 'icons', name) });
  await page.close();
  console.log(`icons/${name} ${size}`);
}
await png(favicon, 32, 'favicon-32.png');
await png(favicon, 180, 'apple-touch-icon.png');
await png(favicon, 192, 'icon-192.png');
await png(favicon, 512, 'icon-512.png');
await png(maskable, 512, 'maskable-512.png');
await browser.close();
