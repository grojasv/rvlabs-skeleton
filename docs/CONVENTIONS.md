# RV Labs app conventions

Every RV Labs app (padel-score, gym-coach, heladero-loco, laboratorio-mellis, economics-game and every new one) follows
this page. The skeleton is the reference: it does everything written here, and `scripts/audit.mjs` checks any app against it.

This page replaces `docs/APP-CONVENTIONS.md` in rvlabs-website. The image scripts that lived there (`og.mjs`,
`frame.mjs`, `frame-portrait.mjs`, `shots-example.mjs`) are now `scripts/og.mjs`, `scripts/frame.mjs` and `scripts/shots.mjs` here.

## 1. README
Reference: this repo's README. Same shape, same order, same HTML snippets:
1. Centered mascot: `docs/mascot.svg`, made by `scripts/make-icons.mjs`. It must show on GitHub through `<img>`: no external CSS, no scripts.
2. Centered `<h1>` with the name, a one-line pitch, then `▶ Play · ES · CA · EN · installs on your phone` (only the languages the app has, in the app's order).
3. `docs/phones.png` from `npm run shots`: real screenshots at 390×844 (deviceScaleFactor 3), English UI, light theme, from a local copy.
   Two or three of the best screens, the mascot in at least one. Look at the PNGs before you commit them.
4. `## What it does`: three to five bullets, one line each, bold lead-in. Check every claim against the code.
5. `## Run it locally`: one code block.
6. `## More`: links to the docs pages, SPEC.md and CHANGELOG.md. Everything long or technical goes to `docs/`, mostly `docs/DEVELOPMENT.md`.
7. Footer: `<p align="center"><sub>Part of <a href="https://rvlabs.app/">RV Labs</a>: small apps with big mascots.</sub></p>`

No emoji in headings, no badges. Plain words, short sentences.

## 2. Browser-facing conventions
All in `index.html`, the manifest and `icons/`. `scripts/validate.mjs` checks each one.
- `<html lang>`: the default language. `viewport` with `viewport-fit=cover`, so the safe areas work.
- `<title>`: `Name · Mascot` when the mascot has a name (`Padel Score · Bolo`).
- `<meta name="description">`: one sentence in the default language, the same as the manifest's description.
- Favicon: `icons/icon.svg` with the mascot's head, `<link rel="icon" href="icons/icon.svg" type="image/svg+xml">`, plus a PNG fallback
  (`icons/favicon-32.png`) and `apple-touch-icon.png`. All made by `scripts/make-icons.mjs`: never edit them by hand.
- `theme-color`: a light and a dark value, each with its `media` query.
- Link preview: `icons/og.png` (1200×630) from `scripts/og.mjs`, plus `og:type`, `og:url`, `og:title` (the same as `<title>`), `og:description`
  (English), `og:image` (absolute: `https://grojasv.github.io/<repo>/icons/og.png`), `og:image:width`, `og:image:height` and
  `twitter:card` = `summary_large_image`. When the card changes, add or bump `?v=2` on `og:image`, so chat apps fetch it again.
- Manifest: `name`, `short_name`, `description`, `start_url` and `scope` `./`, `display: standalone`, colours, a 192 and a 512 icon, a maskable icon.
- Relative paths only: the app lives at `https://grojasv.github.io/<repo>/`.
- Footer: a small, quiet `RV Labs` link to https://rvlabs.app/ next to the version line. It never competes with the app.

## 3. Mascot intro
- Plays once per app open (`sessionStorage` key `<repo>.intro`), on the hub only (no hash, or `#/`).
- The mascot drops in, the app name pops in letter by letter, then the hub rises into place. About 2 seconds.
- A tap anywhere skips it. Afterwards the layer is removed, so it never blocks the app.
- It never plays with `prefers-reduced-motion: reduce`, or with the app's own calm setting when it has one.
- `?intro` in the URL forces it, for testing and screenshots. Reduced motion still wins.
- It is decided **before the first paint**, so the hub never flashes first: a small inline script in `<head>` adds `intro` to `<html>`,
  CSS hides everything but the intro layer while that class is on, and a 3.5 s safety timer removes it whatever happens.
  `fx.js` builds the layer and plays it.

## 4. The shell
One core object on `window` (`App`, in `app.js`) and one file per feature screen. A feature registers itself:

```js
App.routes.lab = { render(arg) { App.view.innerHTML = '…'; }, tab: 'lab' }; // #/lab, #/lab/arg
App.acts.mix = (el, event) => { … };                // any tap on [data-act="mix"]
App.tabs.push({ id: 'lab', hash: '#/lab', icon: '🧪', label: 'tabLab' }); // bottom nav, shown from 2 tabs
App.homeCards.push(() => '<a class="card" …>');    // a card on the hub
App.need('mixes', { results: [] });                 // data/mixes.json, loaded before the first render
Object.assign(App.T, { tabLab: { es: 'Laboratorio', ca: 'Laboratori', en: 'Lab' } });
```

What every app has:
- **Languages:** ES, CA, EN. The saved choice, else the phone's language, else ES. `App.t('key')` or `App.t({ es, ca, en })`, with `{x}` placeholders.
- **The mascot talks:** `App.say('key', vars)` picks a random line from `data/lines.json` (never the same twice in a row), shows it in the hub's
  bubble or in a toast with the mascot's head, and speaks it unless muted.
- **Sound:** `sound.js`, Web Audio effects with no files and Web Speech for the voice. **One mute** for both, in the top bar.
- **Install:** a button in the footer. Where the browser cannot prompt, it shows how to do it by hand (iPhone and other browsers).
- **Footer:** `Name vX.Y.Z · What's new` and the quiet `RV Labs` link. A red dot when there is news the player has not seen.
- **What's new** (`#/news`, from `data/news.json`): short, for players, ES/CA/EN. Below it, the technical `CHANGELOG.md` rendered in the app (`#/changelog`).
- **Toast** at the bottom, **bottom nav** from two tabs, **light and dark** themes from `prefers-color-scheme` (tokens on `:root`).
- **Safe areas** (`env(safe-area-inset-*)`), **reduced motion** (every animation off), **fluid sizes** (`clamp()`, `dvh`), and a
  **compact layout** under `@media (max-height: 700px)`: an iPhone SE as an installed app is 667 px tall or less.
- **Effects** live in `fx.js` and never change data. `App.calm()` says whether motion is reduced.

## 5. Storage
- Everything in `localStorage` is under one prefix: the repo name (`rvlabs-skeleton.lang`, `rvlabs-skeleton.found`). Use `App.store.get/set/del`.
- The intro key is `<repo>.intro` in `sessionStorage`. The cache is `<repo>-<version>`. One name for all three.
- An older app that already keeps data under another prefix sets `STORE` in `app.js` to it, and keeps it: moving players' data needs a migration.
- Every read and write sits in `try`: private mode can throw. Values are JSON.

## 6. Versions, releases and updates
- One version: `VERSION` in `app.js` = the newest `## [x.y.z] - YYYY-MM-DD` in `CHANGELOG.md` = the cache name `<repo>-x.y.z` in `sw.js`.
  `validate.mjs` checks it. New feature = minor, fix or content tweak = patch.
- `CHANGELOG.md`: [Keep a Changelog](https://keepachangelog.com/), updated in the same commit as the change. `data/news.json` gets a line only when a player would notice.
- The service worker is network-first with `cache: 'no-cache'` (GitHub Pages sends `max-age=600`), so a release is never hidden behind a cache.
  The cache is only the offline fallback, and `index.html` answers any page offline. `SHELL` lists every file the app needs offline.
- Updates: the app checks for a new worker whenever it comes back to the screen (`visibilitychange` → `reg.update()`). When a new version takes over
  (`controllerchange`), the page reloads once, but never while a feature says it is busy (`App.busy(true)` … `App.busy(false)`).
  The first install is not a reason to reload; a release during that first session is. After an update the mascot says which version is running.

## 7. Content rules
- **ES is the source language.** CA (natural Catalan) and EN are translations. Every user-facing string has all three.
- Spoken lines are short: 12 words at most, no emoji, no symbols, no digits (spell numbers out). The same number of lines in each language.
- Content items get a stable number `n` that is never reused or renumbered.

## 8. The mascot
- `mascot.js`, UMD, global `Mascot` whatever its name: `Mascot.svg(pose)` (the whole mascot), `Mascot.head(pose)` (square, for icons and toasts),
  `Mascot.POSES`, `Mascot.NAME`. At least `idle` and `cheer`. Inline SVG, no external assets, no text.
- Parts carry classes so the app can animate them: `mascot-body`, `mascot-eyes` (blink), `mascot-pupils` (look at a tap), `mascot-mouth` (talk).
- Clip paths and gradients get unique ids: several mascots can share one page.
- On a dark background the outline disappears: the app adds a light halo (`--halo`).

## 9. Tests and checks
`npm test` runs, in order:
- `scripts/validate.mjs`: data, all three languages (data and the `{ es, ca, en }` strings in the scripts), spoken-line rules, one version and one id,
  every `SHELL` file exists, every file `index.html` loads is in `SHELL`, the tags in section 2, `og.png` is 1200×630.
- `scripts/test.mjs`: the pure logic. Pure files are UMD with no DOM (like `mix.js`), so Node requires them as they are. Every rule change gets a test.
- `scripts/test-browser.mjs`: real Chrome. The intro (plays, never flashes the hub, a tap skips it, no replay on reload, `?intro`, reduced motion, not on a deep link),
  the language switch, each feature, the footer, What's new, mute, install help, the update flow with a real service worker, offline, and
  nothing cut off at the sizes below in light and dark. Any page error or console error fails it.

`scripts/audit.mjs <path>` checks any app against this page. Each check is `safe` (a tag, a file, a version, a doc: fixing it changes nothing a player sees)
or `behaviour` (it changes what the player sees or how the app acts: fix it on purpose and test it in the browser).

## 10. Sizes to check
After any UI change: 320×568 and 390×844, light and dark. A landscape screen (a scoreboard) also 568×320 and 844×390.
The main action is on screen without scrolling. No horizontal scroll at 320 px.

## 11. Tooling
Node and Google Chrome only. Scripts that need a browser use `playwright-core` with `chromium.launch({ channel: 'chrome' })` (a dev dependency;
the app has none). No `uv`, no Python tools, no bundled Chromium. `npm start` serves the app; `python3 -m http.server` works too.
Commits use the GitHub noreply email in the repo-local git config, never a work address.

## 12. Choices where the apps disagreed

| Topic | What the apps did | The standard | Why |
|---|---|---|---|
| Core object | `HL`, `Eco`, `Mellis`, closures with no global | `window.App` with `routes`, `acts`, `tabs`, `homeCards`, `need`, `T` | A feature file can move between apps unchanged. The shape is heladero-loco's. |
| Mascot global | `Bolo`, `Titan`, `Heladero`; inside `shared/app.js` in the hubs | `mascot.js`, global `Mascot` | The scripts reuse the file; renaming the mascot never touches code. |
| Storage prefix | the repo name (padel-score, gym-coach); a short name (`heladero.`, `eco.`, `mellis.`) | the repo name, with `STORE` for an older app | One name for storage, the intro key and the cache. |
| Cache name | `padel-score-<version>`; a counter bumped by hand (`gym-coach-v6`, `eco-v11`, `mellis-v48`) | `<repo>-<version>` | Every release changes `sw.js`, and a script can check it. |
| Service worker | network-first (padel, gym, heladero); network-first with a 3 s timeout and cache-first images (eco, mellis) | network-first, `no-cache`, offline fallback | Simplest, and a release is never hidden. An app for slow networks can add the timeout. |
| Updates | check on return and reload once, waiting while busy (padel, eco, mellis); none (gym, heladero) | padel's and eco's, with `App.busy()` | An installed app resumed from the background otherwise runs old code for days. |
| First install | `const hadController` skips every later change too (padel, eco, mellis) | skip only the first claim | A release that comes out during the first session must reload too. |
| Intro start | after the data loads (padel), at script end (gym, heladero), a script at the top of `<body>` (eco), a `<head>` script (mellis) | mellis's `<head>` script, with a layer built by `fx.js` | Decided before the first paint, so the hub never flashes. A layer is easy to remove and cannot block taps. |
| `?intro` and reduced motion | `?intro` wins (heladero, mellis); reduced motion wins (padel, eco) | reduced motion wins | It is an accessibility setting. Tests force motion on instead. |
| Changelog in the app | rendered in the app (heladero); a GitHub link (eco); none (mellis) | rendered in the app at `#/changelog` | It works offline and stays in the app. |
| What's new | `news.js` (eco, mellis); none (padel, gym, heladero) | `data/news.json` | JSON is checked by `validate.mjs` without running the app. |
| Changelog headings | `## [x] - date` (padel); `## [x] — date` (gym, heladero) | `## [x.y.z] - YYYY-MM-DD` | Keep a Changelog's own form, and one form to check. |
| Install help | one generic line (heladero, padel, gym); iPhone only (eco); none (mellis) | iPhone text on iPhone, menu text elsewhere | Each player sees the steps for their phone. |
| Short screens | `max-height: 700px` (gym); 700–760 px (mellis); none (padel, heladero, eco) | `@media (max-height: 700px)` | An iPhone SE as an installed app has 667 px or less. |
| PNG favicon | `icon-192.png` (padel, heladero); `favicon-32.png` (eco, mellis); none (gym) | `favicon-32.png` | Small and sharp in a tab. |
| Maskable icon | `icon-512.png` reused (padel, gym, heladero); its own file (eco, mellis) | its own `maskable-512.png` | The favicon can fill its tile and the maskable one stays in the safe circle. |
| Icon rasterizer | uv and resvg-py (padel, gym, heladero); by hand (eco, mellis) | Chrome through playwright-core | Node and Chrome only. |
| Browser test | `playwright` with its own Chromium (padel); none (others) | `playwright-core` with Chrome | No browser download; the same Chrome as the other scripts. |
| Fonts | Google Fonts in every app | system fonts in the skeleton | The first paint needs no third party. `sw.js` still caches Google Fonts for an app that adds one. |
| Local run | `python3 -m http.server <port>` | `npm start` (Node), Python still works | Node is already needed for the scripts. |
| Spoken lines | 12 words and no emoji (padel, heladero); also no symbols (gym) | 12 words, no emoji, no symbols or digits | Text-to-speech reads them badly. |
