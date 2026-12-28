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
| `turn.js` | "Turn your phone" (1.8): the one screen a phone sees on its side, and the app rests under it. Loading it is all; `<html data-sideways>` where the app is played sideways. |
| `update.js` | Registers the service worker; checks on return; reloads once when a new version takes over, never while busy. |
| `install.js` | The install button, and the iPhone or browser-menu steps where the browser cannot prompt. |
| `i18n.js` | ES/CA/EN: the saved choice, else the phone's languages in order, else English; the language switch (built by the kit); `<html lang>`. |
| `news.js` | What's new for players (with the unseen dot) as a page or a sheet, and `CHANGELOG.md` rendered in the app. |
| `footer.js` | The quiet footer line (version, What's new, More, RV Labs) with the share and install buttons, and the More sheet (`Kit.more`). |
| `backup.js` | Export the player's data to a file (share sheet or download) and import it back, with checks and a confirmation. |
| `season.js` | Seasonal costumes on the mascot: Santa hat, party hat, rose, witch hat, sunglasses. |
| `secrets.js` | Five quick taps on the mascot; the Konami code or a long press on the version starts the party. |
| `kit.css` | The styles of all of the above, `--kit-rim` (1.4): the mascot's thin warm rim for a dark background, and the language switch (`.kit-langs`, 1.5), the speech bubble (`.kit-bubble`, 1.5), `.kit-tap` (1.6.1): a 44 × 44 tap on any link or button, nothing drawn or moved. |
| `VERSION`, `MANIFEST.json` | The kit's version and a SHA-256 for every file. |
| `tools/check.mjs` | Checks that `kit/` is an untouched copy (the app's CI runs it). |
| `tools/app-json.mjs` | Checks `app.json` and every place that repeats it; `--write` rewrites those places (`CNAME` too, since 1.5.1). |
| `tools/costumes.mjs` | A contact sheet of the mascot in every costume and pose, light and dark, to tune the costume anchors. |
| `tools/icons.mjs` | The app's icons and its portrait (1.4), drawn from the mascot the same way in every app: `npm run icons`. |
| `tools/langs.mjs` | The language rule as a check (1.5): no language buttons or switch styles of the app's own, no `fallback`. Used by `validate.mjs` and the audit. |
| `tools/bubble.mjs` | The bubble rule as a check (1.5): no bubble tail of the app's own, no outline, fill, radius, shadow or padding written on the kit's bubble. Used by `validate.mjs` and the audit. |

| `speech.js` | The voice: a recorded clip when the line has one, else the phone's best voice; a voice picker for More. Works alone. |
| `tools/speech.mjs` | Records the app's lines with an open-source voice (Piper or, since 1.6, Kokoro) into `speech/`, with a delivery per sentence and respellings for the voice (1.6); `--check` is part of `npm test`. |
| `sound.js` | The sound identity (1.3): the mascot's jingle and a shared palette (success, error, win, notice, pop) synthesised with Web Audio, in the app's timbre, plus vibration. Moments only, behind the app's mute. Works alone. |
| `share.js` | Share cards (1.3): the mascot, a headline, a big value and a few lines drawn on a canvas in the app's colours, with the app's name and address; a preview sheet with Share and Save. |
| `tools/release.mjs` | Releases a new app version (1.3): `VERSION`, the `sw.js` cache and a `CHANGELOG.md` entry, in one go; fails loudly instead of guessing. |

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
  <script src="kit/turn.js"></script>                          <!-- 1.8: upright on phones; it starts by itself -->
  <script src="kit/update.js"></script>
  <script src="kit/install.js"></script>
  <script src="kit/i18n.js"></script>
  <script src="kit/news.js"></script>
  <script src="kit/footer.js"></script>
  <script src="kit/backup.js"></script>
  <script src="kit/season.js"></script>
  <script src="kit/secrets.js"></script>
  <script src="kit/sound.js"></script>                         <!-- 1.3, optional: the jingle and the palette -->
  <script src="kit/share.js"></script>                         <!-- 1.3, optional: share cards -->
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

### turn.js (1.8)
The apps are upright on phones ([CONVENTIONS.md § 10](CONVENTIONS.md#10-smallest-supported-screen)). A phone on its side gets one screen: the mascot, a phone that turns, "Turn
your phone upright!". Upright again, she is exactly where she was. Load the script on every page, after `core.js`; there is nothing to start.

**Played sideways on purpose:** the attribute `data-sideways` on `<html>`; while it is there the screen never shows.
```html
<html lang="es" data-sideways>                                             <!-- a whole app, or one page of a hub -->
<script>document.documentElement.toggleAttribute('data-sideways', true)</script>   <!-- one moment; false when it is over -->
```
An app that is all sideways needs only the attribute, not the script: the audit then knows which kind of app it is.

**While it is up the app rests**, as if the phone had been put away, and nothing in the app has to know about phones on their side:
- `document.hidden` is `true`, `visibilityState` is `'hidden'`, and one `visibilitychange` fires each way: a game that pauses when the
  phone is put away pauses here, unedited. The app never sees a second one meanwhile (the phone put away and taken out while it is up),
  and `Kit.update` does not take it for a return to the app, so turning the phone never starts a reload.
- `requestAnimationFrame` gives no frames, as in a hidden page; the ones asked for come when the phone is upright again.
- `Kit.speech` goes quiet without ending its line (no `onEnd`) and says it again, from its start, afterwards. A jingle stops; `Kit.sound`
  plays nothing. `speechSynthesis` is cancelled too, for an app that speaks without the kit.
- **What goes on in a hidden page needs the plain signal**: a recording, a clock on `setTimeout` or `setInterval`, an `Audio` of the
  app's own, a line said with `speechSynthesis`. It fires on `document` at the same two moments, and never when the screen is not loaded:
```js
document.addEventListener('kit-turn', (e) => { if (e.detail.up) recorder.stop(); });   // e.detail.up: it shows, or it is gone. Kit.turn.up: now
```
**Why it pretends:** every game that rests already listens to `visibilitychange` and reads `document.hidden`; a signal of our own alone
would mean editing each one, and forgetting some. The pretence is complete (both properties, one event each way, no frames) and lasts only while
the screen is up: upright, nothing of the browser's is replaced (only `cancelAnimationFrame` stays wrapped after a first turn).

**A phone on its side** is a screen under 600 px on its short side, a touch screen, a landscape window 500 px tall at most and wider than the
phone's short side. So never a tablet or a computer, nor an upright phone whose keyboard makes the window short.

**The mascot** is `Mascot.svg('idle')`, dressed for today when `season.js` is on. A hub that draws its own says how once:
`Kit.config({ mascot: (pose) => twins(pose) })` (or an SVG string). With none, the phone and the sentence take the whole screen.
**The look** is the app's `--bg`, `--ink`, `--brand` and `--halo`; `--kit-turn-bg` (any background), `--kit-turn-ink` and `--kit-turn-accent`
change only this screen (an app whose `--ink` is an outline colour and not its text sets `--kit-turn-ink`). The sentence is the string `turnPhone`.
It is a modal `<dialog>` (`.kit-turn`): over every sheet, nothing under it can be tapped, focused or read aloud, and the focus and
every scroll position go back.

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
The choice is saved under `lang`. Creating it sets `<html lang>` to the language it picked.

**The first open** (1.5): the saved choice wins. Otherwise the phone's preferred languages (`navigator.languages`, else
`navigator.language`) are walked in order, and the first whose primary tag is `ca`, `es` or `en` wins (any region: `es-MX` and
`es-419` are Spanish, `en-GB` is English). When none is, **English**, never the app's own default: a French phone opens in English, a
French phone with Spanish second opens in Spanish. An app without one of the three skips it and goes on down the phone's list; with
none left, English, else its first language. `Kit.i18n.pick(saved, phone, langs)` is the rule, pure, for tests. The `fallback` option
(the app's default, before 1.5) is ignored, and the audit's `lang-detect` check fails an app that still passes it. Two things stay
apart from this: a **string** missing in the current language falls back to ES (the source language), then EN, then CA; and app.json
`lang` is still the language of `<html lang>` in the page before the script runs (and of the manifest).

**The switch** (1.5): `L.switcher(el)` builds the buttons itself, replacing whatever is inside `el`, so leave it empty:
`<div class="langs kit-langs"></div>` (the class `kit-langs` in the markup keeps its place in the top bar before the script runs;
`langs` is the skeleton's own name for it, any name works). Always **CA · ES · EN**, whatever order `langs` has, and only the app's
languages. Each is `<button type="button" data-lang="ca" lang="ca" aria-label="Català" aria-pressed="…">CA</button>` (the class
`active` too, on the current one); the group gets the class `kit-langs`, `role="group"` and the label `langsLabel` (Idioma,
Language) in the current language. Never put anything else in it (a mute button goes beside it, not inside).

`kit/kit.css` owns its shape: one row, every button the same width, **40 px tall and at least 44 px wide**, each taking a tap of
**44 × 44** (an invisible `::after` that grows only up and down, so the tap areas never overlap), a focus ring, the current one in the
pressed colours. It fits a top bar at 360 px next to a brand and a mute button, at 130 % text too. Its size is not a token: it is the
same in every app. The app sets only its look, with these custom properties (on `:root` or on the group), each with a default:

| Token | Default | What it is |
|---|---|---|
| `--kit-langs-gap` | `0px` | `0`: one joined pill (the outline, background and shadow are the group's; the end buttons follow its corners). More than 0: separate buttons, that far apart, each with its own outline and shadow. |
| `--kit-langs-radius` | `999px` | The corners (of the pill, or of each button). A length. |
| `--kit-langs-edge` | `--kit-edge`, `--edge`, `currentColor` | The outline's colour. |
| `--kit-langs-edge-width` | `2px` | The outline's width (`0px`: none). |
| `--kit-langs-bg` | `--kit-card`, `--card`, `Canvas` | A button at rest. |
| `--kit-langs-ink` | `--kit-ink`, `--ink`, `CanvasText` | Its letters. |
| `--kit-langs-on-bg` | `--kit-accent`, `--brand`, `#0000a8` | The current language's background. |
| `--kit-langs-on-ink` | `--kit-on-accent`, `--on-brand`, `#fff` | Its letters. |
| `--kit-langs-shadow` | `none` | A `box-shadow` (the pill's, or each button's). |
| `--kit-langs-font` | `inherit` | The font family. |
| `--kit-langs-weight` | `800` | The font weight. |
| `--kit-langs-size` | `0.78rem` | The font size (keep it in rem: it follows the phone's text size, and the box stays 40 × 44). |
| `--kit-langs-tracking` | `normal` | Letter spacing. |
| `--kit-langs-ring` | `currentColor` | The keyboard focus ring. |

**One button's own look** (1.6.1), set on that button, not on the group: a flag per language, a colour per language.

| Token | Default | What it is |
|---|---|---|
| `--kit-lang-bg` | `--kit-langs-bg` (in a joined pill: the pill's) | That button at rest. Any `background`: a colour, gradients, an image (`url(…) center / cover`), several layers. |
| `--kit-lang-on-bg` | `--kit-langs-on-bg` | That button when its language is the current one. |
```css
.langs > [data-lang="ca"] { --kit-lang-bg: var(--flag-ca); }
.langs > [data-lang="es"] { --kit-lang-bg: var(--flag-es); --kit-lang-on-bg: linear-gradient(#0004, #0004), var(--flag-es); }
```
Custom properties on `[data-lang]` buttons are the one thing the `lang-switch` check lets an app write there. `--kl-bg` on a button
(the kit's internal resting background, which laboratorio-mellis set before there was a token) keeps working as it did; new code uses `--kit-lang-bg`.

The skeleton's whole switch style: `.langs { --kit-langs-shadow: 2px 2px 0 var(--edge); --kit-langs-on-bg: var(--cyan); --kit-langs-on-ink: #14124a; }`.
The app may place the group (`margin`, `order`, `flex`, `align-self`), and nothing more: no rule of its own on the buttons, their
`::after`, or the group's display, border, background, padding or overflow. The kit's selectors are a little heavier than `.langs button`
so an old rule cannot reshape it, and `kit/tools/langs.mjs` (the skeleton's `validate.mjs` and the audit's `lang-switch` check) fails an
app that writes `data-lang` buttons or styles the switch itself.

### The speech bubble (kit.css, 1.5)
One bubble for every mascot: the kit draws it, the app gives it its look. No script: a class and an attribute.
```html
<p class="bubble kit-bubble" data-tail="left" id="bubble">¡Hola!</p>   <!-- the app's own class may stay beside kit-bubble -->
```
`data-tail` is the side the tail is on: `left`, `right`, `top`, `bottom`, or `none` (the same as no attribute: no tail). `--kit-tail-at`
is where the tail's middle is along that side, **a fixed length** from the top (a `left` or `right` tail) or from the left (`top`, `bottom`),
measured from the outside of the outline: set it to where the mascot's mouth is, and the tail stays there whether the line takes one line
or three. Never 50 %: a side tail centred on a side that grows with the text slides away from the mouth. (A `top` or `bottom` tail on a
bubble whose width is set by the layout, not by its text, may take a percentage, a `calc()` with one (`calc(100% - 34px)`: 34 px from
the right end) or a value set from a script: that side does not grow. A percentage is of the bubble's inside width, and since 1.6.1 it
only places the tail: the room the kit keeps for the tail is then the default's, never a share of the bubble's parent.)
The kit keeps the tail clear of the corners (at least the radius + 12 px from each end, so with `--kit-bubble-radius: 18px`, 30 px), and
makes a side with a tail long enough for it, so a one-line bubble is never too short to hold the tail where a three-line one has it.

The tail is two triangles drawn behind the text, `::before` in the outline's colour and `::after` in the fill, which covers the outline
where they meet: no seam, no gap and no doubled line, with outlines from 1 to 4 px (fractions too) and radii from 6 to 22 px. They have no
text and take no taps: nothing for a screen reader, which reads the bubble's text as before (keep the bubble's own semantics: the
skeleton's is a `<p>` inside the `aria-live` view). The tail is 11 px deep: leave 12 px or more between the bubble and what it points at.

The app sets only its look, with these custom properties (on `:root`, on its bubble's class, in a media query), each with a default:

| Token | Default | What it is |
|---|---|---|
| `--kit-tail-at` | `28px` | Where the tail's middle is along its side (above). A length. |
| `--kit-bubble-edge` | `--kit-edge`, `--edge`, `currentColor` | The outline's colour. Opaque: a see-through one shows two small darker specks where the tail meets it. |
| `--kit-bubble-edge-width` | `2px` | The outline's width. |
| `--kit-bubble-bg` | `--kit-card`, `--card`, `Canvas` | The fill. **Opaque**: the tail's fill must cover the outline. A see-through colour is laid over `Canvas` (white, or black in dark mode), so the bubble looks solid rather than showing a line through the tail. |
| `--kit-bubble-ink` | `--kit-ink`, `--ink`, `CanvasText` | The letters. |
| `--kit-bubble-radius` | `18px` | The corners. One length. |
| `--kit-bubble-shadow` | `none` | The shadow, as **`drop-shadow()` filter functions**, not a `box-shadow`, so the tail has it too. |
| `--kit-bubble-pad-y`, `--kit-bubble-pad-x` | `10px`, `14px` | The room round the text, inside the outline (what `padding` was). |
| `--kit-bubble-font` | `inherit` | The font family. |

**The shadow, from the `box-shadow` most apps have:** a hard one converts as it is, `box-shadow: 3px 4px 0 var(--edge)` →
`--kit-bubble-shadow: drop-shadow(3px 4px 0 var(--edge))` (the skeleton's `--pop`). A soft one takes **half the blur** and no spread:
`0 6px 18px rgb(0 0 0 / 18%)` → `drop-shadow(0 6px 9px rgb(0 0 0 / 18%))`. Several are written one after the other, but each one also
shadows the ones before it: keep one. An `inset` shadow or a spread has no `drop-shadow()`: leave it out.

The app places the bubble and sets its letters with plain CSS on its own class: `margin`, `flex`, `grid-*`, `width`, `max-width`,
`align-self`, `position` (`absolute` too), `font-size`, `font-weight`, `line-height`, `text-align`, and a `transform-origin` or an
`animation` of its own for a first entrance. It never sets the bubble's `border`, `background`, `border-radius`, `box-shadow`, `filter`,
`padding`, `overflow` or `clip-path`, nor anything on its `::before` and `::after`: `kit/tools/bubble.mjs` (the skeleton's
`validate.mjs`, and the audit's `bubble` check) fails an app that draws its own tail or reshapes the kit's bubble, through `.kit-bubble`
or through any class that sits beside it in the markup. The kit's selectors are a little heavier (`.kit-bubble[class]`) so an old rule
does not reshape it by accident.

**Whole words** (1.6.1). The bubble's smallest width is its longest word, never one letter (`overflow-wrap: break-word`): a bubble
sized by its text (`width: fit-content`, `position: absolute`, a `min-content` or `auto` grid track, a column with `align-items: center`)
keeps its words, and a word breaks only where it is longer than the room the layout gives. The kit caps the bubble at its container's
width (`max-width: 100%`, an app's own `max-width` wins), so a word longer than the whole line breaks rather than carry the bubble off it.
**The room beside the mascot is the layout's choice, not the kit's**: `min-width` stays 0, so in a row whose mascot keeps its size
(`var(--pip) minmax(0, 1fr)`, the mascot `flex: none`) the bubble takes what is left, and a word longer than that breaks; it never pushes
the row off the screen (a kit that let words push measured laboratorio-mellis' cheetah and puppets running 15 to 28 px off at 130 % text, with
its own «L'extraterrestre»). Size the mascot so the longest word of its lines fits beside it at 360 px and 130 % text (the skeleton's
browser test puts every line of `data/lines.json` in the hub's bubble and fails on a broken word). Where the words should win over
the mascot, say so in the layout: `grid-template-columns: minmax(<smallest>, <mascot>) minmax(min-content, 1fr)` (the mascot gives way
to the longest word, down to its smallest; keep the smallest low enough that mascot and word fit at 360 px), or `min-width: auto` on the
bubble's own class in a flex row whose mascot can shrink. Mind the tail: a mouth measured from the mascot's set width moves when it shrinks.

**The pop**: add the class `pop` when the bubble says something new, the way the apps already do
(`b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');`). The bubble grows out of its tail in 0.35 s; with
`prefers-reduced-motion` nothing moves: no animation at all, so no delay either. The app's own `.bubble.pop { animation }` rule can go (the kit's wins over it anyway).
An entrance of the app's own (the hub sliding in) is the app's to switch off with reduced motion:
`animation: none`, not a shorter one, or the bubble sits a few pixels off for the length of the delay (CONVENTIONS § 9).

**Aiming the tail at the mouth.** The tail stays put inside the bubble; the bubble must stay put beside the mouth too. A bubble centred on
the mascot (`align-items: center`) grows up and down from its middle, so a tail at a fixed distance from its top still drifts half the
growth. Put its top at a fixed point instead: `align-self: start` and `margin-top: <mouth's distance from the row's top> − --kit-tail-at`.
When the mascot's top moves (a seasonal hat's room, `--kit-hat-room-px`, is padding on the mascot), measure from its feet, which do not
move: the skeleton's hero is a grid whose middle row runs from the mouth to the feet, so the bubble starts at the mouth:
```css
.hero { --pip: clamp(112px, 40vw, 200px); --mouth: calc(var(--pip) * 0.39);   /* Pip's mouth: 39 % of his width above his feet */
  display: grid; grid-template-columns: var(--pip) minmax(0, 1fr); grid-template-rows: auto var(--mouth) auto; align-items: start; column-gap: clamp(13px, 3vw, 18px); }
.mascot { grid-row: 1 / 3; align-self: end; }
.bubble { grid-row: 2 / 4; margin-top: calc(-1 * var(--kit-tail-at)); --kit-tail-at: 30px; }   /* a long line grows the bubble down */
```
The mouth's height comes from `mascot.js`: the `.mascot-mouth` group's middle in the viewBox (Pip: y ≈ 142 of 220, so 78 / 220 × 1.1 of
his width above his feet). The skeleton's browser test checks the tail against the mouth's real position, bare and in a hat.

**No helper script.** There is nothing to compute at run time: the side is an attribute, the place a custom property, the pop a class the
apps already toggle. A bubble whose tail follows something that moves (cami-a-lluc's walker) sets `--kit-tail-at` from its own script.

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
- **Share the app** (1.9.0): every footer has a "Share" button beside the install button (they wrap where they do not fit), with the same
  classes (`installClass`). It opens the phone's share sheet with the app's name and its front page (`Kit.base`: never the screen she is on, a
  query or anything of the player's); where there is none, both are copied and a toast says so. `share: false` only where the app has its own
  beside the footer (laboratorio-mellis); `share: { name, text, url }` changes what it sends; `Kit.strings({ saText })` its words.
  `Kit.shareApp({ name, text, url })` does the same from any other tap: a screen with no footer has its own button for it (excursions' home).
  It needs no `share.js` (that one makes picture cards of a result).

The unseen-news dot is `<i class="kit-dot">`, drawn whole by kit.css (since 1.2.1 it no longer also carries `dot`).
- **It redraws itself on a language change** (it watches `<html lang>`, which `Kit.i18n` sets, as should any app's own switch):
  no `L.onChange(() => footer.render())` needed. `lang: false` turns that off; `footer.stop()` stops it. Call `render()` for anything
  else that changed (the news were seen, the data behind `before` changed).
- `before`: HTML above it all, or a function that returns it, called on every draw (so it follows the language too).
- `links: [{ label | key, href | onClick }]`: extra links on the line, after More and before RV Labs. `label` is plain text or
  `{ es, ca, en }`, `key` a kit string (`Kit.strings`). With `href` it is `<a class="kit-link">` (`http…` opens a new tab), and `onClick`
  runs too if given; with `onClick` alone it is `<button class="kit-link kit-link-btn">`, drawn like the More button.
- `versionOnly: true`: `before` and `<p class="ver kit-ver"><span class="kit-ver-name">Name v1.2.0</span></p>`, nothing else (a game page in a hub).
- **Separators** (1.3.2): each ` · ` is ` <span class="kit-sep" aria-hidden="true">·</span> ` (the same text, the dot in a span). The line breaks
  exactly where it did; a separator left at the end or the start of a line is hidden there (`.kit-sep-cut`, `visibility: hidden`, so it
  keeps its place and nothing moves). The footer measures itself again when its width, the text size or a web font changes
  (a `ResizeObserver`, `document.fonts`); `footer.tidy()` does it by hand. `innerText` leaves a hidden one out; `textContent` is as before.
- **Tap areas** (1.3.2): the footer's links and buttons (What's new, More, `links`, RV Labs) and the install button take a tap of about
  44 × 44 px without moving or resizing anything: an invisible `::after` around each one, sized by `footer.js` (`--kit-hit-t/r/b/l` on the
  element; 0 until measured). It grows only into free room: never over another link, the version (its long press), a link of the app's
  in `before`, or past the footer's own free space (the gap to the box above it and the end of the page, so the page never grows). Two
  links share the gap between them by what each needs (a link with room on its other side takes little of it). A link that wraps over
  two lines keeps its own box, and counts as one box per line for its neighbours. The kit's rules have no specificity (`:where()`): an app's own `::after` on the same element wins.
  The pure part: `Kit.footer.desire(box, region, others)` and `Kit.footer.reach(box, region, others)` → `{ t, r, b, l }`.
- **Any link or button of the app's** (1.6.1): `class="kit-tap"` gives it a tap of at least 44 × 44 without changing how it looks or
  where anything sits: an invisible `::after` centred on it, `inset: min(0px, calc(50% - 22px))`, so it grows only where the control is
  smaller than 44 px (a 20 px tall name in the top bar: 12 px above and below; a 120 px wide one: not sideways). It works on an inline
  link too (`<h1><a class="brand kit-tap">`). It makes the control `position: relative` (`:where()`, no specificity: an app's own
  `position` or `::after` on it wins, and then it is the app's). Leave 44 px of room around the control's middle: the area never covers a
  neighbour's tap only if there is room. The usual one: the app's name in the top bar, `<a class="brand kit-tap" href="#/">`.
- **The sheet's close button** (`.kit-sheet-x`, 36 × 36 in the kit) takes a tap of 44 × 44 whatever size it is drawn at (a `::after`
  with `inset: min(0px, calc(50% - 22px))`; the sheet's header has the room). An app's own `.kit-sheet-x::after` wins.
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
- **One pose in one season** (1.3.2): `"poses": { "cheer": { "seasons": { "christmas": { "head": { "x": 96 } } } } }`, or the same written
  `"seasons": { "christmas": { "poses": { "cheer": { … } } } }`. Each layer goes over the one before, anchor by anchor (an anchor's
  fields merge): the costume, then `poses.<pose>`, then `seasons.<season>`, then `poses.<pose>.seasons.<season>`, then
  `seasons.<season>.poses.<pose>`, which wins when both say the same thing. Anything goes in it (`head`, `eyes`, `hand`, `mode`, `room`,
  `off`). A costume without these keys gives exactly what it gave before. `costumes.mjs` labels such a cell "(own anchor)".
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

### sound.js (1.3)
The app's sound identity: **the mascot's jingle**, a 1 to 2 second motif that belongs to the character like its colours and its
voice, and a shared palette that every app has, played in the app's own timbre so each app sounds like itself. Everything is
synthesised with the Web Audio API: no files.
```js
Kit.sound.start({ muted: () => Sound.muted });   // the app owns the mute; the kit asks on every play
Kit.sound.play('jingle');                        // → ms it lasts (0 when nothing plays). Returns at once, never throws
Kit.sound.lead('win', () => App.say('win'));     // the sound, then the line: a jingle never talks over the voice
setTimeout(() => speak(text), Kit.sound.left()); // or: a line waits for whatever kit sound is still playing
Kit.sound.vibrate('success'); Kit.sound.stop(); Kit.sound.unlocked; Kit.sound.context; Kit.sound.output;
```
| Name | What it is | Where an app plays it |
|---|---|---|
| `jingle` | the mascot's motif (`app.json` `sound.jingle`) | a tap on the mascot; the end of every win |
| `win` | a bigger fanfare that ends on the jingle | a real win: a match, a level, everything found |
| `success` | two rising notes | a right answer, a discovery, a set done |
| `error` | two falling notes | a wrong answer, something that failed |
| `notice` | a soft ding | a note worth hearing: a timer, the sound switched on |
| `pop` | a quick sweep | a small moment of the app's own (a bubble, a card turned) |

**The rules the kit keeps** (CONVENTIONS § 14):
- **Moments only.** The kit never attaches a sound to anything; the app plays these at moments. Ordinary button taps stay silent.
- **The app's mute.** `muted()` is asked on every play: while it says true nothing sounds and nothing vibrates. Switch the mute
  on and call `Kit.sound.stop()` to cut what is playing.
- **Not before the first tap.** The kit listens for the first gesture (on touch screens the lift counts, not the press) and creates
  or resumes the AudioContext there. A play before it does nothing and returns 0.
- **Not over the voice.** While `Kit.speech.talking`, a play is skipped (returns 0) unless `{ overSpeech: true }`. To have both, play the
  sound first and say the line after it: `Kit.sound.lead(name, say)`, or wait `Kit.sound.left()` before speaking (the skeleton's `sound.js`).
- **Not on top of itself.** A sound still playing is not started again (five quick taps play one jingle); `{ again: true }` forces it.
  `play()` then returns the ms it has left.
- **One kit sound at a time** (1.3.1). A kit sound asked for while a *different* kit sound is still playing takes over: the older one
  fades out in 60 ms and the newer one plays whole (an `error`, then a tap on the mascot: the jingle, not both on top of each other).
  Nothing goes missing: the newer sound always plays and returns its full length, and `left()` is then the newer one's. To have two
  sound together as in 1.3.0: `Kit.sound.start({ overlap: 'mix' })`, or `play(name, { overlap: 'mix' })` for one moment. The app's own
  Web Audio is never touched.
- **The iPhone's silent switch** silences Web Audio the way Safari decides. The kit never works around it (no silent `<audio>` trick).
- **Vibration** (`navigator.vibrate`, Android; a no-op on iPhone and desktop) comes with the same moments, in a short pattern that
  follows the sound (a pulse per note of the jingle). `vibrate: true` (default): only with the sound, never while muted.
  `vibrate: false`: never. `vibrate: () => settings.vibrate`: the app's own vibration setting, which then vibrates even while the
  sound is muted, because the player asked for it separately. Per play: `play(name, { vibrate: false })`.

**Next to an app's own audio** (economics-game's music room, laboratorio-mellis's and heladero-loco's own effects):
```js
// One AudioContext for both: hand the kit yours, and the bus its sounds should join (so your master volume and mute reach them).
Kit.sound.start({ muted: () => App.muted, context: () => audio.ctx, destination: () => audio.sfxBus,
  onPlay: (name, ms) => music.duck(ms) });            // lower the music while a kit sound plays
// A duck, in the app's own music code:
music.duck = (ms) => { const g = music.gain.gain, t = audio.ctx.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(0.25, t, 0.05); g.setTargetAtTime(1, t + ms / 1000, 0.25); };
// Or the other way round: lower the kit under the music.
Kit.sound.output.gain.value = 0.4;
```
`context` and `destination` may be functions: they are called at the first tap, after the app has made its own context. Keep the
app's own effects for what they do best and use the kit's names for the moments (jingle, win, success, error), so every app has them.

**`app.json` `sound`** (optional; `kit/tools/app-json.mjs` checks it):
```json
"sound": {
  "timbre": "glass",
  "jingle": { "notes": "E5:0.5 G5:0.5 C6:0.5 B5:0.25 C6:0.25 E6:1.5", "tempo": 190 },
  "transpose": 0
}
```
- `jingle.notes`: space-separated tokens, or a list. A note with its octave (`C5`, `F#4`, `Bb3`; A4 is 440 Hz), a chord (`C5+E5+G5`) or a
  rest (`r`), each followed by `:beats` when it is not one beat (`:2`, `:0.5`, `:1/2`). `tempo`: beats per minute, 40 to 400 (default 180).
  `wave` (optional): `sine`, `triangle`, `square` or `sawtooth`. The whole motif must last 0.3 to 2.5 s (1 to 2 s is the aim).
- `timbre`: how every sound of the app is played. `soft`, `glass`, `bell`, `chime`, `pluck`, `wood`, `chip`, `brass`, `organ`, or
  `{ "base": "bell", "release": 1.2, "attack": 0.01, "partials": [[2, 0.3]], "filter": 2000, "gain": 0.8, "wave": "triangle" }`.
- `transpose`: whole semitones (−12 to 12) for the **shared sounds** (`success`, `error`, `notice`, `pop` and the fanfare that opens `win`), to
  put them in the jingle's key. **It never moves the jingle**, nor the jingle at the end of `win`: a jingle plays exactly as written, and the
  apps wrote theirs that way (laboratorio-mellis, economics-game and bitacora wrote theirs in D, with `transpose: 2` for the rest). So: write
  the jingle in the key you want to hear, and use `transpose` to bring the palette (which is in C) to that key.
- `transposeJingle` (1.3.1, optional, default `false`): `true` makes `transpose` move the jingle too (and the end of `win`), for an app that
  writes its jingle in C and wants the whole identity shifted by one number. An app that has it off (every app so far) hears no change.
- `vibrate`: `false` turns vibration off.
- With no `sound`, the app gets a plain default jingle (`C5:0.5 E5:0.5 G5:0.5 C6:1.5`) in the `soft` timbre.

#### One jingle per mascot
Every mascot has its own jingle, chosen for its personality, like its voice ([SPEECH.md](SPEECH.md), "One voice per mascot"). A new app
never keeps the skeleton's jingle: `scripts/new-app.mjs` writes a placeholder, and the audit's `jingle` check fails until the app has its
own. These are the jingles the apps shipped with kit 1.3.0 (each app's `app.json` `sound`); tune one by ear on the app's sounds page (or
the skeleton's `#/sounds`), and when an app changes its jingle, update its row and its entry below.

| App | Mascot | The jingle | Timbre |
|---|---|---|---|
| rvlabs-skeleton | Pip | bubbly and glassy: a flask fizzing up to a high E | `glass` |
| padel-score | Bolo | a ball bouncing faster and faster between C and G, then up to a high G | `pluck` |
| gym-coach | El Titán | a heavy fanfare: two low hits, a fifth, a bluesy flat seventh and a held major chord | `brass`, palette five semitones down |
| heladero-loco | El Heladero | the ice-cream van's chime, with a mad squeak on top at the end | `chime` |
| laboratorio-mellis | the twins | two voices in thirds on a xylophone, climbing in D to an open chord | `wood`, palette two up (the jingle written in D) |
| economics-game | Duro | a quiz-show sting: a quick run up D minor, a restless half step, then the D major chord | `organ`, palette two up (the jingle written in D) |
| bitacora | Sello | a low knock like a stamp touching paper, then a calm rising fifth that settles on an open D–A chord | `soft`, triangle wave, palette two up |
| school-menu | Gus | the kitchen bell: ding ding, then a quick run up to a high C, like an order called from the pass | `bell` |

<!-- jingles -->
```json
{
  "rvlabs-skeleton": { "timbre": "glass", "jingle": { "notes": "E5:0.5 G5:0.5 C6:0.5 B5:0.25 C6:0.25 E6:1.5", "tempo": 190 } },
  "padel-score": { "timbre": "pluck", "jingle": { "notes": "C6:0.75 G5:0.5 C6:0.375 G5:0.25 C6:0.25 E6:0.25 G6:1.5", "tempo": 200 } },
  "gym-coach": { "timbre": "brass", "transpose": -5, "jingle": { "notes": "C4:0.5 C4:0.5 G4:0.5 Bb4:0.5 C5+E5+G5:2", "tempo": 150 } },
  "heladero-loco": { "timbre": "chime", "jingle": { "notes": "G5:0.5 E5:0.5 C5:0.5 E5:0.5 G5:0.5 C6:1 A5:0.5 G5:0.5 r:0.25 G6:0.75", "tempo": 230 } },
  "laboratorio-mellis": { "timbre": "wood", "transpose": 2, "jingle": { "notes": "D5+F#5:0.5 E5+G5:0.5 F#5+A5:0.5 r:0.25 D5+F#5:0.25 F#5+A5:0.5 A5+D6+F#6:1.5", "tempo": 230 } },
  "economics-game": { "timbre": "organ", "transpose": 2, "jingle": { "notes": "D5:0.25 F5:0.25 A5:0.25 D6:0.5 Bb5:0.25 A5:0.5 D5+F#5+A5+D6:2", "tempo": 200 } },
  "bitacora": { "timbre": "soft", "transpose": 2, "jingle": { "notes": "D4:0.5 D5:0.5 A5:0.75 F#5:0.5 E5:0.5 D5+A5:1.5", "tempo": 140, "wave": "triangle" } },
  "school-menu": { "timbre": "bell", "jingle": { "notes": "E6:0.5 E6:0.5 r:0.5 C6:0.25 D6:0.25 E6:0.25 G6:0.25 C7:1.5", "tempo": 184 } }
}
```
`scripts/test.mjs` checks this block: every one is valid, lasts 1 to 2 seconds, no two are the same, and Pip's is the one in the skeleton's `app.json`.

**Pure part, for tests:** `Kit.sound.note('A4')`, `parse(jingle)` → `{ events: [{ at, d, f: [hz] }], length, problems }`, `check(sound)` →
problems, `plan(name, sound)` → `{ events, length }`, `pattern(name, sound)` → a vibration pattern, `TIMBRES`, `NAMES`.

### share.js (1.3)
A share card: an image the player sends to a friend, made on the phone from what the app passes, that brings people in.
```js
// From a tap: the preview sheet opens at once, draws the card, and its Share button sends it (another tap).
Kit.share.open({ title: t('shareTitle'), value: `${score}`, label: t('points'), lines: [t('beat', { name })], pose: 'cheer' });
// By hand:
const card = await Kit.share.card({ title, value, label, lines, pose, size: 'square' });   // → { blob, file, url, width, height, text, layout }
const how = await Kit.share.send(card);   // 'shared' | 'text' | 'saved' | 'cancelled' | 'failed' (from a tap)
await Kit.share.save(card);               // download the PNG and copy the text
```
- **What is on it:** the mascot (`Mascot.svg(pose)`, or `mascot`: an SVG string, a function of the pose, or an `<svg>` element), wearing
  today's costume when `season.js` is on (`costume: false` leaves it off); the headline `title`; one big `value` (a score, a prize, a time)
  and a `label` under it; up to four short `lines`; and a footer band in the app's link-preview colours (`colors.og`, `ogInk`) with the
  app's `name` and its address (`url`, without `https://`). Every text is plain or `{ es, ca, en }` (through `Kit.t`).
- **Sizes:** `'portrait'` 1080 × 1350 (default, the best in a chat), `'square'` 1080 × 1080, `'story'` 1080 × 1920, or `[width, height]`.
- **The mascot** is cropped to its drawing (hat and prop included) and drawn as big as the text allows: up to about a third of the card's
  height, never wider than the text column. With a lot of text the type gives a little first, then both share what is left (1.3.1;
  1.3.0 drew the SVG's whole viewBox, margins and all, so a wide or padded mascot came out small).
- **Never cut:** every piece wraps (a word too long for a line is split), the big value shrinks to one line first (with a margin, and
  checked at the size it is drawn, so `1.638.400 €` never drops its `€` to a line of its own), and when it all does not fit the mascot gets
  smaller, then the type, until it fits.
- **No-break spaces hold** (1.3.2): a line breaks only at ordinary spaces and tabs (and the other breaking spaces, like a thin space),
  never at a no-break space (U+00A0), a narrow no-break space (U+202F), a figure space (U+2007) or U+FEFF. Write `280\u00a0ml`, `45\u00a0g`,
  `2\u00a0h 47\u00a0min` and the number never leaves its unit (1.3.1 split on JavaScript's `\s`, which matches them too). A no-break space
  is drawn as a plain space (the same width), so the lines' text (`card.layout.blocks[].lines[].text`) reads as before; the other
  three are drawn as they are. Text with plain spaces wraps exactly as before.
- **Separators stay between their words** (1.3.1): a line never starts or ends on `·`, `•`, `-`, `–`, `—`, `|`, `/` or `→` standing between
  two words; the separator breaks together with the words around it. Only when those words together are wider than a line does it break
  as before.
- **Colours:** from `app.json` `colors`: the background is `light` (or `dark`), the text the other one, the value `theme`, else `ogInk`, else
  `og`. When none of them reads on the card (a navy `theme` on a dark card), the kit takes the most colourful of them and makes it lighter
  or darker, same hue, until it reads at 4.5:1 (1.3.1; 1.3.0 mixed the main colour with white, which turned a navy grey). The headline
  always reads at 7:1. `theme: 'light' | 'dark'` forces one; the default follows the app (`<html data-theme>`, else the phone).
  `colors: { bg, ink, accent, band, bandInk, glow }` overrides any of them, and what you pass is used as it is; what the kit works out is
  worked out against your `bg`.
- **Decoration:** a soft glow behind the mascot and up to four quiet circles, each made smaller until it keeps clear of every line of
  text and of the mascot, or left out (1.3.1).
- **Font:** the one the app's `<body>` uses (`font` to choose); the kit waits for `document.fonts.ready` and falls back to the system font.
- **The text** that goes with the image: the headline and value, the lines, and an invitation with the link in the app's language
  (`text` replaces it all). The invitation (1.3.1): `invite: 'play'` "Play it too on <name>: <url>" (the default, for a game), `'made'`
  "Made with <name>: <url>" (for an app that is not a game), `'none'`, or the app's own `{ es, ca, en }` with `{name}` and `{url}`. Set it
  once for the app in `app.json` (`"share": { "invite": "made" }`) or per card. The strings are `shPlay` and `shMade`. File name:
  `<id>-share.png` (`file`).
- **Sending:** where the phone can share files (`navigator.canShare({ files })`), the share sheet gets the PNG and the text. Else, where it
  can share at all, the text and the link. Else the PNG is downloaded and the text copied. Phones allow sharing only from a tap and soon
  after it, so make the card first and send it from a second tap: that is why `open()` shows the preview ("this is what you send") with
  **Share** (only where `navigator.share` exists) and **Save image**. Nothing is uploaded anywhere: the card holds only what the app passed.
- **The preview sheet always shows both buttons** at the floor (360 × 640, and 640 × 360 in an app that is played sideways, text up to 130 %), however tall the app's `.btn`
  is (1.3.1): on a phone on its side the buttons sit beside the card, and the card's preview gives up height when it must. No app CSS needed.
- Classes: `.kit-share` (the sheet), `.kit-sh-hint`, `.kit-sh-img`, `.kit-sh-share`, `.kit-sh-save`, `.kit-sh-msg`. Strings `sh*` (`Kit.strings`).
- **Pure part, for tests:** `Kit.share.wrap(measure, text, max)`, `Kit.share.layout(measure, spec, width, height)`, `palette`, `contrast`,
  `decor(layout, measure, width, height)` (where the circles go), `invite(how, name, url)`, `SIZES`.

**Where a share card belongs:** at the end of something worth telling: a match won (padel-score: the score, the sets), a workout
finished (gym-coach: the time, the sets), an ice cream rated (heladero-loco), a game or a trophy (laboratorio-mellis, economics-game: the
score), a trip (bitacora: the country, the days), the week's menu (school-menu). One button where the result shows, never in the way of
playing again. The skeleton's is in the Lab (**Share**, under the discoveries).

### tools/release.mjs (1.3)
```sh
node kit/tools/release.mjs --patch --note "**Kit 1.3.0** (from 1.2.1): Gus has his jingle."     # also --minor, --major, --to x.y.z
node kit/tools/release.mjs ../padel-score --minor --note "…" --note "…" --section Added --date 2026-12-06 --dry
```
It bumps the version in every place the conventions keep it: `const VERSION` in `app.js` (a single app) or `shared/app.js` (a hub),
`const CACHE = '<id>-x.y.z'` in `sw.js`, and a new `CHANGELOG.md` section on top, in the heading style the app already uses (` - ` or
` — `), with the notes and the cache line. It never guesses: a VERSION anywhere else (or twice), a cache or changelog that does not agree
with it, an `## [Unreleased]` section on top, no `app.json`: it says what it found and writes nothing. `data/news.json` is not touched
(a line there is for players, written by a person). The kit-update workflow uses it; use it by hand for any release.

### tools/icons.mjs (1.4)
```sh
npm run icons                               # the app's scripts/make-icons.mjs, which calls makeIcons()
node kit/tools/icons.mjs [app] --out /tmp/x # an app with a mascot.js: draw them somewhere else first, to compare
node kit/tools/icons.mjs [app] --check      # the files are there, the manifest lists them, they were made by this tool
```
One recipe for every app's icons, so the eight read as a family on a home screen ([CONVENTIONS.md § 8](CONVENTIONS.md#8-the-mascot),
"The icon"): one flat colour (`app.json` `colors.icon`), the mascot's real head without its decoration and with a thicker outline in
its ink (`colors.ink`), fitted by what is painted: 85 % of an ordinary tile, inside the safe circle of a maskable one. It writes
`icons/icon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-192.png`, `maskable-512.png`,
the manifest's `icons` list, and `docs/mascot.svg`: the whole mascot in the 238 × 220 frame all the apps share (the same height,
the feet on one line), for the README and the rvlabs.app shelf. Google Chrome measures the drawing and makes the PNGs (playwright-core).

```js
import { makeIcons } from '../kit/tools/icons.mjs';
await makeIcons({ root, head, whole, bg: app.colors.icon, ink: app.colors.ink, deco: ['.duro-arm', '.duro-leg'] });
```
`head` and `whole` are standalone SVG strings (`Mascot.head('idle')`, `Mascot.svg('cheer')`; a hub builds them from its own drawing).
`deco` adds selectors to treat as decoration, on top of `mascot-deco` and the names the first mascots used (`DECO`). `out` writes
somewhere else. `checkIcons(root)` is what `scripts/validate.mjs` and the audit's `icon-recipe` check run.

## Kit updates by themselves (1.3)

When the skeleton releases a kit and an app's tests pass with it, the app updates and goes live with no action from the owner. If the
tests fail, nothing is published and the workflow run fails, and GitHub emails the owner.

`.github/workflows/kit-update.yml` (the same file in every app, and in the skeleton, where it finds nothing to do) runs every day at
04:23 UTC and on demand (Actions → Kit update → Run workflow):
1. It clones `grojasv/rvlabs-skeleton` at its newest commit whose `test` run passed (a broken skeleton commit is never used).
2. `node <skeleton>/scripts/kit-update.mjs . --plan` compares the app's `kit/VERSION` with the skeleton's: `update` (newer, same major
   version), `none`, `ahead`, `major` (a new major version: **never applied by itself**; the run ends with a notice and a line in the
   run's summary saying to follow this page by hand), `self` (the skeleton).
3. On `update`: `scripts/sync.mjs` copies the kit, `kit/tools/release.mjs` bumps the app's patch version with the entry
   "**Kit x.y.z** (from a.b.c), installed by the kit-update workflow…", then the kit check, `npm ci` and `npm test` (Chrome) run.
4. Only if all of that passed: a commit as `github-actions[bot]` (`41898282+github-actions[bot]@users.noreply.github.com`), pushed to
   `main`. If `main` moved during the run, the push fails and tomorrow's run tries again.
5. GitHub Pages publishes it: a push made with the workflow's own `GITHUB_TOKEN` does start the Pages build (tested on 2026-12-05, see
   below). The workflow checks for a Pages build of its commit for two minutes and asks for one (`POST /pages/builds`) if there is none.
6. It re-enables its own schedule on every run (`PUT /actions/workflows/kit-update.yml/enable`).

**What GitHub does, as tested** (a probe workflow in the skeleton, 2026-12-05):
- A push with `GITHUB_TOKEN` starts **no other workflow** (`test.yml` and `speech.yml` do not run on the kit-update commit; the tests
  already ran in the kit-update run itself), but the **legacy Pages build ("pages build and deployment") does run** and deployed it.
- Permissions: `contents: write` (the push), `pages: write` (asking for a build: accepted, `queued`), `actions: write` (re-enabling the
  workflow: accepted). The repositories' default token is read-only; the workflow's `permissions:` raise it and that works.
- **The 60-day rule:** GitHub switches a scheduled workflow off after 60 days without activity in a public repository. The owner would
  notice by an email from GitHub and a banner on the workflow in the Actions tab ("This scheduled workflow is disabled because there
  hasn't been activity in this repository for at least 60 days"); the fix is the **Enable workflow** button there, or a push. The workflow
  re-enables itself on every run, which is meant to keep it on; whether that resets GitHub's 60-day clock could not be tested in a day.
  Every kit update is a commit, which is activity too.
- A `GITHUB_TOKEN` cannot change files in `.github/workflows/`, so the automatic run never touches workflows. When the skeleton's
  `kit-update.yml` or `test.yml` changes, each app is updated by hand: `node scripts/sync.mjs --workflow ../<app>` (the audit's
  `kit-update` check says when an app's copy is missing or different).
- When `kit/tools/speech.mjs` changes, `speech.yml` does not run on the automatic commit; `npm test` includes `speech.mjs --check`, so a
  change that needs the voice recorded again fails the run and nothing is published until someone records it.

**Install it in an app:** in the skeleton, `node scripts/sync.mjs --workflow ../<app>` (it copies the file; the only file outside `kit/` a
sync ever writes, and only when asked), commit it with the app's next release, push (the owner's token needs the `workflow` scope), and in
the app's GitHub settings check that Actions may run (Settings → Actions → General: "Allow all actions"). A new app from
`scripts/new-app.mjs` has it already. Run it once by hand (Actions → Kit update → Run workflow) and check it ends in "nothing to do".

## app.json

One small file at the app's root that says what the app is. The schema and its checks are in [CONVENTIONS.md § 13](CONVENTIONS.md#13-appjson);
`node kit/tools/app-json.mjs` checks it and every place that repeats it, `--write` rewrites those places (marked regions in `index.html`
and `README.md`, the manifest's names and colours, the intro's `data-id`, and `CNAME` when `app.json` has a `subdomain`, 1.5.1). `scripts/og.mjs`, `scripts/make-icons.mjs` and `scripts/new-app.mjs`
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
node scripts/sync.mjs --workflow ../padel-score      # also install or update .github/workflows/kit-update.yml (1.3)
node scripts/audit.mjs ../padel-score                # kit present, current, every module in use, app.json, backup, season, secrets, CI
```
`sync.mjs` writes only inside `<app>/kit/`: the files the manifest lists and the manifest itself (which stamps the kit version). It removes
files an earlier sync wrote that the kit no longer has, and never deletes a file it did not write (it reports it: move it out). It never
touches anything else: `app.json`, `data/`, `speech/`, the app's code and CSS, `sw.js`, `index.html`, `package.json`, `.github/`
(except `.github/workflows/kit-update.yml` with `--workflow`, and only then). It then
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

*(Since 1.8.0 phones are upright and the sizes below are fewer: "Upgrading from 1.7.1 to 1.8.0".)*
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

## Upgrading from 1.2.1 to 1.3.0

Backwards compatible: an app that only syncs behaves exactly as before. `sound.js` and `share.js` do nothing until a page loads them and
the app calls them; `tools/release.mjs` runs only when asked; `app-json.mjs` accepts a new optional `sound` field. In the skeleton:
`node scripts/sync.mjs --workflow ../<app>` (the kit and the kit-update workflow). Then in the app, in this order:

**1. The kit-update workflow.** The sync installed `.github/workflows/kit-update.yml`. Check the app's `npm test` runs every check with
nothing to set up by hand (the workflow runs exactly `node kit/tools/check.mjs`, `npm ci`, the Chrome step and `npm test`, like
`test.yml`). Check `node kit/tools/release.mjs --patch --note x --dry` says what it would change and does not fail: if it fails, it names the
place the app keeps its version differently; make it the standard place (CONVENTIONS § 6) or tell the owner the app cannot update itself.
After the push, run the workflow once from the Actions tab: it must end with action `none`.

**2. Sound.** Load `kit/sound.js` (every page that plays sounds, before the app's sound file; in a hub every page that loads the shared
core), add it to `SHELL`, and give the mascot its jingle in `app.json` `sound` (start from the table above and tune it by ear).
- Start it next to the app's mute: `Kit.sound.start({ muted: () => <the app's mute> })`. One mute still silences sound, voice and vibration.
  If the app has a vibration setting of its own, pass it as `vibrate: () => …`; with none, the default vibrates with the sound.
- Play the jingle when the mascot is tapped, `win` on the app's real wins, `success` and `error` where they happen. **Remove sounds from
  ordinary button taps** (tabs, language, pick, back): taps stay silent. An app sound that marks a real moment may stay, or become the kit's.
- The voice: a line said right after a jingle or a win waits for it (`Kit.sound.lead(name, () => say(…))`, or delay the speaking by
  `Kit.sound.left()` as the skeleton's `sound.js` does). A sound asked for while the voice talks is skipped by the kit.
- Apps with their own Web Audio (economics-game's music, the effects in laboratorio-mellis, heladero-loco, padel-score, bitacora): pass
  `context` (and `destination`, your effects bus) so there is one AudioContext, and duck the music with `onPlay` (example above). Keep
  your own effects where they are the app's character; the kit's names are for the moments every app shares.
- The mute toggle: call `Kit.sound.stop()` when it mutes.
- Tests (copy the skeleton's, "sound: …" in `scripts/test-browser.mjs`): stub `AudioContext.prototype.createOscillator` with a counter and
  `navigator.vibrate` with a recorder in an init script; nothing before the first tap; the mascot tap plays (oscillators) and vibrates
  (a pattern); muted plays and vibrates nothing; an ordinary tap makes no sound.
- A page or sheet where every sound can be heard is welcome (the skeleton's `#/sounds`), so the jingle can be tuned.

**3. A share card.** Load `kit/share.js` (after `core.js`, and `season.js` when the app has costumes), add it to `SHELL`, and put one
**Share** button where the app shows a result worth telling (above). It calls `Kit.share.open({ title, value, label, lines, pose })` with
what the player did, in the player's words, in ES/CA/EN. A hub whose mascot is not `window.Mascot` passes `mascot: (pose) => <its SVG>`.
Tests (copy the skeleton's "share: …"): the card is a PNG of the size, not blank, with the mascot; long text fits; on Chrome without
`navigator.share` (GitHub's Linux runner, and any desktop: delete `Navigator.prototype.share` in an init script to test it on a Mac) Save
downloads `<id>-share.png` and copies the text; with `navigator.share` and `canShare` stubbed, Share sends one `image/png` file; the
sheet fits at 360×640 (100 % and 130 %), 390×844 (160 %) and 640×360, light and dark.

**4. Release:** `node kit/tools/release.mjs --minor --note "**Kit 1.3.0** (from 1.2.1): …" --note "…"` (a new feature: minor), a line in
`data/news.json` for the jingle and the share card (players notice both), `npm test`, the audit from the skeleton (`kit-current` and
`kit-update` pass), and a look at the share sheet at 360×640 and 390×844, light and dark.

Nothing to delete: 1.3 fixes no workaround. What an app must not do: attach sounds to buttons through the kit, play a sound before
the first tap or while muted, or upload a card anywhere.

## Upgrading from 1.3.0 to 1.3.1

Backwards compatible, and installed by the kit-update workflow with nobody checking: an app that changes nothing keeps working, looks the
same or better and sounds the same, except where 1.3.0 was the bug. What an app may notice right after the update:
- **Share cards:** the mascot is bigger (cropped to its drawing) and the card is balanced; the big value never wraps by a fraction of a
  pixel; a separator never starts or ends a line; the value and the headline always read on the card's background; the circles keep
  clear of the text; the preview sheet always shows Share and Save, on a phone on its side too. An app test that checks "the mascot's
  box is drawn" passes more easily (the box is the drawing now); `card.layout.mascot` may be taller than it is wide, or the other way.
- **Sound:** two different kit sounds no longer pile up: the newer one takes over and the older fades in 60 ms (`overlap: 'mix'` keeps
  1.3.0's behaviour). Every sound still plays and returns its length. `transpose` still never moves the jingle (now documented, with
  `transposeJingle: true` as an opt-in).
- **New, optional:** `app.json` `"share": { "invite": "made" }` (or the `invite` option) for an app that is not a game; `shMade`.
- **The audit** (`scripts/audit.mjs`, not synced) finds a share card in any folder of the app (a hub's `families/` room too), written as
  `Kit.share.card`, `window.Kit?.share?.open` or through an alias, and counts `Kit.sound` / `Kit.speech` as sound for the `mute` check.

**Optional clean-ups.** None is needed: each workaround keeps working with 1.3.1. Remove one when you next touch that part of the app,
check the card (or the sheet) light and dark, and release as usual.

| App | The workaround | Why it can go | What to do |
|---|---|---|---|
| economics-game | The trailing hair space after the prize (``value: `${money(run.banked)}\u200a` `` in `games/quiz/quiz.js`). | The kit fits the big value with a margin and checks it at the size it is drawn. | `value: money(run.banked)`; the comment above it can go. Keeping it is harmless (it is measured, never drawn). |
| padel-score | The card colours (`colors: { accent: dark ? '#ffcf24' : '#1f5fbf' }` in `fx.js`). | On a dark card the kit no longer greys the navy: it lights up the app's blue (`#4986e1`), and on a light card it uses the navy. | Keep it if the ball's yellow and the brighter blue are the look you want (explicit colours always win); delete it to take the kit's. |
| padel-score | The short-screen preview rule (`@media (max-height: 480px) { .kit-share .kit-sh-img { max-height: calc(100dvh - 240px); } }` in `style.css`). | The kit's sheet keeps both buttons on the screen at 640 × 360 by itself (buttons beside the card, the preview shrinks when it must). | Delete the rule; the browser test's 640 × 360 sheet check must still pass. |
| padel-score | The sets written with commas (`6-4, 3-6, 10-7`) only so a wrapped score never ended a line on a lone dot. | A separator never starts or ends a line now. | Keep the commas if you like them; the kit no longer needs them. |
| laboratorio-mellis | The `accept` entry for `share-card` in `app.json` (the audit could not see `families/families.js`). | The audit reads every folder of the app now; it warns that the entry is stale. | Delete the `share-card` line from `accept`. |
| laboratorio-mellis | The card's value colour (`colors: { accent: dark ? '#ff8cc6' : '#c2187a' }`), set because the pale `theme` was too light to read. | On a light card the kit now finds a readable pink by itself (from `og`). | Optional: keep it for the exact pinks, or delete it. |
| bitacora | `Kit.strings({ shPlay: { es: 'Hecho con {name}: {url}', … } })` in `share.js`, which renamed the game invitation. | The kit has a neutral invitation for apps that are not games. | `app.json`: `"share": { "invite": "made" }`, and delete the `shPlay` override (same words). |
| gym-coach, heladero-loco | Their own `shPlay` (`Entrena tú también con El Titán…`, `Hazte la tuya…`). | Not a workaround: the app's own words. | Keep them, or move them into `app.json` `"share": { "invite": { "es": "…{name}: {url}", "ca": "…", "en": "…" } }`. |
| padel-score, laboratorio-mellis, school-menu, economics-game | Their own `text` for the card, written to avoid the default "headline: value" join or with their own link line. | Not a bug in the kit; the default join is unchanged. | Keep them. |

## Upgrading from 1.3.1 to 1.3.2

Strictly backwards compatible, and installed by the kit-update workflow with nobody checking: nothing an app shows moves, no class,
option or string is renamed, no app test breaks. What 1.3.2 fixes (all found by the catalogue's polish pass, 2026-12-06):

| # | Module | What 1.3.2 fixes | What an app may notice |
|---|---|---|---|
| 1 | share.js | A no-break space (`280\u00a0ml`) still broke the line. | Nothing, unless its card text has no-break spaces: they hold now (heladero-loco's do); a line's text still reads with a plain space there. |
| 2 | footer.js, kit.css | The footer's links, More, the install button and the sheet's close button were smaller than about 44 px to tap. | Nothing on screen; taps near them land on them. |
| 3 | footer.js, kit.css | On a narrow phone a `·` was left dangling at the end of a footer line. | A separator at a line break is hidden; the line breaks where it did. `innerText` of the line leaves a hidden one out. |
| 4 | season.js, tools/costumes.mjs | No anchor for one pose in one season. | Nothing: new keys, optional. |
| — | the skeleton app, new-app.mjs | `aria-pressed` the wrong way round on the "Sound" button; a racy intro test. | Not in the kit (see below). |
| — | scripts/audit.mjs | New `tap-size` check (behaviour), measured in Chrome. | Most apps fail it today on their own top bars (language buttons, brand, Sound). |

**What an app may delete** (each one keeps working with 1.3.2; remove it when you next touch that part, check at 360 × 640 and 390 × 844,
light and dark, and release as usual):

| App | The workaround | Why it can go | What to do |
|---|---|---|---|
| school-menu | In `style.css`: `.foot .ver a, .foot .kit-more-btn, … .kit-sheet-x { position: relative; }`, `.foot .ver a::after, .foot .kit-more-btn::after { … inset: -14px -6px; }` and `.kit-sheet-x::after { … inset: -6px; }`. | The kit gives every footer link, More and the close button a 44 px tap area that never covers its neighbours (its own `inset: -14px` reaches over the bottom of the install button: a tap on the button's lower edge opens What's new). | Delete the footer and sheet parts of those rules; keep `.source a`, `.langs button` and their `position: relative`. Keep `.foot .ver > * { white-space: nowrap }` if you like it (the kit's separators work with it). |
| school-menu | `.foot .ver > * { white-space: nowrap }` written only so the line never ended on a lone dot. | A separator at a line break is hidden by the kit. | Optional: it also keeps "RV Labs" whole, which is still nice. |
| heladero-loco | `renderMute()` in `app.js` sets `aria-pressed` to `'true'` while muted on a button labelled "Sound" (copied from the skeleton, which had it wrong). | Not a kit workaround: a bug of its own. | One line: `b.setAttribute('aria-pressed', m ? 'false' : 'true');` and its tests: `scripts/test-browser.mjs` (the two `aria-pressed` checks of `#muteBtn`) and `scripts/test-speech.mjs` (the two after a reload) expect `'false'` while muted. bitacora and gym-coach already have it right; school-menu's button says "Mute", so its `aria-pressed` (pressed while muted) is right. |
| gym-coach, bitacora | Their own bigger top-bar buttons and `.back` padding. | Not about the kit: the 44 px rule for their own controls. | Keep them. |
| any app | A footer separator workaround: commas instead of `·`, `white-space: nowrap` on the whole line, a `<wbr>` or `&nbsp;` in a link label. | The kit hides a separator at a break. | Optional. |

**The browser test's intro check** (the skeleton's `scripts/test-browser.mjs`, copied into every app at its start): the first-frame probe
read the top bar in a frame drawn before the stylesheets had loaded, which cannot be painted, and failed on a busy runner. It now waits for
the first frame where `<html>`, `.top` and every `<link rel="stylesheet">`'s `sheet` exist (school-menu fixed its copy this way). An app
whose copy of the probe is the old one-shot `requestAnimationFrame` may take the skeleton's `probe` (top of `test()`).

**The audit's `tap-size` check** (behaviour, 1.3.2): `node scripts/audit.mjs <app>` opens the app in Chrome at 360 × 640 (reduced motion, no
intro), on its start page, the tabs of its bottom nav and, in a hub, each game page, and lists every button and link that takes a tap
smaller than 40 px across or down, measured the way a finger finds it (from the middle outwards with `elementFromPoint`, so an invisible
hit area counts and a neighbour that covers it does not). Links inside a sentence or broken over two lines are left out; so is anything hidden, disabled or covered. A kit footer link
whose tap area already reaches the links and buttons around it (two lines of links close together) is not counted: there is no
more room, and the footer is the kit's; the result says how many.
`--no-browser` skips it (N/A). Fix what it lists in the app's own CSS (padding with a negative margin, or a `::after`), never by
making the control look different unless you mean to.

## Upgrading from 1.8.0 to 1.9.0

Every RV Labs app can be shared from its footer (the owner's rule). **Installed by itself, it adds the button**: nothing an app must change.
1. Look at the footer at 360×640, with 130 % text and in dark: "Share" beside "Install the app" (alone in the installed app).
2. An app that already has the same button beside its footer keeps one: `Kit.footer.mount(el, { share: false })`.
3. A front page with no footer (one screen): its own small button with `Kit.shareApp()`.
4. Anything that counts the footer's buttons in a test: there is one more. The install box sits in `.kit-foot-btns` now.
New in `core.js`: `Kit.copy(text)`, which `share.js` uses too.

## Upgrading from 1.7.1 to 1.8.0

Phones are upright (decided 2026-12-27, [CONVENTIONS.md § 10](CONVENTIONS.md#10-smallest-supported-screen)): one layout less per screen. **Installed by itself, it changes
nothing**: `kit/turn.js` arrives in the app's `kit/` and does nothing until a page loads it. (`speech.js` has a new `hold()`, `sound.js` and
`update.js` ask `turn.js` one question each; without it they do what they did.)

**An app that is upright on phones** adopts it in one release:
1. `<script src="kit/turn.js"></script>` after `kit/core.js` on **every** page that loads the kit, and `kit/turn.js` in `SHELL`.
2. A page or a moment that is played sideways on purpose: `data-sideways` on `<html>` ([turn.js](#turnjs-18)). Do this first: it is what keeps the screen out of that game.
3. An app that draws its own mascot (no `mascot.js`): `Kit.config({ mascot: (pose) => … })`. One whose `--ink` is not its text colour: `--kit-turn-ink`.
4. What must stop and does not listen to `visibilitychange` (a recording, a `setTimeout` clock, an `Audio` or a `speechSynthesis` line of its
   own): `document.addEventListener('kit-turn', …)`.
5. Delete the layouts only a phone on its side saw (`(orientation: landscape) and (max-height: 500px)` and the like). Keep what a tablet or a
   computer uses: any landscape or `min-width` rule with no low `max-height`.
6. The browser test's sizes: 360×640, 390×844, 412×915 and 1280×720, instead of 640×360 and 844×390 (the audit's `smallest-screen`). The
   skeleton tests the screen itself; an app tests only its own hook (its recording stops) and its own sideways page, at 640×360.
7. The manifest's `orientation`: `any` (`portrait` would lock the installed app on a tablet too).
8. Look at it on its side, light and dark, with a hat (`?season=christmas`). The audit's `turn-phone` check passes.

**An app that is played sideways** (padel-score): `<html lang="…" data-sideways>` on its page and nothing else. It keeps its layouts and tests
360×640 and 640×360; the audit reads the attribute.

## Upgrading from 1.7.0 to 1.7.1

Three Catalan texts only: two secret lines (`secrets.js`: «Has trobat el meu botó secret!», «Xit, això queda entre tu i jo.») and the share sheet's
wait (`share.js`: «Estic preparant la imatge…»). **Nothing an app must change.**

## Upgrading from 1.6.1 to 1.7.0

The recorded voice only. **Nothing an app must change**: every clip keeps its name, and `--check` asks of a recorded language what it did.

| # | Where | What 1.7.0 changes | What an app does |
|---|---|---|---|
| 1 | tools/speech.mjs | `"provider": "external"`: a language recorded by the app's own tool, which may be half recorded (`--check` warns with the count instead of failing). [SPEECH.md](SPEECH.md), "A language recorded by the app's own tool". | Nothing, unless it wants one. |
| 2 | tools/speech.mjs | New clips have no padding: `afconvert` left about 3 KB of empty atoms in each. `--slim` does the same to the clips that exist. The sound is the same, sample for sample. | `node kit/tools/speech.mjs --slim` once, when convenient: about a third less to download. |
| 3 | speech.js | A line's clips are all fetched before the first one plays; one that cannot be had sends the whole line to the phone. Before, the phone could finish a line a clip had started. | Nothing. |

## Upgrading from 1.6.0 to 1.6.1

What the rollout of 1.5 to the eight apps found. **Installed by itself, and nothing an app must change to keep working:** the eight
apps' layouts were checked at 360 × 640 with 1.6.1's `kit.css`, at 100 % and 130 % text, with every bubble on their pages (games
included) filled with their longest words: no bubble moved, none left the screen, laboratorio-mellis' flag buttons are drawn exactly
as before, and its clock bubble no longer needs its wrapper.

| # | Where | What 1.6.1 changes | What an app does |
|---|---|---|---|
| 1 | kit.css `.kit-bubble` | **Whole words**: `overflow-wrap: break-word` instead of `anywhere`, so the bubble's smallest width is its longest word; `max-width: 100%` (no specificity: the app's own wins). `min-width` stays 0: the room beside the mascot is the layout's (above, "Whole words"). | Nothing. To make room for a long word, size the mascot (or the grid track) as above. |
| 2 | kit.css `.kit-bubble` | A percentage `--kit-tail-at` (or a `calc()` with one) only places the tail. Before, it went into the bubble's `min-width` too, where a percentage is of the parent: a top tail at `calc(100% - 34px)` made a bubble as wide as its whole row (40 px off the screen in Mellis' clock). | Nothing. A wrapper added to get round it (Mellis' `.bubble-slot`) can stay or go. |
| 3 | kit.css `.kit-langs` | `--kit-lang-bg` and `--kit-lang-on-bg`, set on one button: its own background at rest and when current. `--kl-bg` on a button still works. | Nothing; Mellis may move from `--kl-bg` to `--kit-lang-bg` when it likes. |
| 4 | kit.css `.kit-tap` | A 44 × 44 tap on any link or button, nothing drawn or moved. | The apps whose top-bar name fails `tap-size`: `class="brand kit-tap"` (CONVENTIONS § 10). |
| 5 | scripts/subdomain.mjs (skeleton) | `--help` / `-h` print the help and write nothing (before, `--help` was not an option and the run was real); any other unknown option, a missing value or a second folder stops with the usage line before anything is written. The `og:url` check of the app's `validate.mjs` is made to read `app.json` `url` (as the skeleton's does), not given the new address written out. The release note it suggests says only "New address: … (the old one redirects)". | Nothing. Run on an app whose check has the address written out, it rewrites that line (padel, bitacora, heladero today). |
| 6 | scripts/audit.mjs (skeleton) | `tap-size` names the fix: "add class=\"kit-tap\" to each" when the app's kit has it. | Below. |
| 7 | scripts/test-browser.mjs (skeleton) | `settle(page)`: waits for every animation that ends before the bubble, the tail or a hat is measured. | Copy it into the app's own browser test where it measures something that animates in (CONVENTIONS § 9). |

Nothing is renamed and no option goes away. The skeleton's own brand link moves to `kit-tap` (it had padding with an equal negative
margin: the same tap, one class instead of two lines).

## Upgrading from 1.5.1 to 1.6.0

A richer recorded voice ([SPEECH.md](SPEECH.md)), only in `kit/tools/speech.mjs`. **Installed by itself:** every app's config (Piper with `voice`,
`speaker`, `speed`; the eight apps and the skeleton, checked with `--dry` and `--check` before and after) makes byte-identical tags
with 1.6.0, so no clip is recorded again and `npm test` passes.

| # | Where | What 1.6.0 adds | What an app does |
|---|---|---|---|
| 1 | tools/speech.mjs | `"provider": "kokoro"`: Kokoro 82M on the same `sherpa-onnx-node` 1.13.8, voices by name (`em_santa`, `am_santa`…), `lang` for the accent. | Nothing, or move the mascot to a Kokoro voice: `speech/config.json`, `npm run speech`, listen, commit `speech/`. |
| 2 | tools/speech.mjs | `delivery`: `shout` for a sentence ending in `!`, `calm` for the others (`speed`, `varispeed`), the silence trimmed, `compress`, `normalize`. Piper and Kokoro. | Optional, per language. It is part of the voice's tag: every clip is recorded again. |
| 3 | tools/speech.mjs | `respell`: whole-word, case-sensitive respellings sent to the voice only; the key stays the sentence's, and only the sentences a respelling changes get new clips. `--list` and `--dry` show what is said. | Optional, per language. |
| 4 | tools/speech.mjs | `--check` also fails on a clip whose tag is not the one the config makes now (it was recorded with another voice, delivery or respelling). | Nothing: every app's clips agree with its config. After changing the config, `npm run speech` before `npm test`. |
| 5 | tools/speech.mjs | Imported, it runs nothing and exports its pure parts (`respell`, `voiceTag`, `clipTag`, `mode`, `varispeed`, `trim`, `compress`, `normalize`, `shape`) for tests. | Nothing. |

Nothing else changes: no class, option or string is renamed.

## Upgrading from 1.5.0 to 1.5.1

Every app moves to its own address, `https://<subdomain>.rvlabs.app/` (decided 2026-12-07, [CONVENTIONS.md § 2](CONVENTIONS.md#2-browser-facing-conventions)).
**Installed by itself, and it changes nothing on its own:** the kit only learns the new `app.json` field. The move is one command per app.

| Where | What 1.5.1 changes | What an app does |
|---|---|---|
| tools/app-json.mjs | A new optional field, `subdomain` (a DNS label, not `www`). With it, `url` must be `https://<subdomain>.rvlabs.app/` and `CNAME` must hold `<subdomain>.rvlabs.app` (`--write` writes it). Exports `address`, `foldSubdomain` and `subdomainProblem`. `shelf()` adds `url` to the entry, so `scripts/shelf.mjs` gives rvlabs.app each app's address. | Nothing until it moves. |
| scripts/subdomain.mjs (skeleton) | The move, for one app, safe to run again. | Below. |
| scripts/audit.mjs (skeleton) | New check `address` (behaviour): `subdomain`, `url` and `CNAME` agree, and no file but `CHANGELOG.md` and `data/news.json` names `grojasv.github.io/<repo>`. `og-tags` wants `og:image` under `app.json` `url`. | Fails until the app has moved. |

**Moving an app**, one at a time, after the kit-update workflow (or `node scripts/sync.mjs ../<app>`) has brought kit 1.5.1 in:
1. In the app: `git pull --rebase`, a clean tree.
2. From the skeleton: `node scripts/subdomain.mjs ../<app> --dry-run`, then without `--dry-run`. It writes `app.json` (`subdomain`,
   `url`), runs the app's `node kit/tools/app-json.mjs --write` (`CNAME`, `og:url`, `og:image`, the README's ▶ Play line), and puts
   the new address wherever the old one was written in the app's tracked files (the `og:url` check in its own `scripts/validate.mjs`,
   the share tests, `SPEC.md`, `docs/`, `package.json` scripts, a fallback URL in code). It lists what it left alone: `CHANGELOG.md`
   and `data/news.json` (history), other apps' addresses, comments that name `grojasv.github.io`, and words like "served under
   `/<repo>/`" in `CLAUDE.md` or `docs/`: fix those by hand. A path that depends on `/<repo>/` (an absolute path in a page or in
   `sw.js`, a manifest `start_url` that is not relative) is a failure: fix it first.
3. In the app: `npm test`, a release (`node kit/tools/release.mjs --patch --note "New address: https://<sub>.rvlabs.app/ …"`, a line
   in `data/news.json` if players should hear it), **one commit with everything, `CNAME` included, and push.**
4. From the skeleton, the same command again: it finds `CNAME` on the branch, sets the Pages domain, waits for the certificate (exit 3
   and "run this again" when it is slow), enforces HTTPS, sets the repo's homepage and checks the site live. Exit 0 means done.
5. `node scripts/audit.mjs ../<app>`: `address` passes.

**What the skeleton's move showed** (2026-12-07): on a site published from the branch, **pushing `CNAME` is what sets the domain**.
Pages had `skeleton.rvlabs.app` as its custom domain while it was still building that push, the certificate went from
`authorization_pending` to `approved` about 25 seconds after the push, and GitHub made no commit of its own. The second run then
found the domain set, enforced HTTPS at once, and `http://` began to redirect within a minute (the tool waits for it). The old address
answers 301 to the new one, deep links too (`…/rvlabs-skeleton/manifest.webmanifest` → `https://skeleton.rvlabs.app/manifest.webmanifest`).
So: the files and the push first, the API second; the tool only calls `PUT …/pages cname=` when the domain is not set yet, and never before
`CNAME` is on the branch, so the file and the setting never disagree. Keep `CNAME` in the repo: it is what each build reads.

## Upgrading from 1.4.0 to 1.5.0

One language rule, one language switch and one speech bubble for every app (decided 2026-12-07). **Installed by itself, and it changes what players see:**
the first open follows the phone (a French phone now opens in English, not in the app's default), and `L.switcher` now builds the
buttons itself in the order CA · ES · EN, replacing what is inside the element. Until an app does the steps below, its old `.langs`
CSS fights the kit's, and a switch whose element holds anything else (laboratorio-mellis's mute button) loses it. The speech bubble changes nothing until an app puts `kit-bubble` on its bubble; then its own
tail and outline rules must go (steps 4 to 7 of the checklist).

| # | Where | What 1.5.0 changes | What an app does |
|---|---|---|---|
| 1 | i18n.js | `L.switcher(el)` builds the buttons (CA · ES · EN; `data-lang`, `lang`, the language's own name as `aria-label`, `aria-pressed`, `active`), and puts `kit-langs`, `role="group"` and a label in the current language on `el`. | In `index.html`: the language element becomes empty, `<div class="langs kit-langs"></div>` (drop its `role`, `aria-label` and the `<button data-lang>`s). In the scripts: delete any code that writes `data-lang` buttons (economics-game's `langSwitch` innerHTML and `LANG_LABEL`; laboratorio-mellis's flags in `mountControls`, and move its mute button out of the element given to `switcher`), and call `L.switcher(el)` on the empty element. Update tests that expect the old order or labels. |
| 2 | kit.css | `.kit-langs`: the shape and the size (40 × 44, 44 × 44 taps), and the `--kit-langs-*` tokens. | In the stylesheet: delete every rule for the switch's buttons (`.langs button`, `.langs button.active`, `[aria-pressed]`, `:first-child`, `::after` hit areas, `:active`, the narrow-screen `padding`) and the group's display, border, background, shadow, padding, gap and overflow; take the selector out of shared lists (`.langs button, .icon-btn { transition }`). Keep placement (`margin-left: auto`, `flex: none`, `order`). Then set the tokens that give back its look (the table under i18n.js), e.g. a joined pill: `.langs { --kit-langs-on-bg: var(--mint); --kit-langs-shadow: 2px 2px 0 var(--edge); }`; separate buttons: `--kit-langs-gap: 6px; --kit-langs-radius: 14px`. Look at it at 360×640 and 390×844, light and dark, and at 130 % text. |
| 3 | i18n.js | The first open: the phone's languages in order, the first that is CA, ES or EN, else English. `fallback` is ignored. | Remove `fallback` from `Kit.i18n({ … })` (school-menu). A browser test that opened with `locale: 'es-ES'` still gets Spanish; one that relied on another locale falling back to the app's default now gets English. |
| 4 | kit.css | `.kit-bubble` (the speech bubble): the outline, the tail joined to it on the side `data-tail` names, at `--kit-tail-at`, the pop, and the `--kit-bubble-*` tokens. | Nothing until the app adopts it (the steps below): a bubble without the class `kit-bubble` looks as it did. |
| — | tools/bubble.mjs (new) | The bubble's checker. | Optional, recommended: in `scripts/validate.mjs`, `import { bubbleProblems } from '../kit/tools/bubble.mjs'` and fail on what it returns (the skeleton's is the model). |
| — | scripts/audit.mjs | New check `bubble` (behaviour). | Fails today in seven apps (their own tails); passes once the bubble steps are done. N/A for an app with no bubble with a tail (economics-game). |
| — | tools/langs.mjs (new) | The checker. | Optional, recommended: in `scripts/validate.mjs`, `import { langProblems } from '../kit/tools/langs.mjs'` and fail on what it returns (the skeleton's is the model). |
| — | scripts/audit.mjs | New checks `lang-switch` and `lang-detect` (behaviour). `languages` also counts `L.switcher(`. | Both pass once steps 1 to 3 are done. |

### The checklist for an app (1.5.0: the language switch and the speech bubble)
One app at a time, in its own repo, after the kit-update workflow (or `node scripts/sync.mjs ../<app>`) has brought kit 1.5.0 in.
`git pull --rebase` first. Work on a branch of `main` only if the app's own rules say so.

**The language switch** (rows 1 to 3 above)
1. Markup: the language element becomes an empty `<div class="langs kit-langs"></div>` (keep the app's own class name), no `role`, no
   `aria-label`, no buttons. Scripts: delete the code that writes `data-lang` buttons; call `L.switcher(el)` on the empty element. Move
   anything else that lived inside it (a mute button) beside it.
2. CSS: delete every rule for the switch's buttons and the group's shape (row 2); keep its placement; set the `--kit-langs-*` tokens
   that give back the app's look.
3. `Kit.i18n({ … })`: remove `fallback`. Update the tests that expected the old order (CA · ES · EN now), labels or default language.

**The speech bubble** (row 4)

4. Markup: add `kit-bubble` and a `data-tail` to each mascot's bubble, keeping the element, its `id`, its own class and its
   `aria-live` or `role` (a `<p>` or `<div>` is fine). Pick the side from where the mascot is:

   | Layout | `data-tail` | `--kit-tail-at` |
   |---|---|---|
   | Mascot on the left, bubble on the right (most hubs) | `left` | The mouth's distance from the bubble's top. |
   | Mascot on the right | `right` | The same. |
   | Mascot above the bubble | `top` | The mouth's distance from the bubble's left edge. |
   | Mascot below the bubble (cami-a-lluc) | `bottom` | The same; set from the script when the mascot moves along the line. |
   | No mascot beside it (a player screen, a card) | `none` (or no attribute) | — |

5. CSS, delete: the bubble's `::before` and `::after` (the old tail, in every selector: `.bubble::before`, `.hero .bubble::before`,
   `.say::before`…); on the bubble itself `border`, `background`, `border-radius`, `box-shadow`, `filter`, `padding` (in media
   queries too), `overflow`, `position: relative` and `min-height`; the `.bubble.pop` animation. Keep its place (`flex`, `margin`,
   `width`, `grid-*`) and its letters (`font-*`, `line-height`, `text-align`).
6. CSS, set the tokens that give back the old look, on the bubble's own class: `--kit-bubble-edge-width` (the old border width),
   `--kit-bubble-radius`, `--kit-bubble-shadow` (the old `box-shadow` as `drop-shadow()`: same numbers for a hard one, half the blur for
   a soft one), `--kit-bubble-pad-y` / `--kit-bubble-pad-x` (the old padding, also in the media queries that changed it). `--kit-bubble-bg`,
   `--kit-bubble-edge` and `--kit-bubble-ink` only where they are not the app's `--card`, `--edge` and `--ink`. The fill must be opaque.
7. Aim it (the section above): stop centring the bubble on the mascot (`align-items: center` → its top at a fixed point, measured from
   the mascot's feet if a hat's room moves its top), leave 12 px or more between the bubble and the mascot for the tail, and set
   `--kit-tail-at` to the mouth. Take the mouth's height from `mascot.js` (the `mascot-mouth` group's middle in the viewBox).
8. `scripts/validate.mjs`: add `bubbleProblems` next to `langProblems` (the skeleton's lines).
9. Tests: a browser test that the bubble has `kit-bubble` and its `data-tail`, and that its tail's middle (`getComputedStyle(b, '::before').top`
   plus the border) stays the same for a one-line and a three-line text; the skeleton's `bubble (kit 1.5)` tests are the model.
10. Look at it at 360×640 and 390×844, light and dark, at 130 % text, with a short line and a long one, and with today's costume
    (`?season=christmas`): the tail on the mouth, no hairline, no seam. `npm test`, `node scripts/audit.mjs <app>` from the skeleton
    (`lang-switch`, `lang-detect` and `bubble` pass), then a release (`node kit/tools/release.mjs --patch --note "…"`) and a news line if
    players would notice.

## Upgrading from 1.3.2 to 1.4.0

The family rules: what a study of the eight mascots side by side, and of their icons on a phone's home screen, decided on 2026-12-06
([CONVENTIONS.md § 8](CONVENTIONS.md#8-the-mascot)). **Not installed by itself in one respect:** `kit/tools/app-json.mjs` now writes one
more tag in the head region and checks the name under the icon, so an app's `npm test` fails with 1.4.0 until step 1 is done. The
kit-update workflow then leaves that app on 1.3.2 (it commits only when the tests pass). The eight apps were moved by hand.

| # | Where | What 1.4.0 adds | What an app does |
|---|---|---|---|
| 1 | tools/app-json.mjs | `<meta name="apple-mobile-web-app-title">` in the head region, from `short`. `short` (or `name` without it) must fit a launcher's line: about 60 px. `colors.ink`. | Set `short` to one short word. `node kit/tools/app-json.mjs --write` (it also removes a tag written by hand outside the region). |
| 2 | tools/icons.mjs (new) | One icon recipe and one portrait frame. | `scripts/make-icons.mjs` becomes a few lines that call `makeIcons()` (the skeleton's is the model). Set `colors.icon` (flat, distinct) and `colors.ink`. Mark the mascot's decoration `mascot-deco`. `npm run icons`, look at them, and link `icons/favicon-32.png` as the PNG favicon. |
| 3 | kit.css | `--kit-rim`, the thin warm rim. | In the app's stylesheet: `--halo: var(--kit-rim)` in the dark theme (both blocks), `none` in light; `filter: var(--halo)` on the mascot and the toast's head. An app that had no halo gets one. A browser test that looked for the old halo's colour looks for `rgba(245, 231, 204, 0.78)`. |
| — | scripts/validate.mjs | The skeleton's checks its icons with `checkIcons()`. | Optional: add the same two lines. |
| — | scripts/audit.mjs | New checks `icon-recipe` and `label` (safe). | Both pass once steps 1 and 2 are done. |
| — | rvlabs-website | The shelf takes each app's new `docs/mascot.svg` and wears the rim on its dark themes. | Copy `docs/mascot.svg` to the website's `assets/mascots/<id>.svg` after `npm run icons`. |

Nothing else changes: no class, option or string is renamed, and an app that does none of the steps keeps working with 1.3.2.

