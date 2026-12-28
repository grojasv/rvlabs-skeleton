# Changelog

All notable changes to RV Labs Skeleton. Format: [Keep a Changelog](https://keepachangelog.com/), versions: [SemVer](https://semver.org/). New feature = minor, fix or content tweak = patch.

## [0.11.0] - 2026-12-28
### Added
- **Kit 1.9.0** (`docs/KIT.md`, "Upgrading from 1.8.0 to 1.9.0"): a "Share" button in the footer of every app, beside the install button. It opens the phone's share sheet with the app's name and front page, and copies them where there is none. `share: false` leaves it out; `Kit.shareApp()` does it from any other tap.
- `Kit.copy(text)` in `core.js`; `share.js` uses it.
- Service worker cache `rvlabs-skeleton-0.11.0`.

## [0.10.0] - 2026-12-27
### Added
- **Kit 1.8.0** (`docs/KIT.md`, "Upgrading from 1.7.1 to 1.8.0"): phones are upright. `kit/turn.js`: a phone on its side sees one screen, the mascot (dressed for today), a phone that turns and "Turn your phone upright!" in CA, ES and EN; upright again, everything is where it was. An app that only receives the kit sees no change: loading the script is adopting it.
- The app rests while it is up: `document.hidden` and one `visibilitychange` each way, no animation frames, the voice held (`Kit.speech.hold`), no sounds, and a plain `kit-turn` event for recordings and clocks.
- `<html data-sideways>`: an app, a page or a moment that is played sideways on purpose.
- The audit's `turn-phone` check.
### Changed
- `docs/CONVENTIONS.md` § 10: the floor is 360 × 640; the test sizes are 360 × 640, 390 × 844, 412 × 915 and 1280 × 720 (tablets, computers). 640 × 360 only for what is played sideways. The audit's `smallest-screen` accepts both kinds of app.
- The manifest's `orientation` is `any`: `portrait` would lock the installed app on a tablet too, and the turn screen does that job on phones.
- Service worker cache `rvlabs-skeleton-0.10.0`.

## [0.9.1] - 2026-12-23
### Fixed
- **Kit 1.7.1** (`docs/KIT.md`, "Upgrading from 1.7.0 to 1.7.1"): three Catalan texts, two secret lines and the wait of the share sheet; two of the lines of Pip's too. Nothing an app must change.
- Two browser tests really wait for the caches: `waitForFunction` takes a promise for a yes.
- Service worker cache `rvlabs-skeleton-0.9.1`.

## [0.9.0] - 2026-12-22
### Added
- **Kit 1.7.0** (`docs/KIT.md`, "Upgrading from 1.6.1 to 1.7.0"): the recorded voice only, nothing an app must change.
- `"provider": "external"`: a language whose clips come from a recorder of the app's own (a voice Piper and Kokoro cannot run). The kit plays them, never records or removes them, and `--check` counts missing clips as a warning, so the language can be recorded little by little.
- Clips without the encoder's padding (about 3 KB each, the same sound sample for sample); `--slim` does it to the clips that exist.
- A line starts only when all its clips are here: one that cannot be had sends the whole line to the phone, so no line changes voice half way.
- Service worker cache `rvlabs-skeleton-0.9.0`.

## [0.8.2] - 2026-12-07
### Fixed
- The audit no longer falls back to a github.io address when an app has no `url` in `app.json`: the `address` check fails plainly ("no url in app.json") and `og-tags` leaves the comparison to it.
- Service worker cache `rvlabs-skeleton-0.8.2`.

## [0.8.1] - 2026-12-07
### Changed
- **Kit 1.6.1** (`docs/KIT.md`, "Upgrading from 1.6.0 to 1.6.1"): what the rollout of 1.5 to the eight apps found. Nothing an app must change; checked against the eight apps' layouts at 360 × 640, 100 % and 130 % text.
- The speech bubble keeps whole words (`overflow-wrap: break-word`, not `anywhere`): its smallest width is its longest word, and a word breaks only where it is longer than the room the layout gives; `max-width: 100%` keeps it on its line. The room beside the mascot stays the layout's (`min-width: 0`), so no row runs off the screen.
- A percentage `--kit-tail-at` (or a `calc()` with one) only places the tail; it no longer stretches the bubble to a share of its parent's width (laboratorio-mellis' clock bubble ran 40 px off the screen).
- The language switch: `--kit-lang-bg` and `--kit-lang-on-bg` on one button give it its own background (a flag per language); `--kl-bg` on a button keeps working.
- `.kit-tap`: a 44 × 44 tap on any link or button, nothing drawn or moved. This app's name in the top bar uses it (it had padding with an equal negative margin).
- `scripts/subdomain.mjs`: `--help` prints the help and writes nothing, an unknown option stops with the usage line; the `og:url` check of an app's `validate.mjs` is made to read `app.json` `url`; the release note it suggests says only the new address.
- `scripts/audit.mjs`: `tap-size` names the fix (`class="kit-tap"`).
- Tests: `settle(page)` waits for every animation that ends before the bubble, its tail or a hat is measured; whole words, the percentage tail, a background per language button and the brand's tap are tested; every line of Pip's keeps its words on the hub at 360 × 640 up to 130 % text. `docs/CONVENTIONS.md`: measure things at rest (§ 9), the `kit-tap` recipe (§ 10), no notice about data in a move's release note or news (§ 2).
- Service worker cache `rvlabs-skeleton-0.8.1`.

## [0.8.0] - 2026-12-07
### Added
- **Kit 1.6.0** (`docs/KIT.md`, "Upgrading from 1.5.1 to 1.6.0"): a richer recorded voice, in `kit/tools/speech.mjs` only, strictly backwards compatible (every app's clips keep their names).
- Kokoro: `"provider": "kokoro"`, the open-source Kokoro 82M model on the same `sherpa-onnx-node`, voices by name (`em_santa`, `am_santa`…) and `lang` for the accent; downloaded once into the speech cache.
- `delivery`: a sentence ending in ! is said with `shout`, any other with `calm` (`speed`, `varispeed`), the silence trimmed, a light `compress` and a `normalize` level, in plain JavaScript (Piper and Kokoro).
- `respell`: whole-word respellings sent to the voice only; the key stays the sentence's, and only the sentences a respelling changes are recorded again. `--list` and `--dry` show what is said.
- `--check` also fails on a clip recorded with another voice, delivery or respelling than the config's.
- `docs/SPEECH.md`: Kokoro's Spanish and English voices, the Catalan Piper voices, and El Titán's new voice (Kokoro `em_santa` and `am_santa`; no Catalan clips).
- Service worker cache `rvlabs-skeleton-0.8.0`.

## [0.7.1] - 2026-12-07
### Changed
- **Kit 1.5.1** (`docs/KIT.md`, "Upgrading from 1.5.0 to 1.5.1"): every app moves to its own address, `https://<subdomain>.rvlabs.app/` (decided 2026-12-07, `docs/CONVENTIONS.md` § 2). `app.json` gets `subdomain` (a DNS label; then `url` must be that address), and `kit/tools/app-json.mjs --write` writes the `CNAME` file from it. The shelf entry (`scripts/shelf.mjs`) carries the app's `url`, so rvlabs.app can link to each address.
- This app lives at **https://skeleton.rvlabs.app/** (`CNAME`); the old `https://grojasv.github.io/rvlabs-skeleton/` redirects there. What was saved at the old address stays there: a new address is a new origin, with no migration, by decision.
- `scripts/subdomain.mjs <app>`: moves one app, safe to run again. It writes `app.json`, `CNAME` and every copy of the old address in the app (and lists what depends on the `/<repo>/` path), and after the push sets the Pages domain, waits for the certificate, enforces HTTPS, sets the repo homepage and checks the site live.
- `new-app.mjs` gives a new app its address (`--subdomain`, default the name under the icon in lower-case ASCII) and its `CNAME`; `docs/NEW-APP.md` claims it with one command after the first push.
- Checks: the audit's new `address` check (behaviour), `og-tags` against `app.json` `url`; `validate.mjs` wants `subdomain`, `url`, `og:url` and `CNAME` to agree and no old address outside the changelog and the news.
- Service worker cache `rvlabs-skeleton-0.7.1`.

## [0.7.0] - 2026-12-07
### Added
- **Kit 1.5.0** (`docs/KIT.md`, "Upgrading from 1.4.0 to 1.5.0", with one checklist for an app): one language rule, one language switch and one speech bubble for every app, decided on 2026-12-07 (`docs/CONVENTIONS.md` § 4).
- The first open follows the phone: its preferred languages in order, the first that is CA, ES or EN (any region), else English; the app's own `fallback` is ignored. A missing string still falls back to ES.
- The language switch is the kit's: `L.switcher(el)` builds CA · ES · EN in an empty element, 40 × 44 with taps of 44 × 44; the app sets only its look with the `--kit-langs-*` tokens.
- The speech bubble is the kit's: `.kit-bubble` with `data-tail="left|right|top|bottom|none"` draws the outline and a tail joined to it with no seam (1 to 4 px outlines, 6 to 22 px corners), at `--kit-tail-at` from the start of its side, never at 50 %, so it stays by the mouth however many lines the text takes; the pop grows out of the tail and is skipped with reduced motion; the app sets its look with the `--kit-bubble-*` tokens (the shadow as `drop-shadow()`). No hairline between a hard shadow and the rounded corners; a see-through fill is laid over `Canvas` so the bubble stays solid.
- This app: Pip's bubble is the kit's, and its tail points at his mouth with one line or three, bare or in a seasonal hat (the hero is a grid measured from his feet).
- Checks: `kit/tools/langs.mjs` and `kit/tools/bubble.mjs`, used by `validate.mjs` and by the audit's new `lang-switch`, `lang-detect` and `bubble` checks (behaviour). `new-app.mjs` starts an app with both.
- Service worker cache `rvlabs-skeleton-0.7.0`.

## [0.6.0] - 2026-12-06
### Added
- **Kit 1.4.0** (`docs/KIT.md`, "Upgrading from 1.3.2 to 1.4.0"): the family rules, decided on 2026-12-06 after a study of the eight mascots side by side and of their icons on a phone's home screen (`docs/CONVENTIONS.md` § 8).
- Icons: one recipe for every app, `kit/tools/icons.mjs` (`npm run icons`): one flat colour (`colors.icon`), the mascot's real head without its decoration and with a thicker outline in its ink (`colors.ink`), fitted by what is painted (85 % of an ordinary tile, inside the safe circle of a maskable one), a maskable set of its own in 192 and 512, and the manifest's icon list. No more rays and rings.
- The portrait: `docs/mascot.svg` in one 238 × 220 frame for every app (the same height, the feet on one line), for the README and the rvlabs.app shelf.
- The name under the icon: `short` is one short word that fits a launcher's line (checked by `kit/tools/app-json.mjs` and asked for by `new-app.mjs`), written to the manifest's `short_name` and to a new `apple-mobile-web-app-title` tag in the head region.
- Dark backgrounds: `--kit-rim` in `kit/kit.css`, a thin warm rim of four hard shadows, crisp at 32 px; this app wears it as `--halo` on its dark theme instead of the blurred halo.
- Decoration round a mascot (sparkles, steam, shadows) carries the class `mascot-deco`: the icons leave it out.
- The audit: `icon-recipe` and `label` checks (safe). `scripts/validate.mjs` checks the icons.
- Service worker cache `rvlabs-skeleton-0.6.0`.

## [0.5.2] - 2026-12-06
### Fixed
- **Kit 1.3.2** (`docs/KIT.md`, "Upgrading from 1.3.1 to 1.3.2"), what the catalogue's polish pass found in the kit, strictly backwards compatible:
- Share cards: a line never breaks at a no-break space (U+00A0, U+202F, U+2007, U+FEFF), so "280 ml" keeps its number with its unit.
- Footer: its links, More and the install button take a tap of about 44 px (an invisible area sized to the free room, never over a neighbour, the version or the app's controls); nothing moves.
- Sheet: the close button takes a tap of 44 × 44 px whatever size it is drawn at.
- Footer: a `·` separator never starts or ends a line (hidden at a line break; the line breaks where it did).
- Costumes: an anchor for one pose in one season (`poses.<pose>.seasons.<season>` and `seasons.<season>.poses.<pose>`, the second wins); `costumes.mjs` shows them.
- This app: the Sound button's `aria-pressed` is pressed while the sound is on (it was the wrong way round), in `new-app.mjs`'s output too; its top-bar controls take a tap of 40 px or more.
- The browser test's intro first-frame check ignores frames drawn before the stylesheets load (it could race).
- The audit: a `tap-size` check (behaviour) measures, in Chrome at 360 × 640, every button and link smaller than 40 px to tap.
- `docs/CONVENTIONS.md`: the 44 px tap target, a no-break space between a number and its unit, and what the polish pass found (rem, one h1, labels in the current language, no word broken at 130 %).
- Service worker cache `rvlabs-skeleton-0.5.2`.

## [0.5.1] - 2026-12-05
### Fixed
- **Kit 1.3.1** (`docs/KIT.md`, "Upgrading from 1.3.0 to 1.3.1"), what the seven apps found with 1.3.0, strictly backwards compatible:
- Share cards: the mascot is cropped to its drawing and drawn clearly bigger (the twins took a fifth of the card's width), and the card is balanced, in all three sizes; the mascot and the type share the room by a score instead of the type always winning.
- Share cards: a big value shrunk to one line is fitted with a margin and checked at the size it is drawn ("1.638.400 €" no longer drops its € to a second line); economics-game's trailing hair space keeps working.
- Share cards: a separator (`·`, `•`, `-`, `–`, `—`, `|`, `/`, `→`) standing between two words never starts or ends a line.
- Share cards: the big value and the headline always read on the card (a navy main colour on a dark card is lit up in its own hue, not mixed into a grey); colours an app passes are kept.
- Share cards: the circles keep clear of the text and the mascot, and are quieter on dark cards.
- Share sheet: Share and Save always show at 360 × 640 and 640 × 360 with text at 130 %, however tall the app's buttons (side by side on a phone on its side; the preview gives up height when it must).
- Sound: two different kit sounds no longer pile up: the newer takes over and the older fades in 60 ms (`overlap: 'mix'` keeps 1.3.0's behaviour).
- Sound: `transpose` never moves the jingle (documented; apps wrote theirs around it); `app.json` `sound.transposeJingle: true` is the opt-in.
- Share cards: a neutral invitation for apps that are not games, "Made with <name>: <url>" (`invite: 'made'`, or `app.json` `"share": { "invite": "made" }`); the default stays "Play it too on…".
- The audit: `share-card` reads every folder of the app and accepts `Kit.share.card`, optional chaining and an alias; `mute` counts `Kit.sound` and `Kit.speech` as sound.
- `docs/KIT.md`: the jingle table lists the jingles the apps shipped; "Upgrading from 1.3.0 to 1.3.1" lists the app workarounds that can go (all optional).
- Service worker cache `rvlabs-skeleton-0.5.1`.

## [0.5.0] - 2026-12-05
### Added
- **Kit 1.3.0** (`docs/KIT.md`, "Upgrading from 1.2.1 to 1.3.0"):
- `kit/sound.js`, the sound identity: the mascot's jingle (`app.json` `sound`: a few readable notes on a tempo) and a shared palette (success, error, win, notice, pop) synthesised with Web Audio in the app's timbre, with vibration. Moments only, behind the app's mute, never before the first tap, never over the voice; it can share the app's AudioContext and duck its music. Seven suggested jingles, one per mascot.
- `kit/share.js`, share cards: the mascot (in today's costume), a headline, a big value and a few lines drawn on a canvas in the app's colours, with its name and address; 1080 × 1350, 1080 × 1080 or 1080 × 1920; text never cut; a preview sheet with Share (the PNG through the phone's share sheet, else the text and link) and Save image (download and copied text).
- `kit/tools/release.mjs`: a release in one command (VERSION, the sw.js cache and a CHANGELOG.md entry), failing loudly where an app keeps its version somewhere else.
- **Kit updates by themselves**: `.github/workflows/kit-update.yml` (every app gets it: `node scripts/sync.mjs --workflow <app>`; `scripts/new-app.mjs` keeps it) syncs a newer kit of the same major version every day, bumps the app's patch version, and pushes to main only when the kit check and `npm test` pass; `scripts/kit-update.mjs` is what it runs. The audit's new `kit-update` check wants it.
- Pip has his jingle (glassy, bubbly): a tap on him plays it before his line, a discovery plays success, finding everything plays the win. Picking, language and other taps are silent now.
- The Lab has a **Share** button (Pip's share card with the score and the newest finds) and a page where every sound can be heard (`#/sounds`).
- `ONLY=<regex> node scripts/test-browser.mjs` runs only the matching browser tests.
- The audit's new safe checks: `jingle` (the mascot's own, not the placeholder or Pip's), `share-card` (`Kit.share` in use) and `kit-update`
  (the workflow, unchanged). Every app fails them until it adopts kit 1.3.0, on purpose.
- `scripts/new-app.mjs`: a new app starts with sound and its share card wired, a placeholder jingle it is told to replace, and the
  kit-update workflow; the jingle table (Pip and seven suggestions) is in `docs/KIT.md`, "One jingle per mascot".

### Fixed
- A new app's `npm test` failed on the speech key test, which named Pip in its fixed text (new-app.mjs renames him).

### Removed
- The temporary `probe` workflow that tested what a workflow push does to GitHub Pages (`docs/KIT.md` has the results).
- Service worker cache `rvlabs-skeleton-0.5.0`.

## [0.4.1] - 2026-12-05
### Added
- **The smallest supported screen** (`docs/CONVENTIONS.md` § 10): one floor, 360 × 640 in portrait and 640 × 360 in landscape. The browser
  test checks every screen at 360×640, 390×844, 412×915, 640×360 and 844×390, light and dark, with text at 130 % on the floor and 160 %
  on 390×844, and that the hub's and the lab's main action show without scrolling at 360×640. The 320×568 runs are gone.
- The audit's `smallest-screen` check (safe) replaces `short-screens`: the app's browser tests must use 360×640 and 640×360.
- `app.json` `accept`: an audit check id and the reason a known difference is kept on purpose; the audit reports it as ACCEPTED, counts it
  apart and exits 0 when nothing else fails. A stale entry (no such check, or the check passes) is a warning.

### Changed
- **Kit 1.2.1** (`docs/KIT.md`, "Upgrading from 1.2.0 to 1.2.1"):
  - The voice picker never grows past its box, also inside a grid or fieldset sized to its content, at large text.
  - The unseen-news dot carries only `kit-dot` (no more plain `dot`, which apps style for their own things).
  - Backup takes `accept(file, parsed, { box, close })`: the app sees a chosen file first and may take it over (a shared journal).
  - `kit/tools/app-json.mjs` knows the `accept` field.
- Font sizes start from `1rem`, so the player's text size reaches them; the top bar wraps at large text instead of running off the screen.
- Service worker cache `rvlabs-skeleton-0.4.1`.

## [0.4.0] - 2026-12-05
### Changed
- **Kit 1.2.0** (`docs/KIT.md`, "Upgrading from 1.0 or 1.1 to 1.2"): the fixes and options the apps asked for when they moved onto the kit.
  - The intro marks `<html>` with `kit-intro` (kit.css hides the app by itself), a held tap that skips it no longer taps the page
    beneath, a first open on a deep link no longer uses up the session's intro, and it can play inside an element (`into`).
  - Five quick taps count even when the app redraws the mascot in its own click handler; the calm glow wins over the mascot's own filter.
  - `Kit.base` never throws (about:blank, data: pages), and `Kit.url(path)` is new.
  - The footer redraws itself on a language change, and takes `before` as a function, extra `links` and `versionOnly`.
  - What's new entries are `kit-news-item` (no longer the app's `.card`), with an optional `subtitle`.
  - Costumes report the room a hat needs above the mascot (`Kit.season.room()`, `--kit-hat-room`, `--kit-hat-room-px`, `costume.room`).
  - Backup takes `collect` / `beforeRestore` / `restore` for data outside localStorage, `icons` and `counts`; the count line is in plain words.
  - Every kit colour falls back to a value that works without the app's tokens, light or dark; the voice picker wraps at large text sizes.
  - The audit counts a test that drives Chrome as a browser test whatever its name, accepts a title without the mascot when `app.json`
    `title` says so, and finds `max-height` rules in every stylesheet.
- Pip's holder reserves the room his seasonal hat needs, so the Santa hat never covers the top bar.
- Service worker cache `rvlabs-skeleton-0.4.0`.

### Fixed
- The backup browser test read the message before the file was read (it waits for it now).

## [0.3.0] - 2026-12-05
### Added
- **A recorded voice** (`kit/speech.js`, kit version 1.1.0, `docs/SPEECH.md`): Pip's Spanish lines are recordings made with Piper, an
  open-source voice that runs on the computer (no account, no key). A line with no recording is read by the best voice the phone has,
  ranked instead of taking the first one (which on Apple devices was a robotic voice), at a natural pitch. The player can choose that
  voice under More. Clips are cached for offline use and kept across releases.
- `npm run speech` records what is missing (`kit/tools/speech.mjs`); `.github/workflows/speech.yml` does it on GitHub when the lines
  change and commits the clips. `npm test` checks that every line of a recorded language has its clip (`scripts/test-speech.mjs`).
- Service worker cache `rvlabs-skeleton-0.3.0`.

## [0.2.0] - 2026-12-05
### Added
- **The RV Labs kit** (`kit/`, kit version 1.0.0, `docs/KIT.md`): the shared parts as small plain scripts every app vendors and never edits.
  The intro, updates, install, languages, What's new and the changelog, the footer, and three new ones below. The skeleton now runs on it.
- **Backup:** More in the footer, then Your data: export everything to a file (the share sheet on a phone) and import it back, with what it
  replaces shown first. A file from another app is never imported.
- **Seasonal costumes:** Pip wears a party hat on his birthday and New Year, a rose on Sant Jordi, a witch hat at Halloween, a Santa hat at
  Christmas and sunglasses in summer. `?season=` forces one.
- **Secrets:** five quick taps on Pip, and a party (the Konami code, or a long press on the version). Calm with reduced motion.
- **app.json:** what the app is, in one file; `kit/tools/app-json.mjs` checks every place that repeats it and `--write` rewrites them.
  `og.mjs`, `make-icons.mjs` and `new-app.mjs` read it.
- **Scripts:** `sync.mjs` copies the kit into apps (`--check` says when one is behind), `shelf.mjs` prints rvlabs.app's `projects.js` from the apps'
  `app.json`, `kit/tools/costumes.mjs` draws the costume contact sheet. The audit checks the kit, app.json, backup, costumes, secrets and CI.
- **CI:** `.github/workflows/test.yml` runs the kit check and `npm test` in headless Chrome on every push.
- Service worker cache `rvlabs-skeleton-0.2.0`.

### Changed
- `new-app.mjs` writes `app.json`, keeps the kit and the workflow, and takes `--pitch` and `--description`.

## [0.1.0] - 2026-12-05
### Added
- **The shell every RV Labs app shares:** CA, ES and EN with the choice remembered, one mute for sound and voice, an install button with help when the browser cannot install, a footer with the version, What's new and a quiet RV Labs link, a toast, the bottom nav, light and dark themes, safe areas and reduced motion.
- **Pip**, the RV Labs house mascot: a lab flask with a face, drawn as inline SVG in `mascot.js` with four poses (idle, cheer, think, oops).
- **The intro:** Pip drops in and the name pops in, about 2 seconds, once per app open, on the hub only. A tap skips it, `?intro` forces it, reduced motion turns it off. Decided before the first paint, so the hub never flashes.
- **The example feature, the Lab:** pick two elements, mix them and discover what comes out. Discoveries are saved on the phone.
- **What's new** for players (`data/news.json`) and this technical changelog, both inside the app.
- **Offline and updates:** a network-first service worker with the cache named after the version, and a reload once a new version takes over, never while the app is busy.
- **Scripts:** `validate.mjs`, `test.mjs`, `test-browser.mjs`, `make-icons.mjs`, `og.mjs`, `shots.mjs`, `frame.mjs`, `new-app.mjs` and `audit.mjs`, all on Node and Google Chrome.
- **Docs:** the conventions every app follows, how to start a new app, and templates for `SPEC.md` and `CLAUDE.md`.
- Service worker cache `rvlabs-skeleton-0.1.0`.
