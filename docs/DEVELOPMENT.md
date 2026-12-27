# Development

The app is plain HTML, CSS and JavaScript, with no build step and no dependencies. The tooling needs Node and Google Chrome.
The rules every RV Labs app follows are in [CONVENTIONS.md](CONVENTIONS.md), and the project rules in [CLAUDE.md](../CLAUDE.md).

## Structure
- `app.json`: what the app is; the generated places follow it (`node kit/tools/app-json.mjs`, [CONVENTIONS.md § 13](CONVENTIONS.md#13-appjson)).
- `kit/`: the RV Labs kit, the shared parts ([KIT.md](KIT.md)): intro, turn your phone, updates, install, languages, What's new, footer, backup, costumes, secrets.
- `index.html`, `style.css`: the shell and the lab-notebook look (tokens on `:root`, light and dark). `kit/intro.js` in `<head>` decides the intro.
- `app.js`: the core as `window.App` (storage, data, router, mascot lines), the hub, What's new and the changelog page, on the kit.
- `fx.js`: effects only (the intro, bursts, eyes that follow a tap). Nothing here changes data.
- `sound.js`: effects (Web Audio) and the mascot's voice (Web Speech), one mute.
- `mascot.js`: Pip as SVG, UMD, global `Mascot`.
- `lab.js`, `mix.js`, `data/mixes.json`: the example feature (the screen, its pure rules, its data).
- `data/lines.json`: the mascot's lines. `data/news.json`: What's new for players.
- `sw.js`, `manifest.webmanifest`, `icons/`: the installable app.
- `scripts/`: the checks and the image tools (below). `docs/`: these pages and the README images.

## Run locally
```bash
npm install   # once: playwright-core, for the scripts that use Chrome
npm start     # http://localhost:8770/  (python3 -m http.server 8770 works too)
```
Add `?intro` to the URL to see the intro again.

## Tests
```bash
npm test                         # all of the below
node kit/tools/check.mjs         # kit/ matches kit/MANIFEST.json (--write after changing the kit)
node kit/tools/app-json.mjs      # app.json and every place that repeats it (--write rewrites them)
node scripts/validate.mjs        # data, languages, spoken lines, version, service worker list, index.html tags
node scripts/test.mjs            # the pure logic (mix.js) and the mascot
node scripts/test-browser.mjs    # real Chrome: intro, languages, the lab, footer, updates, offline, costumes, backup, secrets, sizes
```
Screen sizes: phones are upright and the floor is 360×640 (CONVENTIONS § 10, the smallest supported screen). The browser
test checks every screen at 360×640, 390×844, 412×915 and 1280×720 (tablets and computers), light and dark, with text at 130 % on 360×640
and 160 % on 390×844, and that the main action shows without scrolling at 360×640. Nothing below the floor is tested. A phone on its side
(640×360, 844×390) sees only the kit's "turn your phone" screen, which has its own tests.
CI (`.github/workflows/test.yml`) runs the kit check and `npm test` on every push.

## Images
```bash
npm run icons    # icons/, the manifest's icon list and docs/mascot.svg from mascot.js, by the kit's recipe (kit/tools/icons.mjs)
npm run og       # icons/og.png, the link preview, from app.json (name, pitch, colors.og, colors.ogInk)
node kit/tools/costumes.mjs --out costumes.png   # the mascot in every seasonal costume and pose, light and dark
npm run shots    # docs/phones.png: screenshots at 390×844, framed (scripts/frame.mjs)
```

## Start a new app
See [NEW-APP.md](NEW-APP.md): `node scripts/new-app.mjs --id <repo> --name "<Name>" --mascot <Name>`.

## The kit in other apps
```bash
node scripts/sync.mjs ../padel-score          # copy kit/ into an app (only kit/; it says what is left to do)
node scripts/sync.mjs --check ../padel-score  # exit 1 when the app's kit differs from this one
node scripts/shelf.mjs ../padel-score ../gym-coach > projects.js   # the rvlabs.app shelf from the apps' app.json
```
How to adopt it, module by module: [KIT.md](KIT.md).

## Audit an app
```bash
node scripts/audit.mjs ../padel-score          # one line per check: PASS, FAIL or N/A, tagged safe or behaviour
node scripts/audit.mjs ../padel-score --json   # the same, for a script
```

## Move an app to its own address
```bash
node scripts/subdomain.mjs ../padel-score --dry-run   # what it would write and what depends on the old /padel-score/ path
node scripts/subdomain.mjs ../padel-score             # writes app.json, CNAME and every copy of the address; commit, release, push
node scripts/subdomain.mjs ../padel-score             # again: Pages domain, certificate, HTTPS, homepage, the live check
```
The rule and the one-time DNS facts: [CONVENTIONS.md § 2](CONVENTIONS.md#2-browser-facing-conventions).
