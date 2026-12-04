# Development

The app is plain HTML, CSS and JavaScript, with no build step and no dependencies. The tooling needs Node and Google Chrome.
The rules every RV Labs app follows are in [CONVENTIONS.md](CONVENTIONS.md), and the project rules in [CLAUDE.md](../CLAUDE.md).

## Structure
- `index.html`, `style.css`: the shell and the lab-notebook look (tokens on `:root`, light and dark). The `<head>` script decides the intro.
- `app.js`: the core as `window.App` (storage, languages, data, router, mascot lines, footer, install, updates), the hub, What's new and the changelog page.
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
node scripts/validate.mjs        # data, languages, spoken lines, version, service worker list, index.html tags
node scripts/test.mjs            # the pure logic (mix.js) and the mascot
node scripts/test-browser.mjs    # real Chrome: intro, languages, the lab, footer, updates, offline, sizes in light and dark
```

## Images
```bash
npm run icons    # icons/ and docs/mascot.svg from mascot.js (--svg-only skips the PNGs)
npm run og       # icons/og.png, the link preview, from <title> and og:description
npm run shots    # docs/phones.png: screenshots at 390×844, framed (scripts/frame.mjs)
```

## Start a new app
See [NEW-APP.md](NEW-APP.md): `node scripts/new-app.mjs --id <repo> --name "<Name>" --mascot <Name>`.

## Audit an app
```bash
node scripts/audit.mjs ../padel-score          # one line per check: PASS, FAIL or N/A, tagged safe or behaviour
node scripts/audit.mjs ../padel-score --json   # the same, for a script
```
