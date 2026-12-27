# RV Labs Skeleton: project rules

The starting point for every RV Labs app: a tiny real app (Pip's Lab) on the shared shell, plus the conventions, the checks and the tools.
Pip, a lab flask with a face, is the mascot, with voice and soft sounds. Plain HTML/CSS/JS, no build step, GitHub Pages at https://skeleton.rvlabs.app/
(`CNAME`; relative paths only). The plan, decisions and data formats are in `SPEC.md`; the shared rules are in `docs/CONVENTIONS.md`.
The shared parts are the RV Labs kit in `kit/` (`docs/KIT.md`): the skeleton is where the kit is written; apps get copies through `scripts/sync.mjs`.

## Files
- `app.json`: what the app is (id, names, colours, URLs, birthday, the mascot's costume anchors). `node kit/tools/app-json.mjs --write` writes the places that repeat it.
- `index.html`, `style.css`: the shell and the look (tokens on `:root`, light and dark). `kit/intro.js` in `<head>` decides the intro before the first paint.
- `app.js`: the core as `window.App` (storage, data, router, mascot lines, the hub) on the kit (languages, footer, install, What's new, updates). **`VERSION` here must match `CHANGELOG.md` and `CACHE` in `sw.js`.**
- `kit/`: the shared kit (`docs/KIT.md`). A kit change: edit, `node kit/tools/check.mjs --write`, bump `kit/VERSION` and `Kit.VERSION` for a release, test, then sync it to the apps.
- Feature screens register themselves on `App` (`App.routes`, `App.acts`, `App.tabs`, `App.homeCards`, `App.need`): `lab.js` (the example).
- Pure rules are UMD files with no DOM, tested in `scripts/test.mjs`: `mix.js`.
- `fx.js`: effects only (intro, bursts, eyes). Never changes data; everything is skipped with `prefers-reduced-motion`. `?intro` forces the intro.
- `mascot.js`: Pip as SVG (`Mascot.svg(pose)`, `Mascot.head(pose)`), UMD so the scripts reuse it.
- `sound.js`: `Sound.play(name)` (the kit's palette, `kit/sound.js`: Pip's jingle from `app.json` `sound`, success, error, win, notice, pop; moments only,
  never ordinary taps) and `Sound.speak(text, lang)` (a line waits for a jingle). One mute for sound, voice and vibration. The voice is `kit/speech.js`: recorded clips in `speech/`
  (`npm run speech` after changing a line), the phone's voice for the rest. See `docs/SPEECH.md`.
- `data/lines.json`, `data/news.json`, `data/mixes.json`: all the content. Formats in `SPEC.md`.
- `raw/`: private source material, if any. **Gitignored. Never commit or publish it.**

## Content rules
- **ES is the source language.** CA (natural Catalan) and EN are translations. Every user-facing string has all 3.
- Mascot lines are spoken: 12 words at most, no emoji, no symbols, no digits.
- Content items have stable numbers (`n`), never reused or renumbered.
- No medical, nutrition or money advice.

## Rules
- `npm test` must pass before every commit: the kit check, the app.json check, `validate.mjs`, `test.mjs` and `test-browser.mjs` (real Chrome through playwright-core; `npm install` once). CI runs the same (`.github/workflows/test.yml`).
- Every rule change in a pure file gets a test. Every new screen gets a browser test, including the sizes below.
- Everything that needs a user gesture (sound, speech) happens inside a tap.
- Anything that must not be cut by an update reload calls `App.busy(true)` and then `App.busy(false)`.
- Everything on the phone is in `localStorage` under `rvlabs-skeleton.*` through `App.store`.
- Phones are upright (conventions § 10): on its side a phone sees `kit/turn.js`, so no sideways phone layouts. Smallest supported screen: 360×640. The browser test checks 360×640, 390×844, 412×915 and 1280×720 (tablets, computers), light and dark, text at 130 % on 360×640 and 160 % on 390×844. Look at 360×640 and 390×844 after any UI change. Run with `npm start` (port 8770).
- Release: `VERSION` in `app.js`, a new section on top of `CHANGELOG.md` (Keep a Changelog + SemVer), `CACHE` in `sw.js` (`rvlabs-skeleton-<version>`),
  a line in `data/news.json` when a player would notice, new files in `SHELL`. All in the same commit as the change.
- Icons and `docs/mascot.svg` come from `npm run icons` (the kit's one recipe, `kit/tools/icons.mjs`; the family rules for mascots, icons and the name under the icon are in `docs/CONVENTIONS.md` § 8), the link preview from `npm run og`, `docs/phones.png` from `npm run shots`. Never edit them by hand; look at them after.
- Tooling is Node and Google Chrome only: no uv, no Python tools.
- Commits use the GitHub noreply email (repo-local git config), never a work address.
- Releases: `node kit/tools/release.mjs --patch|--minor --note "…"` bumps `VERSION`, `CACHE` and the CHANGELOG in one go.
- Every app lives at `https://<subdomain>.rvlabs.app/` (`docs/CONVENTIONS.md` § 2): `node scripts/subdomain.mjs <app>` moves one or claims a new one.
  Moving an address strands the data players saved at the old one: no migration, by decision.
- `.github/workflows/kit-update.yml` is the template every app gets (`node scripts/sync.mjs --workflow <app>`); here it finds nothing to do.
  `scripts/kit-update.mjs` is what it runs. Never add an app-specific change to it.
