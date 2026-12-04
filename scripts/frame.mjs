// Frames phone screenshots for the README, the same look in every RV Labs app (transparent background).
//   node scripts/frame.mjs <out.png> <portrait.png> <portrait.png> [portrait.png]   two or three portrait phones
//   node scripts/frame.mjs --landscape <out.png> <portrait.png> <landscape.png>     one portrait, one landscape
//   import { frame } from './frame.mjs'                                           (scripts/shots.mjs uses it)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const uri = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;

// shots: [{ file, landscape }]. Each phone is drawn at 292 × 632 (or 632 × 292) and saved at 2×.
export async function frame(out, shots) {
  const html = `<!doctype html><style>
html,body{margin:0;background:transparent}
#s{display:inline-flex;align-items:flex-end;gap:36px;padding:24px 24px 34px}
.ph{background:#12141c;border-radius:46px;padding:11px;box-shadow:0 0 0 2px #3a3f50 inset,0 18px 28px rgba(0,0,0,.28);position:relative}
.ph img{display:block;border-radius:36px;width:292px;height:632px}
.ph.l img{width:632px;height:292px}
.ph:after{content:"";position:absolute;background:#12141c;border-radius:20px;width:84px;height:22px;top:20px;left:50%;margin-left:-42px}
.ph.l:after{width:22px;height:84px;left:20px;top:50%;margin:-42px 0 0}
.ph.l{margin-bottom:40px}
</style><div id="s">${shots.map((s) => `<div class="ph${s.landscape ? ' l' : ''}"><img src="${uri(s.file)}"></div>`).join('')}</div>`;
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await (await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1600, height: 800 } })).newPage();
  await page.setContent(html); await page.waitForTimeout(300);
  await page.locator('#s').screenshot({ path: out, omitBackground: true });
  await browser.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), landscape = args[0] === '--landscape';
  const [out, ...files] = landscape ? args.slice(1) : args;
  if (!out || files.length < 2) { console.error('usage: node scripts/frame.mjs [--landscape] <out.png> <shot.png> <shot.png> [shot.png]'); process.exit(1); }
  await frame(out, files.map((file, i) => ({ file, landscape: landscape && i === 1 })));
  console.log(out);
}
