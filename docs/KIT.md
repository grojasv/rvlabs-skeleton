# The RV Labs kit

`kit/` holds the parts every RV Labs app shares, as small plain scripts: no build, no dependencies, one global `Kit`.
The skeleton is where the kit is written and tested. Every app keeps a **vendored copy** in its own `kit/` folder, made by
`scripts/sync.mjs`, and never edits it: a change to the kit is made here, released with a new kit version, and synced out.

- Every module works at any page depth (a hub page in `games/quiz/` loads `../../kit/core.js`): `Kit.base` is the app's root,
  worked out from `core.js`'s own address, and the kit fetches `app.json`, `sw.js` and `CHANGELOG.md` from there.
- Every string the player sees ships in ES, CA and EN, follows the app's language switch, and can be overridden: `Kit.strings({ key: { es, ca, en } })`.
- Every colour in `kit/kit.css` is a custom property with a fallback: `var(--kit-accent, var(--brand, #0000a8))`. The kit picks up an app's
  `--brand`, `--ink`, `--card`, `--edge`, `--muted` tokens when it has them, and an app can set the `--kit-*` ones to change only the kit.
  With none of them, it ends in a value that works light or dark: `Canvas` and `CanvasText` (they follow `color-scheme`), `currentColor`.
- The kit's markup reuses the app classes the apps already share (`btn`, `ver`, `news`, `back`, `title`), plus a `kit-*` class on
  everything, so an app's own CSS styles it and tests can find it. Since 1.2 it never puts `card` or `intro` on anything by default:
  those names meant other things in some apps (What's new entries are `kit-news-item`, the intro class is `kit-intro`).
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
Kit.app().then((appJson) => …); Kit.base; Kit.url('data/lines.json'); Kit.calm(); Kit.esc(s); Kit.toast(text);
```
`Kit.base` never throws: on `about:blank` or a `data:` page (an icon script that loads the kit inline) it is the page's base when it has
one, else `''`. `Kit.url(path)` is the path as a full URL from `Kit.base`, or the path itself when there is no base; every kit module fetches through it.
Every module takes its defaults from `Kit.config` and `app.json`, so most calls need no options. `prefix` defaults to `id`.
`say` is how the mascot speaks (secret lines, backup messages); `toast` replaces the kit's own toast.

### intro.js
In `<head>`: `<script src="kit/intro.js" data-id="<id>"></script>` decides (hub only, never with reduced motion or with the app's calm
setting `data-calm-key`, `?intro` forces it) and adds the class `kit-intro` to `<html>`. `kit.css` hides the app while it is on
(`.kit-intro body > :not(.kit-intro-layer)`), so the app needs no CSS for that. Later, the effects file plays it:
```js
Kit.intro.play({ html: `<div class="intro-mascot">${Mascot.svg('cheer')}</div><h1 class="intro-name">…</h1>`, ms: 2000, onSkip: () => Sound.play('tap') });
Kit.intro.play({ html, into: '#hero', layerClass: 'hero-intro' });   // in place: inside an element, the rest of the page shows and works
Kit.intro.on   // true while decided or playing: delay a "new version" line until it is over
```
- Once per app open: `sessionStorage '<id>.intro'` is set only when the intro is decided. A first open on a deep link, with reduced motion
  or the calm setting leaves it free for the hub; a `play()` that comes after the safety timer (it never showed) frees it again.
- The layer has the classes `kit-intro-layer` and `layerClass` (default `intro-layer`, the app's look) and the id `intro`.
- A tap anywhere skips it, and that tap ends there: the click it makes never lands on the page that shows up under the finger, however
  long the finger stays down.
- `into` (an element or a selector): the layer covers only that box (`position: absolute; inset: 0`, class `kit-intro-inplace`; the kit
  gives a static host `position: relative` while it plays), the page is not hidden and works, and there is no `hubClass`.
  Add `data-inplace` to the tag too, so the page is never hidden before `play()` either.
- Options on the tag: `data-class` (default `kit-intro`; with any other class the app hides the page itself:
  `.<class> body > :not(.kit-intro-layer) { visibility: hidden; }`), `data-hub` (a regular expression for the hub's hash), `data-calm-key`,
  `data-ms` (safety timer, default 3500), `data-inplace`.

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
- Each entry is `<li class="kit-news-item">` inside `<ul class="news kit-news">`; `kit.css` draws it as a card from the tokens.
  `Kit.news.create({ …, itemClass: 'card' })` adds classes of the app's (kit 1.0 and 1.1 always put `card` there).
- `page(view, { subtitle })` and `sheet({ subtitle })`: a line under the title (text or `{ es, ca, en }`), `<p class="kit-news-sub">`.

### footer.js
```js
const footer = Kit.footer.mount(document.getElementById('foot'), { news: { href: '#/news', unseen: () => news.unseen() } });
// it redraws itself when the language changes; call footer.render() when the news were seen or what `before` shows changed
Kit.more.add({ id: 'about', order: 20, title: { es, ca, en }, render: (box, sheet) => { box.innerHTML = '…'; } });
```
`news` can also be a `Kit.news` controller (the link opens its sheet). `install: false` or `more: false` leave those out.
The unseen-news dot is `<i class="kit-dot">`, drawn whole by kit.css (since 1.2.1 it no longer also carries `dot`).
- **It redraws itself on a language change** (it watches `<html lang>`, which `Kit.i18n` sets, as should any app's own switch):
  no `L.onChange(() => footer.render())` needed. `lang: false` turns that off; `footer.stop()` stops it. Call `render()` for anything
  else that changed (the news were seen, the data behind `before` changed).
- `before`: HTML above it all, or a function that returns it, called on every draw (so it follows the language too).
- `links: [{ label | key, href | onClick }]`: extra links on the line, after More and before RV Labs. `label` is plain text or
  `{ es, ca, en }`, `key` a kit string (`Kit.strings`). With `href` it is `<a class="kit-link">` (`http…` opens a new tab), and `onClick`
  runs too if given; with `onClick` alone it is `<button class="kit-link kit-link-btn">`, drawn like the More button.
- `versionOnly: true`: `before` and `<p class="ver kit-ver"><span class="kit-ver-name">Name v1.2.0</span></p>`, nothing else (a game page in a hub).
```js
Kit.footer.mount(foot, { news, before: () => `<p class="note">${t('disclaimer')}</p>`,
  links: [{ label: { es: 'Ayuda', ca: 'Ajuda', en: 'Help' }, href: '#/help' }, { key: 'bkTitle', onClick: () => Kit.backup.open() }] });
Kit.footer.mount(gameFoot, { versionOnly: true });
```

### backup.js
```js
Kit.backup.start({ describe: (data) => [`${data.log?.length || 0} ratings`] });   // adds "Your data" to the More sheet
Kit.backup.start({ more: false, keys: [...] }); Kit.backup.section(el);              // an app with its own settings screen
Kit.backup.open(); Kit.backup.exportFile(); Kit.backup.importFile(file, box, { accept: false });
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
- **Data outside localStorage** (IndexedDB, the Cache API), options of `start()`:
  - `collect: async () => json`: awaited on export; what it returns goes in the file as `extra`. If it throws, no file is written and the
    player reads `bkExportFail`.
  - `beforeRestore: async (file) => …`: awaited after the player says yes, before anything is written. Returning `false` cancels.
  - `restore: async (extra, file) => …`: awaited next; puts `extra` back (an older file has none: `extra` is `undefined`).
  - Only after both, localStorage is written and the app reloads. If either throws, localStorage is untouched, the player reads
    `bkFail` (`.kit-bk-fail`) in the confirmation and the app does not reload.
- **The look:** `icons: { export: '💾', import: '📂' }` (`''` for none). `counts`: the line that says what the copy replaces; `false`
  leaves it out, `(incoming, current, file) => text` writes it. The default is plain: "What is on this phone now is wiped and the copy
  takes its place" (`bkCounts`), or "Nothing is saved on this phone yet: the copy goes in as it is" (`bkCountsEmpty`). An app that
  rewords `bkCounts` with `Kit.strings` keeps its own line in both cases (`{n}` and `{m}` are still there).
- `describe(data, file)` gets the whole file as a second argument (for `extra`).
- **A file of the app's own that is not a backup** (a shared journal, a level pack), option of `start()` since 1.2.1:
  `accept: async (file, parsed, { box, close }) => …` sees every file the player chooses under Import, before the kit checks it. `parsed`
  is its JSON, or `null` when it is not JSON; `box` is the section it was chosen in; `close()` closes the sheet that holds it. Return a
  truthy value: the app took the file over and the kit stops there (no message, no confirmation). Return nothing or `false`: the kit
  goes on as before. If it throws, the kit stops and shows `bkBadShape`. `importFile(file, box, { accept: false })` skips the hook,
  for an app that hands a real backup to the kit from its own file picker.
```js
Kit.backup.start({ accept: async (file, parsed, { close }) => {
  if (!Journal.isFile(parsed)) return;        // a backup (or anything else): the kit checks it and asks
  close(); await Journal.open(file); return true;
} });
```
```js
Kit.backup.start({
  collect: async () => ({ photos: await db.all('photos') }),
  restore: async (extra) => { await db.clear('photos'); if (extra) await db.putAll('photos', extra.photos); },
});
```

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

**The room a hat needs.** A hat rises above the mascot's box and can hide what is above it. The kit measures how far (from the
accessory's own drawing and the transform attributes up to the `<svg>`, against its `viewBox`; CSS animations do not count) and tells the app:
- `Kit.season.room(svgOrSelector)` → that room as a share of the mascot's height (`0` when bare). Default target: the first one on the page.
- On the holder (the SVG's parent element): `--kit-hat-room` (the share, unitless) and `--kit-hat-room-px` (in pixels at the mascot's
  current size, measured again on a resize). Neither exists while the mascot is bare, so a fallback of `0` covers every other day.
```css
.hero .mascot { padding-top: var(--kit-hat-room-px, 0px); }   /* the skeleton's Pip */
```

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
- `room`: the room the costume needs above the mascot's box, as a share of the mascot's height, when measuring is wrong for this
  mascot (a CSS transform on the `into` group, say). A number, or per season `{ "christmas": 0.25, "summer": 0 }` (a season left out is
  measured). It goes in `poses` and `seasons` too, so it can differ per pose and per season.
- Tune it with `node kit/tools/costumes.mjs --out costumes.png` and **look at the PNG**: every season, every pose, light and dark. Each hat
  must sit on the head, follow its tilt and never cover the eyes.

### secrets.js
```js
Kit.secrets.start({ mascot: '#heroMascot', line: () => App.line('secret') });
```
Five quick taps on the mascot: a silly move (spin, jump or confetti) and a line from the `secret` pool of `data/lines.json`. The Konami
code (↑ ↑ ↓ ↓ ← → ← → B A) or a long press (0.7 s) on the footer's version: the party, the mascot (as it is dressed today) rains down.
The kit only listens (in the capture phase, reading the tap's path, so a tap counts even when the app redraws the mascot inside its own
click handler): the app's own reaction to every tap still happens. Nothing fires while busy (`Kit.update.isBusy`), nothing takes a
tap (`pointer-events: none`), everything is removed afterwards. With reduced motion nothing moves: the mascot glows (over the mascot's own `filter`, which stays under
the glow) and the line is said; the party is a still row of mascots. `Kit.secrets.party()` starts it by code.

## app.json

One small file at the app's root that says what the app is. The schema and its checks are in [CONVENTIONS.md § 13](CONVENTIONS.md#13-appjson);
`node kit/tools/app-json.mjs` checks it and every place that repeats it, `--write` rewrites those places (marked regions in `index.html`
and `README.md`, the manifest's names and colours, the intro's `data-id`). `scripts/og.mjs`, `scripts/make-icons.mjs` and `scripts/new-app.mjs`
read it; `scripts/shelf.mjs` in the skeleton prints the rvlabs.app shelf (`projects.js`) from the apps' `app.json` files.

**Accepted differences.** `accept` maps an audit check id to a one-line reason, for a difference from the conventions the owner has
decided to keep:
```json
"accept": {
  "storage-prefix": "data stays under heladero.; renaming needs a migration",
  "mascot-file": "hub app: the mascot lives in shared/app.js"
}
```
`scripts/audit.mjs` then reports that check as `ACPT` (`"status": "ACCEPTED"` in `--json`, with `accepted` and what it `found`) instead of
FAIL, counts it apart (`accepted` in the summary), and exits 0 when nothing else fails. An entry for a check that does not exist, or
for a check that passes (or does not apply) now, is printed as a warning (`warnings` in `--json`): remove it, so the list never rots.
The check ids are the second column of the audit's output. Accept only what was decided on purpose; a FAIL you have not looked at is not one.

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
5. `npm test`, the audit from the skeleton, and a look at 360×640 and 390×844, light and dark.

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

## Upgrading from 1.0 or 1.1 to 1.2

Kit 1.2 is backwards compatible: an app that only syncs the new kit keeps working, except where the old behaviour was the bug.
Two things an app **may see** right after the sync, before touching its own code:
- The intro class on `<html>` is now `kit-intro`, not `intro`. kit.css hides the app by itself, so the hub still never flashes, but an
  app **test** that reads `classList.contains('intro')` must read `kit-intro` (or `Kit.intro.on`), and any app CSS written against
  `.intro …` for the intro (beyond the hide rule) must say `.kit-intro …`. To keep the old class exactly, put `data-class="intro"` on the tag
  (then keep your own hide rule, and `.intro` keeps clashing).
- What's new entries lose the app's `.card` look (they are `kit-news-item` now, drawn by kit.css). Want it back: `itemClass: 'card'`.

**Steps:** in the skeleton, `node scripts/sync.mjs ../<app>`; then in the app go through the list below, deleting each workaround the
app has (`grep` for the pattern given), bump the app version (sw.js changes), `npm test`, the audit, and a look at 360×640 and 390×844,
light and dark. A workaround that is not in the app needs nothing.

| # | Module | What 1.2 fixes | The workaround you can delete | What to write instead |
|---|---|---|---|---|
| 1 | secrets.js | Five quick taps were missed when the app redrew the mascot inside its own click handler. | Anything that keeps the tapped node alive for the kit: a redraw delayed with `setTimeout` / `requestAnimationFrame` only so the taps count, a tap counter of the app's own that calls `Kit.secrets.react(el)`, a `data-kit-mascot` wrapper added only to survive the redraw. | Nothing: `Kit.secrets.start({ mascot, line })` and redraw the mascot whenever you like. |
| 2 | core.js | `Kit.base` threw on `about:blank` and `data:` pages. | A `try { … } catch` around loading `kit/core.js` in an icon script, a fake `document.currentScript`, or a stub `window.Kit = { base: '' }` set before it. | Nothing: load it as it is. Use `Kit.url(path)` where you built `new URL(path, Kit.base)` yourself. |
| 3 | footer.js | It did not redraw on a language change; `before` was fixed HTML; no extra links; no version-only line. | `L.onChange(() => footer.render())` (grep `footer.render`; keep the calls made for other reasons, such as the news dot after the news load); re-mounting the footer to change `before`; links appended to `.kit-ver` by hand (grep `kit-ver`, `insertAdjacentHTML`); a hand-written version line for game pages. | `before: () => html`; `links: [{ label: { es, ca, en }, href }]` or `{ key, onClick }`; `Kit.footer.mount(el, { versionOnly: true })`. An app whose own language switch does not set `<html lang>` must set it (or keep its `render()` call). |
| 4 | intro.js | The class `intro` clashed with apps' own `.intro`; a held tap fell through to the page beneath; the session was marked as played even when the intro never played; no in-place intro. | `data-class="…"` set only to dodge the clash; the CSS hide rule `.intro body > :not(.intro-layer) { visibility: hidden; }` (kit.css has it now); a `click` blocker or `pointer-events` delay after skipping; a `sessionStorage.removeItem('<id>.intro')` on deep links; a hand-made in-place intro. | Nothing on the tag but `data-id` (and `data-inplace` for an in-place intro). Rename intro CSS/tests from `.intro` (on `<html>`) to `.kit-intro`; the layer's own class (`intro-layer`) is unchanged. In place: `Kit.intro.play({ html, into: '#hero', layerClass: 'hero-intro' })`. |
| 5 | kit.css | `.kit-glow` lost to the app's own mascot `filter`; kit text fell back to `--ink`, which some apps do not define. | A stronger `.kit-glow` rule of the app's (`.mascot.kit-glow { filter: … !important }`); `--ink` (or `--kit-ink`) defined only for the kit; per-element colour fixes for `.kit-sheet`, `.kit-toast`, `.kit-bk-msg`, `.kit-bk-hint`. | Nothing. Set `--kit-ink` / `--kit-card` / `--kit-muted` / `--kit-edge` only to give the kit colours other than your own tokens. With no tokens at all the kit uses `Canvas` / `CanvasText` / `currentColor`. |
| 6 | season.js | A hat rose above the mascot's box and hid what was above it. | A fixed `margin-top` / `padding-top` on the mascot holder or the hero for the hat, a `[data-season] .hero { … }` rule, or a smaller `head.w` / lower `head.y` than the head really has, set only to keep the hat inside. | `.your-holder { padding-top: var(--kit-hat-room-px, 0px); }` (or `calc(var(--kit-hat-room, 0) * <mascot height>)`), then put the anchors back where the head really is (check the contact sheet). If the measured room is wrong for one pose or season: `"room"` in `app.json` `costume` (a share of the height; per season `{ "christmas": 0.25 }`, also inside `poses` / `seasons`). |
| 7 | news.js | Entries were `li.card`, caught by the app's `.card` rules and scripts. | Rules that undo `.card` inside What's new (`.news li.card { … }`, `.kit-news .card { … }`), `:not(.kit-news *)` guards in scripts that select `.card`, a post-render `classList.remove('card')`. | Nothing; style `.kit-news-item` (or `.news li`) if you want another look, or `Kit.news.create({ …, itemClass: 'card' })` to keep your card look on purpose. A line under the title: `news.page(view, { subtitle })` / `news.sheet({ subtitle })`. |
| 8 | backup.js | No way to save data outside localStorage; fixed icons; a technical count line. | A wrapper that adds IndexedDB data to the file after `exportFile()` or reads it before `importFile()`; a `setTimeout` before the reload; CSS or DOM code that strips the 💾 / 📂 icons; a `Kit.strings({ bkCounts })` override written only to make the line plainer. | `Kit.backup.start({ collect, beforeRestore, restore, icons: { export: '', import: '' }, counts })` (above). Delete the `bkCounts` override if it was only for plain words: the default is plain now. |
| 9 | speech.js / kit.css | `.kit-sp-pick` had no styles and ran off the sheet at 150 % text. | App CSS for `.kit-sp-pick` that only made it fit (`max-width`, `min-width: 0`, `width: 100%`, `flex`). | Nothing; restyle it through the tokens if you want another look. |
| 10 | scripts/audit.mjs | It counted `scripts/test-phone.mjs` as a pure test; it failed a deliberate title without the mascot; it missed `max-height` outside the main stylesheet. | A renamed browser test (`test-phone.mjs` → `test-browser-phone.mjs`) or a dummy pure test file kept only for the audit; a `max-height` media query copied into `style.css` only for the audit; a ` · Mascot` added to a title against the app's will. | Name tests as you like (a script that drives Chrome is a browser test). Set `app.json` `"title"` to the exact title (`node kit/tools/app-json.mjs --write` writes it). Keep the `max-height` rules where they belong (any `.css` in the app counts, `kit/`, `docs/` and `node_modules/` excepted). |

### Things the trials taught
- An app's own backup file in the older shape (`{ app, version, at, data }`) imports as it is: no migration.
- Apps whose mascot has no `pose-*` class (Duro, Bolo's moods) set `costume.pose` to their own pattern, or use one anchor for all poses.
- An SVG without `xmlns` (Duro) still rains in the party: the kit adds it.
- Apps that keep plain-string values (not JSON) round-trip through `raw` unchanged.
- A tilted or translated head group: set `into` to that group and give the anchors in its own coordinates (heladero's `.hl-head` is centred on 0,0).

## Upgrading from 1.2.0 to 1.2.1

Backwards compatible: an app that only syncs keeps working. In the skeleton `node scripts/sync.mjs ../<app>`, then in the app:

| # | Module | What 1.2.1 fixes or adds | The workaround you can delete | What to write instead |
|---|---|---|---|---|
| 1 | kit.css (`.kit-sp-pick`) | Inside a box sized to its content (a grid, a fieldset, an inline-block) the voice `<select>` still grew to its longest voice name and ran off the screen at large text. It now has `width: 100%`, so it can never be wider than its box. | padel-score: the `.voice-pick` grid workaround in `style.css` (`.voice-pick { display: grid; grid-template-columns: minmax(0, 1fr); … min-width: 0 }`, `.voice-pick .kit-row { … }`, `.voice-pick select { flex: 1 1 100%; … }`). Keep only what is the app's own look (the hint's colour and size), if anything. | Nothing. Check the settings screen at 360×640 with text at 160 %. |
| 2 | footer.js | The unseen-news dot carried the plain class `dot` as well as `kit-dot`, so an app's own `.dot` rules styled it. | economics-game: the `.dot` reset written only for the footer (a rule that undoes the app's `.dot` inside `.kit-ver` / `.kit-news-link`). Tests that look for `.foot .dot` must look for `.kit-dot`. | Nothing; `.kit-dot` is drawn whole by kit.css. Restyle `.kit-dot` if you want another dot. |
| 3 | backup.js | No way to take over a chosen file that is not a backup. | bitacora: the capture-phase `document.addEventListener('change', …, true)` in `app.js` that catches `.kit-bk-import input[type=file]`, stops the event and opens a journal file itself. | `Kit.backup.start({ …, accept: async (file, parsed, { close }) => { if (!App.journalFile.is(parsed)) return; close(); App.journalFile.open(file); return true; } })`. `share.js` may keep calling `Kit.backup.importFile(file)` for a full backup chosen on the first page (the hook returns nothing for it; or pass `{ accept: false }`). |
| 4 | tools/app-json.mjs, scripts/audit.mjs | A known difference had no way to be marked as accepted, so the audit never came out clean. | Nothing to delete. | `app.json` `accept: { "<check id>": "why" }` (above, "Accepted differences"). The owner's decisions: `storage-prefix` in heladero-loco, laboratorio-mellis and economics-game (the storage names stay); `mascot-file` in economics-game and laboratorio-mellis (the mascot stays inside the shared app file). Write the reason in one plain line. |

**The smallest supported screen** ([CONVENTIONS.md § 10](CONVENTIONS.md#10-smallest-supported-screen)): the floor is 360×640 in portrait
and 640×360 in landscape; below it nothing is tested and nothing needs fixing. The audit's old `short-screens` check (a `max-height`
media query around 700 px) is gone; the new `smallest-screen` check (safe) wants the floor in the app's browser tests. In each app:
1. In the browser test (`scripts/test-browser.mjs`, or `test-phone.mjs`), check every screen at `[360, 640]`, `[390, 844]`, `[412, 915]`,
   `[640, 360]` and `[844, 390]`, light and dark (the audit reads sizes written `[360, 640]`, `{ width: 360, height: 640 }` or `'360x640'`).
   Replace the 320×568 and 568×320 runs (keeping 375×667 as an extra is fine).
2. Text size: the same "nothing cut off, nothing sideways" check with text at 130 % on 360×640 and at 160 % on 390×844. Set it the way
   the skeleton does: `(await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: Math.round(16 * pct / 100), fixed: Math.round(13 * pct / 100) } })`
   before the page loads (it is the browser's text-size setting). It only reaches font sizes in `rem`/`em`: a `font: 16px …` on `html` or
   `body` must become `1rem` (same size at 100 %).
3. One screen: for each screen meant to be one screen (a game question, a scoreboard, a player), at 360×640 with normal text, assert its
   main action is inside the viewport and above the bottom nav without scrolling (the skeleton's `onScreen()`).
4. Fix what fails at the floor (the skeleton's top bar needed `flex-wrap: wrap` for 160 % text). A `max-height` media query kept only for
   the old audit check can go, unless it is what makes the floor fit.
5. Bump the app version (sw.js changes), `npm test`, and the audit from the skeleton: `smallest-screen` and `kit-current` pass.
