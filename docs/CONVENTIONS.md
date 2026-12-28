# RV Labs app conventions

Every RV Labs app (padel-score, gym-coach, heladero-loco, laboratorio-mellis, economics-game and every new one) follows
this page. The skeleton is the reference: it does everything written here, and `scripts/audit.mjs` checks any app against it.
The shared parts are the **RV Labs kit** (`kit/`, [KIT.md](KIT.md)): an app vendors it with `scripts/sync.mjs` and never edits it.
What the app is (id, names, colours, URLs) lives in one file, `app.json` (section 13).

This page replaces `docs/APP-CONVENTIONS.md` in rvlabs-website. The image scripts that lived there (`og.mjs`,
`frame.mjs`, `frame-portrait.mjs`, `shots-example.mjs`) are now `scripts/og.mjs`, `scripts/frame.mjs` and `scripts/shots.mjs` here.

## 1. README
Reference: this repo's README. Same shape, same order, same HTML snippets:
1. Centered mascot: `docs/mascot.svg`, made by `npm run icons` in the frame all the apps share (section 8). It must show on GitHub through `<img>`: no external CSS, no scripts.
2. Centered `<h1>` with the name, a one-line pitch, then `▶ Play · CA · ES · EN · installs on your phone` (only the languages the app has, always in the order CA, ES, EN, like the switch).
3. `docs/phones.png` from `npm run shots`: real screenshots at 390×844 (deviceScaleFactor 3), English UI, light theme, from a local copy.
   Two or three of the best screens, the mascot in at least one. Look at the PNGs before you commit them.
4. `## What it does`: three to five bullets, one line each, bold lead-in. Check every claim against the code.
5. `## Run it locally`: one code block.
6. `## More`: links to the docs pages, SPEC.md and CHANGELOG.md. Everything long or technical goes to `docs/`, mostly `docs/DEVELOPMENT.md`.
7. Footer: `<p align="center"><sub>Part of <a href="https://rvlabs.app/">RV Labs</a>: small apps with big mascots.</sub></p>`

No emoji in headings, no badges. Plain words, short sentences.

## 2. Browser-facing conventions
All in `index.html`, the manifest and `icons/`. `scripts/validate.mjs` checks each one.
- `<html lang>`: the content's source language (`app.json` `lang`): what the page says before the script runs; `Kit.i18n` then sets it to the player's language. `viewport` with `viewport-fit=cover`, so the safe areas work.
- `<title>`: `Name · Mascot` when the mascot has a name (`Padel Score · Bolo`). A title without the mascot on purpose goes in `app.json` `title` (the audit accepts it then).
- `<meta name="description">`: one sentence in the default language, the same as the manifest's description.
- Favicon: `icons/icon.svg` with the mascot's head, `<link rel="icon" href="icons/icon.svg" type="image/svg+xml">`, plus a PNG fallback
  (`icons/favicon-32.png`) and `apple-touch-icon.png`. All made by `npm run icons` (`scripts/make-icons.mjs`, which calls the kit's
  `kit/tools/icons.mjs`: section 8, "The icon"): never edit them by hand.
- The name under the icon: `<meta name="apple-mobile-web-app-title">` and the manifest's `short_name`, both `app.json` `short`: one
  short word (section 8, "The name under the icon").
- `theme-color`: a light and a dark value, each with its `media` query.
- Link preview: `icons/og.png` (1200×630) from `scripts/og.mjs`, plus `og:type`, `og:url`, `og:title` (the same as `<title>`), `og:description`
  (English), `og:image` (absolute: `https://<subdomain>.rvlabs.app/icons/og.png`), `og:image:width`, `og:image:height` and
  `twitter:card` = `summary_large_image`. When the card changes, add or bump `?v=2` on `og:image`, so chat apps fetch it again.
- Manifest: `name`, `short_name`, `description`, `start_url` and `scope` `./`, `display: standalone`, colours, and the icon list `kit/tools/icons.mjs`
  writes: a 192 and a 512 icon, a 192 and a 512 maskable icon of their own, and `icon.svg`.
- Relative paths only. The app is served from the root of its own address, but a local server, a test or a hub page in `games/quiz/`
  may not be: every path is relative to the page (`icons/icon.svg`, `./`), and the manifest's `start_url`, `scope` and `id` are `./`.
- **The address: `https://<subdomain>.rvlabs.app/`** (decided 2026-12-07; before, every app lived at `https://grojasv.github.io/<repo>/`).
  `<subdomain>` is the name under the icon (`app.json` `short`) in lower-case ASCII: gym-coach → `gym`, padel-score → `padel`,
  school-menu → `menu`, laboratorio-mellis → `mellis`, economics-game → `economia`, heladero-loco → `heladero`, bitacora → `bitacora`,
  cami-a-lluc → `lluc`, rvlabs-skeleton → `skeleton`. `app.json` holds it (`subdomain`, and `url` = the address); the `CNAME` file at the
  repo's root names the host, and GitHub Pages, published from the `main` branch, serves the app there. `validate.mjs` and the audit's
  `address` check want all three to agree and the old `grojasv.github.io/<repo>` nowhere but in `CHANGELOG.md` and `data/news.json`.
  - **Done once, for good: do not redo it.** DNS (at the registrar of rvlabs.app) has a wildcard `*.rvlabs.app CNAME grojasv.github.io`,
    plus the apex and `www` for the website; `rvlabs.app` is a **verified domain** on the grojasv GitHub account, so only grojasv's repos
    can claim a subdomain of it. A new subdomain needs **no DNS work**: only the repo's `CNAME` file and its Pages setting.
  - **One command claims it**, from the skeleton's folder: `node scripts/subdomain.mjs ../<app>`. It writes the files (app.json,
    CNAME and every place that repeats the address); the push of `CNAME` is what sets the Pages domain (the site is published from
    the branch); run it again after the push and it checks the domain, waits for the certificate (about half a minute), enforces
    HTTPS, sets the repo's homepage and checks the live site. It is safe to run again; it carries on where it stopped.
  - **Moving an app's address strands what players saved at the old one.** A new address is a new origin to the phone: its
    `localStorage`, caches and service worker start empty, and an icon installed from the old address keeps pointing there (GitHub
    redirects it to the new address, where the app starts fresh). There is no migration, by decision; a player who cares exports a
    backup at the old address before the move and imports it at the new one. Pick the subdomain once.
  - **The release note and What's new say only the new address** ("New address: https://<sub>.rvlabs.app/ (the old one redirects)"),
    never what happens to the data saved at the old one (the owner's decision, 2026-12-07): the rule above is for us, not a notice
    for players. `scripts/subdomain.mjs` suggests that note.
- Footer: a small, quiet `RV Labs` link to https://rvlabs.app/ next to the version line. It never competes with the app.

## 3. Mascot intro
- Plays once per app open (`sessionStorage` key `<repo>.intro`), on the hub only (no hash, or `#/`).
- The mascot drops in, the app name pops in letter by letter, then the hub rises into place. About 2 seconds.
- A tap anywhere skips it. Afterwards the layer is removed, so it never blocks the app.
- It never plays with `prefers-reduced-motion: reduce`, or with the app's own calm setting when it has one.
- `?intro` in the URL forces it, for testing and screenshots. Reduced motion still wins.
- It is decided **before the first paint**, so the hub never flashes first: `<script src="kit/intro.js" data-id="<repo>">` in `<head>`
  adds `intro` to `<html>`, CSS hides everything but the intro layer while that class is on, and a 3.5 s safety timer removes it whatever
  happens. `fx.js` plays it with `Kit.intro.play({ html })`.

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
- **The kit does the shared parts** (`Kit.i18n`, `Kit.footer`, `Kit.install`, `Kit.news`, `Kit.update`, `Kit.backup`, `Kit.season`, `Kit.secrets`:
  [KIT.md](KIT.md)); `app.js` keeps the app's own (routes, data, the mascot's lines) and wraps the kit where features call it (`App.busy`).
- **Languages:** ES, CA, EN. `App.t('key')` or `App.t({ es, ca, en })`, with `{x}` placeholders; a string missing in a language shows its ES.
  **The first open, the same in every app (kit 1.5):** the saved choice wins; otherwise the phone's preferred languages, in order, and the
  first that is Catalan, Spanish or English (any region: `es-MX`, `es-419` and `es-ES` are all Spanish) wins; when none is, **English**.
  The app's own default never decides it: no `fallback` passed to `Kit.i18n` (the audit's `lang-detect` check). An app without one of
  the three skips it on the phone's list, and ends in English if it has it, else its first language.
- **One language switch, the kit's (kit 1.5):** in the top bar, an empty element (`<div class="langs kit-langs"></div>`) that
  `L.switcher(el)` fills. Always **CA · ES · EN** in that order (only the app's languages), every button the same width, 40 px tall and
  at least 44 wide, each taking a tap of 44 × 44 that never overlaps the next, labelled with the language's own name (Català, Español,
  English). The kit owns its markup, order and size; **the app owns only its look**, through the `--kit-langs-*` tokens (joined pill or
  separate buttons, radius, outline, colours, shadow, font: [KIT.md](KIT.md#i18njs)), and may place the group (`margin`, `order`). No
  `data-lang` buttons of the app's own, no rule of its own on the buttons, their `::after` or the group's shape (`validate.mjs` and the
  audit's `lang-switch` check). Nothing else goes inside it: the mute button sits beside it.
- **The mascot talks:** `App.say('key', vars)` picks a random line from `data/lines.json` (never the same twice in a row), shows it in the hub's
  bubble or in a toast with the mascot's head, and speaks it unless muted.
- **One speech bubble, the kit's** (kit 1.5, decided 2026-12-07): `<p class="kit-bubble" data-tail="left|right|top|bottom|none">`. The kit
  draws the outline and the tail, joined with no seam, and the pop; the app sets only its look through the `--kit-bubble-*` tokens
  (outline, fill, letters, radius, shadow as `drop-shadow()`, padding, font: [KIT.md](KIT.md#the-speech-bubble-kitcss-15)) and places it.
  **The tail points at the mascot's mouth from a fixed distance**, `--kit-tail-at` from the start of its side, **never 50 %**: a tail
  centred on a side that grows with the text slides off the mouth when the line wraps. The bubble's top is fixed beside the mouth too
  (not centred on the mascot), measured from the mascot's feet when a hat's room moves its top. The fill is opaque. 12 px or more between
  the bubble and the mascot, for the tail. Side by layout: mascot left → `left`, right → `right`, above → `top`, below → `bottom`,
  none beside it → `none`. No tail, outline, background, radius, shadow or padding of the app's own on a bubble (`validate.mjs` and the
  audit's `bubble` check, `kit/tools/bubble.mjs`).
- **Sound:** the mascot's own jingle and the shared palette (`Kit.sound`, `app.json` `sound`), Web Audio with no files, at moments only
  (section 14). **One mute** for sound, voice and vibration, in the top bar.
- **Share card:** one Share button where a result worth telling shows (`Kit.share`, section 14).
- **Kit updates by themselves:** `.github/workflows/kit-update.yml`, the skeleton's unchanged (section 14).
- **Voice:** `kit/speech.js`. Spanish lines are recorded (Piper, open source) and play as clips; anything else is read by the phone's
  best voice, which the player can change under More. See [SPEECH.md](SPEECH.md).
- **Install:** a button in the footer. Where the browser cannot prompt, it shows how to do it by hand (iPhone and other browsers).
- **Share:** every app can be sent to somebody from its footer ("Share", `Kit.footer`, kit 1.9.0). It sends the app's front page and nothing of the player's. A front page without a footer has its own button (`Kit.shareApp()`).
- **Footer:** `Name vX.Y.Z · What's new · More` and the quiet `RV Labs` link (`Kit.footer`). A red dot when there is news the player has not seen.
  **More** opens a sheet with the player's data (backup) and whatever else the app adds (`Kit.more.add`).
- **Backup:** everything lives only on the phone, so the player can export it to a file and import it back (`Kit.backup`). A file from another app is never imported.
- **Seasonal costumes:** the mascot dresses up on its birthday, New Year, Sant Jordi, Halloween, Christmas and in summer (`Kit.season`, the `costume` in `app.json`).
- **Secrets:** five quick taps on the mascot, and the party (Konami code, or a long press on the version) (`Kit.secrets`, the `secret` pool in `data/lines.json`).
- **What's new** (`#/news`, from `data/news.json`): short, for players, ES/CA/EN. Below it, the technical `CHANGELOG.md` rendered in the app (`#/changelog`).
- **Toast** at the bottom, **bottom nav** from two tabs, **light and dark** themes from `prefers-color-scheme` (tokens on `:root`).
- **Safe areas** (`env(safe-area-inset-*)`), **reduced motion** (every animation off), **fluid sizes** (`clamp()`, `dvh`), font sizes in
  `rem`/`em` (so the player's text size reaches them), and whatever compact layout it takes to meet the **smallest supported screen** (section 10).
- **Upright on phones:** a phone on its side sees the kit's "turn your phone" screen (`kit/turn.js`, section 10).
- **Effects** live in `fx.js` and never change data. `App.calm()` says whether motion is reduced.

## 5. Storage
- Everything in `localStorage` is under one prefix: the repo name (`rvlabs-skeleton.lang`, `rvlabs-skeleton.found`). Use `App.store.get/set/del` (`Kit.store(prefix)`).
  The backup exports every key under the prefix, so nothing the player cares about may live outside it.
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
  (`controllerchange`), the page reloads once, but never while a feature says it is busy (`App.busy(true)` … `App.busy(false)`). `Kit.update` does all of it.
  The first install is not a reason to reload; a release during that first session is. After an update the mascot says which version is running.

## 7. Content rules
- **ES is the source language.** CA (natural Catalan) and EN are translations. Every user-facing string has all three.
- Spoken lines are short: 12 words at most, no emoji, no symbols, no digits (spell numbers out). The same number of lines in each language.
- Content items get a stable number `n` that is never reused or renumbered.
- **A number and its unit stay together:** write a no-break space between them (`280\u00a0ml`, `45\u00a0g`, `2\u00a0h`, `10\u00a0%` in ES and CA,
  `3\u00a0km`), in data and in strings, so a line never breaks between them, on the page or on a share card (`Kit.share` keeps them
  together since kit 1.3.2). The same for a name that must not split (`RV\u00a0Labs` if needed). Never `&nbsp;` in JSON.

## 8. The mascot
- `mascot.js`, UMD, global `Mascot` whatever its name: `Mascot.svg(pose)` (the whole mascot), `Mascot.head(pose)` (square, for icons and toasts),
  `Mascot.POSES`, `Mascot.NAME`. At least `idle` and `cheer`. Inline SVG, no external assets, no text.
- Parts carry classes so the app can animate them: `mascot-body`, `mascot-eyes` (blink), `mascot-pupils` (look at a tap), `mascot-mouth` (talk).
- Clip paths and gradients get unique ids: several mascots can share one page.
- **Thin parts get an ink edge.** A limb, antenna, tail or hair strand drawn as a thin line goes faint at small sizes, most of all on the
  light theme. Draw it as two paths along the same line: an ink path underneath and the coloured path on top, the ink's `stroke-width`
  being the colour's width plus an edge of about 6 (in a 200-unit drawing: a 4.5 arm gets a 10.5 ink path). To strengthen a faint part,
  raise only that edge, never redraw. Dark parts on the dark theme get the same treatment the other way round: a thin light edge in dark
  mode only. Judge it at the smallest size the mascot is shown (about 56 px on a 360 px phone), light and dark, with
  `node kit/tools/costumes.mjs . --size 56`: a thin part must read as clearly as the mascot's other outlines.
- **Decoration is marked.** Sparkles, stars, steam, bubbles, the shadow on the floor, a glow: whatever is round the mascot and is not
  the mascot carries the class `mascot-deco` (the first mascots' own names for them, `mascot-shadow`, `mascot-spark`, `mascot-steam`…,
  are known to the kit too: `DECO` in `kit/tools/icons.mjs`). The icons leave it out and the portrait is sized without it.

### The family rules (2026-12-06)
Eight mascots drawn at different times had drifted apart. A study of the eight side by side, on every background of rvlabs.app and
as icons on a phone's home screen, gave these rules. They are small on purpose: the mascots keep their own faces. A new mascot
starts with them.
- **Each mascot keeps its own ink.** One outline colour taken from its own palette (wood brown for the stamp, violet for the twins,
  night blue for the moon), in `app.json` `colors.ink`. One shared ink for all would flatten them. The same for eyes, cheeks, mouths and
  highlights: closed arcs, goggles, a monocle and a mask each do a different job. Do not make them match.
- **One outline weight.** The main contour is 1.6 to 2.1 % of the drawing's height (3.5 to 4.5 in a 200 × 220 drawing). Every solid
  shape has an ink contour: a body with none (a coin drawn only with a gradient) reads softer than its neighbours.
- **A rim on dark, never on light.** A dark outline, dark hair or a dark suit sinks into a dark background. The kit has a thin warm
  rim for that, `--kit-rim` in `kit/kit.css`: four hard shadows of 1 px in `#f5e7cc`, crisp where a blurred glow goes hazy at 32 px.
  The app wears it on its dark theme only: `--halo: none` on light, `--halo: var(--kit-rim)` on dark, and `filter: var(--halo)` on the
  mascot, the toast's head and wherever else the mascot shows. Never lighten the mascot's dark fills instead: on light they would
  read as other colours. rvlabs.app does the same for its dark themes.
  Three things the first rollout taught (2026-12-06): put the filter on one element only, the drawing itself, since a rim on a box
  and again on the SVG inside it draws a double line, and a box that also holds a sunburst or a badge gets those rimmed too; the
  rim turns a see-through floor shadow into a pale plate, so where it bothers, do not draw the floor shadow on dark (it does not
  show there anyway); and where the mascot stands on a bright coloured board rather than the dark page, it wears no rim.
- **The floor shadow** is a flat ellipse in the ink at 14 to 18 % opacity, or none (a mascot cut at the waist needs none).
- **Sparkles** for a new mascot are small four-point glints (Gus's and Sello's). The ones that exist stay as they are.
- **One portrait frame.** `docs/mascot.svg`, the whole mascot for the README and the rvlabs.app shelf, is 238 × 220 for every app: the
  figure (without its decoration) 186 high, or 222 wide when it is a pair, centred, its feet on the line y = 201. `npm run icons`
  measures the drawing and writes it, so side by side the mascots stand on one line at one size. `mascot.js` keeps its own viewBox.

### The icon
What a phone shows on its home screen is about 48 to 60 px across. `npm run icons` draws it, the same way for every app
(`kit/tools/icons.mjs`; an app whose mascot is not in `mascot.js` calls its `makeIcons()` with the two drawings):
- **One flat colour** to every edge, `app.json` `colors.icon`: a colour the head stands out on, light or dark wallpaper, and different
  from the other apps' (two gold discs on two creams are one app at a glance). No rays, rings or scenery: at 48 px they compete with
  the face.
- **The mascot's real head**, `Mascot.head('idle')`: never a simplified redraw. Without its decoration, and with its outer outline
  made thicker in its ink, so the silhouette holds at 48 px.
- **Fitted by what is painted**, not by the drawing's box: the head's longer side is 85 % of the ordinary tile (`icon.svg`,
  `favicon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`); on the maskable tile (`maskable-192.png`,
  `maskable-512.png`) the head sits inside a circle of 38.5 % of the width round the centre, just inside the 40 % every launcher keeps.
  The maskable icon is always its own file: an ordinary icon reused as maskable is either cut or small.
- Look at `icons/maskable-192.png` and `icons/apple-touch-icon.png` at 48 px, on a light and a dark wallpaper, before committing.
- Not done yet, on purpose: a one-colour icon for Android's themed icons and dark or tinted icons for iOS. Both need real phones to test.

### The name under the icon
A launcher gives the name one line, about 68 px wide on a Pixel and 76 px on an iPhone or a Samsung, and cuts the rest: "School Me…".
- `app.json` `short` is **one short word**, the one people would type to find the app: `Padel`, `Gym`, `Heladero`, `Mellis`, `Economía`,
  `Bitácora`, `Menú`, `Lluc`. Keep the accents. The mascot's name only when people already call the app by it.
- It must fit 60 px at 12 px text (`labelWidth()` in `kit/tools/app-json.mjs` estimates it; `app-json.mjs` fails when it does not, and
  `new-app.mjs` asks for `--short`).
- It goes to the manifest's `short_name` (Android) and to `<meta name="apple-mobile-web-app-title">` (the name an iPhone suggests on
  "Add to Home Screen"; without the tag it suggests the page title, which is cut). Both written by `app-json.mjs --write`.
- The full name stays where there is room: `<title>`, the manifest's `name` (the install prompt and the splash screen).

## 9. Tests and checks
`npm test` runs, in order:
- `node kit/tools/check.mjs`: `kit/` is an untouched copy of a released kit (its checksum manifest). `node kit/tools/app-json.mjs`: section 13.
- `scripts/validate.mjs`: data, all three languages (data and the `{ es, ca, en }` strings in the scripts), spoken-line rules, one version and one id,
  every `SHELL` file exists, every file `index.html` loads is in `SHELL`, the tags in section 2, `og.png` is 1200×630.
- `scripts/test.mjs`: the pure logic. Pure files are UMD with no DOM (like `mix.js`), so Node requires them as they are. Every rule change gets a test.
- `scripts/test-browser.mjs`: real Chrome. The intro (plays, never flashes the hub, a tap skips it, no replay on reload, `?intro`, reduced motion, not on a deep link),
  the language switch, each feature, the footer, What's new, mute, install help, the update flow with a real service worker, offline, and
  the smallest supported screen (section 10) in light and dark. Any page error or console error fails it.

`.github/workflows/test.yml` runs the kit check and `npm test` (headless Chrome, Ubuntu) on every push: the same file in every app.
`.github/workflows/kit-update.yml` updates the kit by itself every day when the app's tests pass with it (section 14): the same file in every app.

**Measure things at rest** (2026-12-07, what the rollout of kit 1.5 found in three apps). A browser test that measures where something
is (the bubble, its tail, the mascot's mouth, a card's width) waits until every animation that ends has ended: the skeleton's
`settle(page)` waits for `document.getAnimations()` that are running and not endless (Pip's idle sway is endless and is left alone).
A fixed `waitForTimeout` is not enough on a slow runner, and reduced motion alone is not either:
- economics-game: with reduced motion the hub's entrance was made short but kept its **delay**, so the bubble sat 14 px low for 170 ms
  (a `backwards` fill holds the first frame for the whole delay). With reduced motion an entrance is `animation: none`, delay and all.
- padel-score: a hat was measured **mid-jump** (the costume's entrance).
- school-menu: **confetti** still in a card counted in its width.
So: `await settle(page)` after anything that starts an animation (a load, a tap, a new line, a season) and before the measurement; and
in the app's CSS, `@media (prefers-reduced-motion: reduce)` turns entrances off with `animation: none` (the kit's `pop` has no
animation and no delay there).

`scripts/audit.mjs <path>` checks any app against this page. Each check is `safe` (a tag, a file, a version, a doc: fixing it changes nothing a player sees)
or `behaviour` (it changes what the player sees or how the app acts: fix it on purpose and test it in the browser).

## 10. Smallest supported screen
Very small screens may be compromised; there is one clear floor instead. And phones have one layout, not two.
- **Phones are upright** (decided 2026-12-27). A phone on its side gets the kit's "turn your phone" screen (`kit/turn.js`, kit 1.8:
  [KIT.md](KIT.md#turnjs-18)): the app rests under it and goes on where it was. No sideways phone layouts, and no switch to play sideways
  anyway. Tablets and computers never see it: they keep every width and both ways of holding them.
  - **Sideways only with a good creative reason**: a scoreboard read from across a court, a phone worn on the forehead. The page, or the
    moment, says so: `data-sideways` on `<html>`. That app or page keeps a layout for 640 × 360 and is tested at it.
  - The manifest's `orientation` does not do this job: `portrait` locks an installed app on Android, tablets too, and does nothing on an iPhone or in a browser tab.
- **The floor: 360 × 640 CSS px.** That is the smallest common Android; every iPhone still sold is
  larger. The first iPhone SE (320 × 568) is below the floor. For what is played sideways, 640 × 360 too.
- **At the floor and above, always:** no sideways scroll, nothing cut off or overlapping, every control reachable, nothing under a notch
  or the home bar. Scrolling down is allowed.
- **One screen:** at the floor with normal text size, a screen meant to be one screen (a game question, a scoreboard, a player) shows its
  main action without scrolling.
- **Text size:** up to 130 % must hold at the floor, and up to 160 % at 390 × 844. Bigger text may scroll down, never sideways.
- **Below the floor:** not supported and not tested. Do not block it either; the app may scroll or look cramped there.
- **Test sizes, in every app's browser test:** 360 × 640, 390 × 844, 412 × 915, and one for tablets and computers, 1280 × 720, light and
  dark. 640 × 360 and 844 × 390 only for what is played sideways (the turn screen itself is tested in the skeleton). The skeleton's `scripts/test-browser.mjs` shows how
  (`SIZES`, and the `text` option, which sets the browser's default font size like a text-size setting does). The audit's
  `smallest-screen` check looks for 360 × 640 and 1280 × 720 in the browser tests (an app with `data-sideways`: 360 × 640 and 640 × 360), and
  `turn-phone` for `kit/turn.js` on every page with the kit.

- **Tap targets: about 44 × 44 px.** Every button and link a player taps takes a tap of at least 44 × 44 CSS px (40 is the audit's
  floor), even when it is drawn smaller: grow the hit area without moving anything (padding with an equal negative margin, or an
  invisible `::after` with a negative `inset` on a `position: relative` control), and never so far that it covers a neighbour's tap.
  Links inside a sentence are exempt. The kit's footer, More, install button and sheet close button do this by themselves (kit 1.3.2),
  and so does the language switch (kit 1.5).
  - **The recipe: `class="kit-tap"`** (kit 1.6.1) on the link or button. An invisible `::after` centred on it grows it to 44 × 44 where
    it is smaller, and nowhere else: nothing is drawn, nothing moves, the page is not one pixel bigger. Use it for the app's name in the
    top bar first of all (`<a class="brand kit-tap" href="#/">`): drawn 20 to 33 px tall in four apps, it was the audit's most common
    `tap-size` failure. It needs 44 px of room around the control's middle (a top bar has it: its padding and the safe area are above,
    the page below), and it gives way to an app's own `position` or `::after` on the same element. Padding with an equal negative margin
    (the skeleton's brand before 1.6.1) works too, but has to be redone at every text size; `kit-tap` does not.
  The audit's `tap-size` check measures it in Chrome at the floor.

After any UI change, look at it at 360 × 640 and 390 × 844, light and dark.

### Start with what the polish pass found (2026-12-06)
Every app needed these fixed afterwards; a new app starts with them:
- **Text sizes in `rem`** (or `em`), never `px`, for anything with text, so the phone's text-size setting reaches it. `px` is fine for
  borders, shadows and icons drawn beside text.
- **One `<h1>` per page** (the app's or the game's name); sections are `<h2>`, and a heading level is never skipped for its look.
- **Labels in the current language:** `aria-label`, `title`, `alt` and the text of a hidden label change with the language switch, like
  the visible text (the `{ es, ca, en }` strings, set in `applyLang`). No English `aria-label` left in a Spanish page.
- **No word broken mid-word at 130 % text** at the floor: a long word (a Catalan compound, a game name) makes the layout give way
  (wrap the row, shrink the gap, let the button grow taller), never `word-break: break-all` or a hyphen in the middle of it.
  `overflow-wrap: anywhere` only for URLs and codes (the kit's speech bubble uses `break-word` since 1.6.1: a word breaks there only when
  it is longer than the room, so give the bubble that room; docs/KIT.md, "Whole words"). Look at every screen at 130 % in all three
  languages (Catalan words are the longest).
- **A toggle's `aria-pressed` matches its label:** a button labelled "Sound" is pressed while the sound is on; one labelled "Mute" while
  muted (the skeleton had it the wrong way round until kit 1.3.2).
- **Tap targets of 44 px and no-break spaces between numbers and units** (above, and section 7).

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
| Short screens | `max-height: 700px` (gym); 700–760 px (mellis); none (padel, heladero, eco) | one floor, 360×640, checked by the browser test (section 10); any media query that gets there | A floor that is tested beats a media query nobody checks. Below it the app may be cramped. |
| PNG favicon | `icon-192.png` (padel, heladero); `favicon-32.png` (eco, mellis); none (gym) | `favicon-32.png` | Small and sharp in a tab. |
| Maskable icon | `icon-512.png` reused (padel, gym, heladero); its own file (eco, mellis) | its own `maskable-192.png` and `maskable-512.png` | The favicon can fill its tile and the maskable one stays in the safe circle. |
| Icon art | rays and a ring (most), a padel court (padel), a gradient with the whole twins (mellis), the whole coin on cream (eco) | one flat colour and the real head, fitted by what is painted (section 8) | At 48 px the scenery competed with the face, and the mascot took as little as 47 % of the tile. |
| Name under the icon | the app's name (`Padel Score`, `School Menu`, `Camí a Lluc`) | one short word (`Padel`, `Menú`, `Lluc`) | A launcher's line is about 68 px: the long ones were cut. |
| Dark background | a blurred halo in each app's own colour; none (padel, gym, heladero, eco) | the kit's `--kit-rim` | Crisp at 32 px, and one look for the family. |
| Icon rasterizer | uv and resvg-py (padel, gym, heladero); by hand (eco, mellis) | Chrome through playwright-core | Node and Chrome only. |
| Browser test | `playwright` with its own Chromium (padel); none (others) | `playwright-core` with Chrome | No browser download; the same Chrome as the other scripts. |
| Fonts | Google Fonts in every app | system fonts in the skeleton | The first paint needs no third party. `sw.js` still caches Google Fonts for an app that adds one. |
| Local run | `python3 -m http.server <port>` | `npm start` (Node), Python still works | Node is already needed for the scripts. |
| Spoken lines | 12 words and no emoji (padel, heladero); also no symbols (gym) | 12 words, no emoji, no symbols or digits | Text-to-speech reads them badly. |

## 13. app.json
One file at the app's root says what the app is. Everything that repeats it is generated or checked from it: `node kit/tools/app-json.mjs`
checks the file and every place below, `--write` rewrites those places (only them, never free text). `npm test` runs the check.

```json
{
  "id": "star-cards", "name": "Star Cards", "mascot": "Nova", "short": "Stars",
  "pitch": "Star Cards, hosted by Nova, a star with a plan.",
  "description": "Nova, la estrella, te enseña las constelaciones carta a carta.",
  "langs": ["es", "ca", "en"], "lang": "es",
  "colors": { "light": "#fff4f8", "dark": "#22101a", "theme": "#c2185b", "og": "#c2185b", "ogInk": "#ffffff" },
  "subdomain": "stars", "url": "https://stars.rvlabs.app/", "repo": "https://github.com/grojasv/star-cards",
  "birthday": "12-05",
  "shelf": { "blurb": "Nova, a star with a plan, teaches you the constellations card by card.", "wide": [false, false] },
  "costume": { "…": "KIT.md, season.js" }
}
```

| Field | Required | What it is | Where it goes |
|---|---|---|---|
| `id` | yes | the repo name, kebab-case | URL, cache name `<id>-<version>`, intro key, `package.json` name, `const ID` |
| `name` | yes | the app's name | README `<h1>`, `const NAME`, the shelf |
| `mascot` | yes | the mascot's name | `<title>` (`Name · Mascot`), the shelf's host |
| `title` | no | `<title>`, `og:title`, manifest `name`. Default `name · mascot`. Set it when the mascot has the app's name: the audit's `title` check then accepts a title without ` · Mascot` because `app.json` says so | head, manifest |
| `short` | no | the name under the icon on a phone: one short word that fits a launcher's line (section 8). Default `name`, when it fits | manifest `short_name`, `apple-mobile-web-app-title` |
| `pitch` | yes | one line in English | README, `og:description`, the shelf's default blurb, `og.png` |
| `description` | yes | one sentence in the default language | `<meta name="description">`, manifest `description` |
| `langs`, `lang` | yes | the languages the app has (the switch always shows them as CA · ES · EN), and the source language of its content: `<html lang>` before the script runs. Neither decides the first open: the phone does, else English (section 4) | `<html lang>`, manifest `lang`, README `▶ Play` line |
| `colors` | yes | `light`, `dark` (theme-color); `theme` (manifest); `background` (default `light`); `og`, `ogInk` (link preview, default `theme`, white); `icon` (the flat colour of the icon tile, default `theme`); `ink` (the mascot's outline colour: the icon's thicker outline). `#rrggbb` | head, manifest, `og.mjs`, `make-icons.mjs` |
| `subdomain` | no (the audit wants it) | the app's address is `https://<subdomain>.rvlabs.app/` (section 2): a DNS label, usually `short` in lower-case ASCII, not `www`. Kit 1.5.1 | `CNAME`, and `url` must be that address |
| `url`, `repo` | yes | the live URL (ending in `/`: `https://<subdomain>.rvlabs.app/`), the GitHub repo | `og:url`, `og:image`, README, the share card's link |
| `prefix` | no | the `localStorage` prefix. Default `id`; an older app keeps its own | `const STORE`, the kit, the backup |
| `birthday` | no | `MM-DD`, the day the app first went live | the party hat (`Kit.season`) |
| `shelf` | no | `blurb` (default `pitch`), `color` (default `colors.theme`), `host` (default `mascot`), `wide` ([shot 1, shot 2] landscape), `hidden` | rvlabs.app's `projects.js` (with `url`, 1.5.1), via `scripts/shelf.mjs` |
| `seasons` | no | `false` turns costumes off; `{ "skip": ["summer"] }` leaves some out | `Kit.season` |
| `costume` | no | where the costumes go on the mascot (one object, or a list for several heads) | `Kit.season`, `kit/tools/costumes.mjs` |
| `backup` | no | `{ "keys": [...] }` only these, `{ "skip": [...] }` never these | `Kit.backup` |
| `sound` | no | `{ jingle: { notes, tempo, wave }, timbre, transpose }`: the mascot's jingle and the timbre of the app's sounds (section 14) | `Kit.sound` |
| `share` | no | `{ "invite": "made" }`: the line sent with a share card. `play` (default, "Play it too on…", for a game), `made` ("Made with…", for an app that is not a game), `none`, or `{ es, ca, en }` with `{name}` and `{url}` (1.3.1) | `Kit.share` |
| `accept` | no | `{ "<audit check id>": "why, in one line" }`: a known difference from this page, accepted on purpose (storage keys that would need a migration, a hub's mascot inside its shared file) | `scripts/audit.mjs`: that check reports ACCEPTED with the reason, not FAIL |

Generated places carry markers, `<!-- app.json: generated … -->` … `<!-- /app.json -->`: the head tags (theme-color, title, description, og and
twitter tags) and the README header (`<h1>`, pitch, `▶ Play` line). Edit `app.json`, then `--write`; never edit inside the markers.
The rest is checked in place: `<html lang>`, the intro's `data-id`, the manifest's names, description, language and colours, `const ID`,
`const STORE` and `const NAME` in `app.js`, the cache prefix in `sw.js` and the `package.json` name. With a `subdomain`, `--write` also writes `CNAME`.


## 14. Sound, share cards and kit updates

**The jingle is part of the mascot.** Every mascot has its own 1 to 2 second motif, in `app.json` `sound.jingle`, as much its own as its
colours and its voice: one per mascot, never shared, recognisable after two hearings. A new app never keeps the skeleton's jingle (nor the
placeholder `new-app.mjs` writes). The jingle table, Pip's and the seven apps', is in [KIT.md](KIT.md#one-jingle-per-mascot). The app's timbre (`sound.timbre`) plays every
shared sound, so each app sounds like itself. Change a jingle like a mascot's look: on purpose, with a line in What's new.

**Moments only.** Sounds mark moments, never ordinary taps:
- the jingle when the mascot is tapped and at the end of every win (`win` ends on it);
- `success` and `error` where something goes right or wrong; `notice` and `pop` for the app's own small moments;
- tabs, language, back, pick, toggle and every other ordinary button stay silent. The kit never attaches a sound to anything by itself.

**Mute, gestures and the voice.**
- The app owns one mute for sound, voice and vibration; the kit asks it on every play and makes no sound and no vibration while muted.
  Vibration on without sound only when the app has a vibration setting of its own and the player switched it on.
- Nothing sounds before the player's first tap. The iPhone's silent switch is honoured as Safari does; never work around it.
- A sound never talks over the voice: the line waits for the jingle (`Kit.sound.lead`, `Kit.sound.left()`), and a sound asked for while
  the mascot speaks is skipped.
- Vibration follows the same moments, short (two seconds at most), on phones that have it.

**A share card** (`Kit.share`) is made from a tap, on the phone, and contains only what the app passes: the mascot (dressed for today),
a headline, one big value, at most four short lines, the app's colours, and a footer with the app's name and address. Text is never cut
(it wraps and shrinks). ES/CA/EN like everything else. It is shown before it is sent ("this is what you send"), with Share and Save;
nothing is uploaded. One Share button, where a result worth telling shows, never in the way of playing again.

**Kit updates by themselves.** Every app has `.github/workflows/kit-update.yml`, the skeleton's, unchanged. Every day it compares the app's
kit with the skeleton's (at its last commit with passing tests). A newer kit with the same major version is synced, the app's patch
version is bumped (`kit/tools/release.mjs`: `VERSION`, the `sw.js` cache, a CHANGELOG.md entry "Kit x.y.z"), the kit check and
`npm test` run, and only if everything passes it is committed and pushed to `main` as `github-actions[bot]` and goes live on Pages. If
anything fails, nothing is published and the run fails (GitHub emails the owner). A new major kit version is never applied by itself.
Every app has the three (the audit's `jingle`, `share-card` and `kit-update` checks, all safe). So an app must always: keep its version in the standard places (section 6) so the release tool can bump it, keep `npm test` complete
and green on GitHub's runner, and never edit `kit/` by hand. Details and the GitHub facts: [KIT.md](KIT.md#kit-updates-by-themselves-13).
