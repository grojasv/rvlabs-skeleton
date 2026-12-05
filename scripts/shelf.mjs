// Prints the rvlabs.app shelf (the website's projects.js) from the apps' app.json files:
//   node scripts/shelf.mjs <app folder or live URL>… > projects.js
// Each argument is an app folder (reads <folder>/app.json) or a live URL (fetches <url>app.json). The order of the arguments
// is the order on the shelf. Apps with shelf.hidden are left out (the skeleton is). Fields: id, name, host, blurb, color,
// langs, wide (see docs/CONVENTIONS.md § 13). The website keeps its own mascots and screenshots: copy those by hand.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { problems, shelf } from '../kit/tools/app-json.mjs';

const args = process.argv.slice(2);
if (!args.length) { console.error('usage: node scripts/shelf.mjs <app folder or URL>… > projects.js'); process.exit(2); }

const load = async (a) => {
  if (/^https?:/.test(a)) {
    const r = await fetch(new URL('app.json', a.endsWith('/') ? a : `${a}/`), { cache: 'no-store' });
    if (!r.ok) throw new Error(`${a}: app.json ${r.status}`);
    return r.json();
  }
  const f = join(a, 'app.json');
  if (!existsSync(f)) throw new Error(`${a}: no app.json`);
  return JSON.parse(readFileSync(f, 'utf8'));
};

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const out = [];
let failed = false;
for (const a of args) {
  try {
    const j = await load(a);
    const bad = problems(j);
    if (bad.length) throw new Error(`${a}: ${bad.join('; ')}`);
    if (j.shelf?.hidden) { console.error(`${j.id}: hidden from the shelf, left out`); continue; }
    const s = shelf(j);
    out.push(['  {', ...Object.entries(s).map(([k, v]) => `    ${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : q(v)},`), '  },'].join('\n'));
  } catch (e) { console.error(e.message); failed = true; }
}
if (failed) process.exit(1);
console.log(`// The projects on the shelf. To add one: a new entry here, its mascot in assets/mascots/<id>.svg
// and two screenshots in assets/shots/<id>-1.jpg and <id>-2.jpg.
// Made by node scripts/shelf.mjs in rvlabs-skeleton from each app's app.json.
window.RV_PROJECTS = [
${out.join('\n')}
];`);
