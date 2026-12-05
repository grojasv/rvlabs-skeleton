# The RV Labs kit

`kit/` holds the parts every RV Labs app shares, as small plain scripts: no build, no dependencies, one global `Kit`.
The skeleton is where the kit is written and tested. Every app keeps a **vendored copy** in its own `kit/` folder, made by
`scripts/sync.mjs`, and never edits it: a change to the kit is made here, released with a new kit version, and synced out.

- Every module works at any page depth (a hub page in `games/quiz/` loads `../../kit/core.js`): `Kit.base` is the app's root,
  worked out from `core.js`'s own address, and the kit fetches `app.json`, `sw.js` and `CHANGELOG.md` from there.
- Every string the player sees ships in ES, CA and EN, follows the app's language switch, and can be overridden: `Kit.strings({ key: { es, ca, en } })`.
- Every colour in `kit/kit.css` is a custom property with a fallback: `var(--kit-accent, var(--brand, #0000a8))`. The kit picks up an app's
  `--brand`, `--ink`, `--card`, `--edge`, `--muted` tokens when it has them, and an app can set the `--kit-*` ones to change only the kit.
- The kit's markup reuses the app classes the apps already share (`btn`, `card`, `ver`, `news`, `back`, `title`), plus a `kit-*` class on
  everything, so an app's own CSS styles it and tests can find it.
- The kit has its own version (`kit/VERSION` = `Kit.VERSION` in `core.js` = `kit/MANIFEST.json`), separate from the app's.

## Files

| File | What it does |
|---|---|
| `core.js` | Loads first. `Kit.base`, `Kit.config`, `Kit.app()` (app.json), `Kit.store`, strings, `Kit.toast`, `Kit.sheet`. |
| `intro.js` | The mascot intro: decided in `<head>` before the first paint, played later. |
| `update.js` | Registers the service worker; checks on return; reloads once when a new version takes over, never while busy. |
| `install.js` | The install button, and the iPhone or browser-menu steps where the browser cannot prompt. |
| `i18n.js` | ES/CA/EN: the saved choice, else the phone's language, else the app's default; the switch; `<html lang>`. |
| `news.js` | What's new for players (with the unseen dot) as a page or a sheet, and `CHANGELOG.md` rendered in the app. |
| `footer.js` | The quiet footer line (version, What's new, More, RV Labs) with the install button, and the More sheet (`Kit.more`). |
| `backup.js` | Export the player's data to a file (share sheet or download) and import it back, with checks and a confirmation. |
| `season.js` | Seasonal costumes on the mascot: Santa hat, party hat, rose, witch hat, sunglasses. |
| `secrets.js` | Five quick taps on the mascot; the Konami code or a long press on the version starts the party. |
| `kit.css` | The styles of all of the above. |
| `VERSION`, `MANIFEST.json` | The kit's version and a SHA-256 for every file. |
| `tools/check.mjs` | Checks that `kit/` is an untouched copy (the app's CI runs it). |
| `tools/app-json.mjs` | Checks `app.json` and every place that repeats it; `--write` rewrites those places. |
| `tools/costumes.mjs` | A contact sheet of the mascot in every costume and pose, light and dark, to tune the costume anchors. |

| `speech.js` | The voice: a recorded clip when the line has one, else the phone's best voice; a voice picker for More. Works alone. |
| `tools/speech.mjs` | Records the app's lines with an open-source voice (Piper) into `speech/`; `--check` is part of `npm test`. |

Recording the voice needs more than the sync: a `speech/` folder, the dev dependency `sherpa-onnx-node` 1.x and its own workflow.
See [SPEECH.md](SPEECH.md). `sync.mjs` never touches an app's `speech/` folder.

## Loading order

```html
<head>
  …
  <script src="kit/intro.js" data-id="star-cards"></script>   <!-- blocking, before the stylesheets -->
  <link rel="stylesheet" href="kit/kit.css">
  <link rel="stylesheet" href="style.css">                     <!-- after kit.css, so the app wins -->
</head>
<body>
  …
  <script src="kit/core.js"></script>                          <!-- first of the kit scripts -->
  <script src="kit/update.js"></script>
  <script src="kit/install.js"></script>
  <script src="kit/i18n.js"></script>
  <script src="kit/news.js"></script>
  <script src="kit/footer.js"></script>
  <script src="kit/backup.js"></script>
  <script src="kit/season.js"></script>
  <script src="kit/secrets.js"></script>
  <script src="mascot.js"></script>
  <script src="app.js"></script>                               <!-- the app calls Kit.* from here on -->
</body>
```

Only the modules an app uses need to load; `core.js` always comes first. Every kit file the app loads goes into `SHELL` in `sw.js`
(and `app.json`, which the kit reads), so the app works offline. In a hub, **every** page that loads the shared core loads the kit
before it, with the right number of `../`: find them with `grep -rl "shared/app.js" --include=*.html .` (a forgotten page throws `Kit is not defined`).

## The API, module by module

### core.js
```js
Kit.config({ id: 'star-cards', name: 'Star Cards', version: VERSION, prefix: 'star-cards',
             lang: () => L.lang, say: (text) => App.show(text), toast: (text) => App.toast(text) });
const store = Kit.store('star-cards');   // get(k, d), set(k, v), del(k), keys(); JSON values; never throws
Kit.t('close'); Kit.t({ es, ca, en }, { n: 3 }); Kit.strings({ bkTitle: { es: 'Copia', ca: 'Còpia', en: 'Copy' } });
Kit.sheet.open({ title, body: '<p>…</p>', className, onClose });   // → { el, body, close }
Kit.app().then((appJson) => …); Kit.base; Kit.calm(); Kit.esc(s); Kit.toast(text);
```
Every module takes its defaults from `Kit.config` and `app.json`, so most calls need no options. `prefix` defaults to `id`.
`say` is how the mascot speaks (secret lines, backup messages); `toast` replaces the kit's own toast.

### intro.js
In `<head>`: `<script src="kit/intro.js" data-id="<id>"></script>` decides (once per app open in `sessionStorage '<id>.intro'`, hub only,
never with reduced motion or with the app's calm setting `data-calm-key`, `?intro` forces it) and adds the class `intro` to `<html>`.
The app's CSS hides the app while it is on: `.intro body > :not(.intro-layer) { visibility: hidden; }`. Later, the effects file plays it:
```js
Kit.intro.play({ html: `<div class="intro-mascot">${Mascot.svg('cheer')}</div><h1 class="intro-name">…</h1>`, ms: 2000, onSkip: () => Sound.play('tap') });
Kit.intro.on   // true while decided or playing: delay a "new version" line until it is over
```
Options on the tag: `data-class`, `data-hub` (a regular expression for the hub's hash), `data-calm-key`, `data-ms` (safety timer).

### update.js
```js
Kit.update.start({ isBusy: () => game.running });   // registers <root>/sw.js from any page
Kit.update.busy(true, 'quiz'); … Kit.update.busy(false, 'quiz');   // named holders: several can hold at once
if (Kit.update.apply()) return;   // in the router: reloads now if a new version waits and nothing is busy
if (Kit.update.justUpdated({ version: VERSION, store, returning })) say('updated', { v: VERSION });
```
Keep the app's own `App.busy(on, who)` as a one-line wrapper, so feature files do not change.

### install.js
`Kit.install.button(el)` fills `el` with the install button and its help line (nothing when installed); the footer does this for you.
Also `can()`, `prompt()`, `standalone()`, `isIOS()`, `help()`, `onChange(fn)`. Strings: `install`, `installIOS`, `installOther`.

### i18n.js
```js
const L = Kit.i18n({ langs: ['es', 'ca', 'en'], store, strings: T });   // T: the app's { key: { es, ca, en } }
L.t('hello', { name }); L.set('ca'); L.onChange((lang) => render()); L.switcher(document.querySelector('.langs')); L.lang;
```
`switcher` wires buttons with `data-lang` (or makes them), with `aria-pressed` and the class `active`. The choice is saved under `lang`.

### news.js
```js
const news = Kit.news.create({ items: data.news, store, returning });   // or { url: 'data/news.json' } and await news.ready
news.unseen(); news.fresh();   // the dot; the newest entry while unseen (a card on the hub)
news.page(view, { back: '#/', changelog: '#/changelog' });   // or news.sheet({ changelog: 'CHANGELOG.md' })
Kit.news.changelog(view, { url: 'CHANGELOG.md', back: '#/news' });
```
A first visit counts everything as seen; a returning player from before What's new (`returning`) gets the newest entry as news.
Entries: `{ id, version, date: 'YYYY-MM-DD', emoji, text: { es, ca, en } }`, newest first; `id` grows and is never reused.

### footer.js
```js
const footer = Kit.footer.mount(document.getElementById('foot'), { news: { href: '#/news', unseen: () => news.unseen() } });
L.onChange(() => footer.render());
Kit.more.add({ id: 'about', order: 20, title: { es, ca, en }, render: (box, sheet) => { box.innerHTML = '…'; } });
```
`news` can also be a `Kit.news` controller (the link opens its sheet). `install: false` or `more: false` leave those out; `before` adds HTML above.

### backup.js
```js
Kit.backup.start({ describe: (data) => [`${data.log?.length || 0} ratings`] });   // adds "Your data" to the More sheet
Kit.backup.start({ more: false, keys: [...] }); Kit.backup.section(el);              // an app with its own settings screen
Kit.backup.open(); Kit.backup.exportFile(); Kit.backup.importFile(file);
```
- **Export:** every key under the prefix (or `keys` from the call or `app.json` `backup`), minus `skip` (always `backupAt`, the kit's
  own note). On a phone that can share files it opens the share sheet; elsewhere it downloads `<id>-YYYY-MM-DD.json`. It saves when.
- **Import:** checks the file is a backup of **this** app (`app` = the app id: another app's file is refused, and says whose it is),
  shows what it holds (`describe`) and how many saved items it replaces, asks, writes exactly what the file had, removes the keys
  it did not have, and reloads.
- **The file:** `{ rvlabs: 'backup', app, kit, version, date, prefix, data: { key: value }, raw: { key: 'string' } }`. Values that were
  saved as plain strings (not JSON) go in `raw`, so a restore writes back the same bytes. An older file of the app's own (`{ app, data }`,
  with `at` for the date, like heladero-loco's) imports too.
- **Pure part, for tests:** `pack(storage, opts)`, `check(obj, { id })`, `plan(storage, obj, opts)`, `restore(storage, obj, opts)`; `storage` is anything shaped like `localStorage`.

### season.js
```js
Kit.season.start();   // reads app.json: costume, birthday, seasons. Dresses every mascot now and every one drawn later.
```
| Season | When (the phone's date) | Wears |
|---|---|---|
| `birthday` | `app.json` `birthday` (`MM-DD`) | party hat, or a balloon in the hand |
| `newyear` | 1 January | gold party hat, or a gold balloon |
| `santjordi` | 23 April | a rose, or a rose in the hand |
| `halloween` | 24 to 31 October | witch hat, or a pumpkin in the hand |
| `christmas` | 1 December to 6 January | Santa hat, or a present in the hand |
| `summer` | July and August | sunglasses, or an ice lolly in the hand |

The first that matches wins. `?season=christmas` forces one, `?season=none` none. `app.json` `"seasons": false` turns them off,
`"seasons": { "skip": ["summer"] }` leaves some out. The accessory goes **inside** the mascot's own group (`into`), so it moves with
every animation of that group, and a `MutationObserver` dresses the mascot again whenever the app redraws it. The mascot SVG needs `overflow: visible` (kit.css sets it).

**The costume** (`app.json` `costume`, or a list of them for an app with several heads) says where things go, in the mascot's own SVG units,
in the coordinate system of the group named by `into`:
```json
"costume": {
  "into": ".mascot-body", "ink": "#14124a", "stroke": 3.5,
  "head": { "x": 100, "y": 36, "w": 52, "tilt": -4, "into": ".mascot-cork" },
  "eyes": { "x": 100, "y": 117, "w": 80 },
  "hand": { "x": 177, "y": 182, "w": 46, "tilt": 8 },
  "mode": "on",
  "poses": { "cheer": { "hand": { "x": 176, "y": 100, "tilt": 12 } } },
  "seasons": { "summer": { "mode": "beside" } },
  "pose": "pose-(\\w+)", "targets": ".mascot svg, .intro-mascot svg",
  "preview": { "scripts": ["mascot.js"], "svg": "Mascot.svg(pose)", "poses": ["idle", "cheer"] }
}
```
- `head`: the top centre of the head and its width (a hat sits on it and rises above). `eyes`: the middle between the eyes and the width
  across both. `hand`: where a held prop goes. One anchor for all poses, and `poses` overrides per pose; `seasons` per season.
- `mode`: `on` (a hat on the head), `top` (the same, the head anchor sitting on the mascot's own hat or hair), `replace` (hide the `hide`
  parts, then the hat), `beside` (never touch the head: a prop in the hand; sunglasses still go on the eyes when there is an `eyes` anchor).
  With no `head` anchor the kit always uses the hand.
- `pose`: a regular expression that reads the pose from the SVG's `class` (default `pose-<name>`). A mascot without pose classes uses the defaults.
- Tune it with `node kit/tools/costumes.mjs --out costumes.png` and **look at the PNG**: every season, every pose, light and dark. Each hat
  must sit on the head, follow its tilt and never cover the eyes.

### secrets.js
```js
Kit.secrets.start({ mascot: '#heroMascot', line: () => App.line('secret') });
```
Five quick taps on the mascot: a silly move (spin, jump or confetti) and a line from the `secret` pool of `data/lines.json`. The Konami
code (↑ ↑ ↓ ↓ ← → ← → B A) or a long press (0.7 s) on the footer's version: the party, the mascot (as it is dressed today) rains down.
The kit only listens: the app's own reaction to every tap still happens. Nothing fires while busy (`Kit.update.isBusy`), nothing takes a
tap (`pointer-events: none`), everything is removed afterwards. With reduced motion nothing moves: the mascot glows and the line is said;
the party is a still row of mascots. `Kit.secrets.party()` starts it by code.

## app.json

One small file at the app's root that says what the app is. The schema and its checks are in [CONVENTIONS.md § 13](CONVENTIONS.md#13-appjson);
`node kit/tools/app-json.mjs` checks it and every place that repeats it, `--write` rewrites those places (marked regions in `index.html`
and `README.md`, the manifest's names and colours, the intro's `data-id`). `scripts/og.mjs`, `scripts/make-icons.mjs` and `scripts/new-app.mjs`
read it; `scripts/shelf.mjs` in the skeleton prints the rvlabs.app shelf (`projects.js`) from the apps' `app.json` files.

## Sync and the CI check

```sh
# in the skeleton
node kit/tools/check.mjs --write          # after changing the kit: new MANIFEST.json (and bump kit/VERSION and Kit.VERSION for a release)
node scripts/sync.mjs ../padel-score ../gym-coach    # copy the kit into apps
node scripts/sync.mjs --check ../padel-score         # exit 1 when an app's kit differs from the skeleton's
node scripts/audit.mjs ../padel-score                # kit present, current, every module in use, app.json, backup, season, secrets, CI
```
`sync.mjs` writes only inside `<app>/kit/`: the files the manifest lists and the manifest itself (which stamps the kit version). It removes
files an earlier sync wrote that the kit no longer has, and never deletes a file it did not write (it reports it: move it out). It never
touches anything else: `app.json`, `data/`, `speech/`, the app's code and CSS, `sw.js`, `index.html`, `package.json`, `.github/`. It then
says what is left: a module no page loads, a kit file missing from `SHELL`, the version bump.

In the app, `.github/workflows/test.yml` (the skeleton's, unchanged) runs `node kit/tools/check.mjs` (every file in `kit/` matches its
SHA-256 in `kit/MANIFEST.json`, nothing missing or extra, one version), then `npm ci` and `npm test` in headless Chrome on Ubuntu.
An app cannot see the skeleton, so the manifest that came with the copy is the proof that nobody edited `kit/` by hand.

## Adopting the kit

### A single app (padel-score, gym-coach, heladero-loco, school-menu)
1. `node scripts/sync.mjs ../<app>` from the skeleton. Write `app.json` (CONVENTIONS § 13) with the app's **current** id, prefix and colours;
   `node kit/tools/app-json.mjs --write`, then read the diff: it puts markers around the generated tags and aligns the manifest.
2. Load the kit (above) and add its files and `app.json` to `SHELL`. Bump the app version: `sw.js` changes, so the update flow carries the kit.
3. Move one feature at a time, each with its browser test green before the next:
   - **update**: replace the service worker block with `Kit.update.start()`; `busy` → `Kit.update.busy`; the reload in the router → `if (Kit.update.apply()) return;`; `justUpdated` → `Kit.update.justUpdated`.
   - **season**: the `costume` in `app.json`, `Kit.season.start()`, the contact sheet, and a look at the PNG.
   - **backup**: `Kit.backup.start()` (in the More sheet, or `more: false` and `Kit.backup.section(el)` in the app's own settings screen).
     Pass `keys` when the app must leave some keys out; `describe` says what a file holds in the player's words.
   - **secrets**: `Kit.secrets.start({ mascot, line })` and a `secret` pool in `data/lines.json` (3 lines × ES/CA/EN, spoken-line rules).
   - **i18n, footer, news, install, intro**: these replace the most code. Keep the app's markup classes where its CSS and tests use them.
4. Delete the old copies **only after** their replacement is wired and tested: remove the function, then `grep` for its name and its
   storage keys across the repo (scripts and tests too) until nothing refers to it. Keep every storage key: the kit reads the same
   `lang`, `newsSeen`, `lastVersion` and `backupAt` keys under the same prefix, so players keep their data. Never rename the prefix.
5. `npm test`, the audit from the skeleton, and a look at 320×568 and 390×844, light and dark.

### A hub (economics-game, laboratorio-mellis)
The same, plus:
- The kit loads on **every** page that loads `shared/app.js` (the hub, each game, extra rooms like `music/`), before it, with the right `../`.
  `Kit.base` and the service worker are then right on every page by themselves.
- `Kit.config` goes in `shared/app.js`, once, so every page has it. A game says it is busy with its own holder: `Kit.update.busy(true, 'quiz')`.
- Costume `targets` must match the mascot on every page (`svg.duro`); with several mascots (the twins) `costume` is a list, one per head.
- A hub with no More sheet opens backup from its footer: a button that calls `Kit.backup.open()`.

### What stays app-owned
`app.json`, the mascot (`mascot.js` or the hub's own), `data/` (lines, news, content), the feature screens, `style.css` (it can restyle the
kit through the tokens and classes), `sw.js` (the kit only asks for its files in `SHELL`), `index.html`, the app's own strings, its tests,
its storage prefix, and the voice (`speech/`). Under the app's prefix the kit writes only its own keys (`newsSeen`, `lastVersion`,
`backupAt`, and `lang` through i18n), except in a restore the player has confirmed.

### Things the trials taught
- An app's own backup file in the older shape (`{ app, version, at, data }`) imports as it is: no migration.
- Apps whose mascot has no `pose-*` class (Duro, Bolo's moods) set `costume.pose` to their own pattern, or use one anchor for all poses.
- An SVG without `xmlns` (Duro) still rains in the party: the kit adds it.
- Apps that keep plain-string values (not JSON) round-trip through `raw` unchanged.
- A tilted or translated head group: set `into` to that group and give the anchors in its own coordinates (heladero's `.hl-head` is centred on 0,0).
