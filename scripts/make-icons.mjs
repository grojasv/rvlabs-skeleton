// Draws the app's icons and its portrait from mascot.js: npm run icons (node scripts/make-icons.mjs [--out <dir>])
// The recipe is the kit's, the same for every RV Labs app (kit/tools/icons.mjs; docs/CONVENTIONS.md § 8 in the skeleton): the mascot's
// real head, big, on one flat colour (app.json colors.icon), with a thicker outline in its ink (colors.ink) and without its
// decoration; a maskable set fitted inside the safe circle; docs/mascot.svg, the whole mascot in the frame all the apps share.
// It writes icons/icon.svg, favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png, maskable-192.png, maskable-512.png and
// docs/mascot.svg, and the manifest's icon list. Google Chrome draws them (playwright-core). Look at them before committing.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeIcons } from '../kit/tools/icons.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const Mascot = createRequire(import.meta.url)(join(root, 'mascot.js'));
const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const o = process.argv.indexOf('--out');
await makeIcons({
  root, out: o > 0 ? resolve(process.argv[o + 1]) : root,
  head: Mascot.head('idle'),  // the pose the icon shows
  whole: Mascot.svg('cheer'), // the pose the README and the rvlabs.app shelf show
  bg: app.colors.icon || app.colors.theme, ink: app.colors.ink,
});
