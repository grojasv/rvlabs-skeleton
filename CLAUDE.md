# RV Labs Skeleton: project rules

The starting point for every RV Labs app: a tiny real app (Pip's Lab) on the shared shell, plus the conventions, the checks and the tools.
Pip, a lab flask with a face, is the mascot, with voice and soft sounds. Plain HTML/CSS/JS, no build step, GitHub Pages under `/rvlabs-skeleton/`
(relative paths only). The plan, decisions and data formats are in `SPEC.md`; the shared rules are in `docs/CONVENTIONS.md`.

## Files
- `index.html`, `style.css`: the shell and the look (tokens on `:root`, light and dark). The `<head>` script decides the intro before the first paint.
- `app.js`: the core as `window.App` (storage, languages, data, router, mascot lines, footer, install, updates) and the hub. **`VERSION` here must match `CHANGELOG.md` and `CACHE` in `sw.js`.**
- Feature screens register themselves on `App` (`App.routes`, `App.acts`, `App.tabs`, `App.homeCards`, `App.need`): `lab.js` (the example).
- Pure rules are UMD files with no DOM, tested in `scripts/test.mjs`: `mix.js`.
- `fx.js`: effects only (intro, bursts, eyes). Never changes data; everything is skipped with `prefers-reduced-motion`. `?intro` forces the intro.
- `mascot.js`: Pip as SVG (`Mascot.svg(pose)`, `Mascot.head(pose)`), UMD so the scripts reuse it.
- `sound.js`: `Sound.play(name)` and `Sound.speak(text, lang)`. One mute for both.
- `data/lines.json`, `data/news.json`, `data/mixes.json`: all the content. Formats in `SPEC.md`.
- `raw/`: private source material, if any. **Gitignored. Never commit or publish it.**

## Content rules
- **ES is the source language.** CA (natural Catalan) and EN are translations. Every user-facing string has all 3.
- Mascot lines are spoken: 12 words at most, no emoji, no symbols, no digits.
- Content items have stable numbers (`n`), never reused or renumbered.
- No medical, nutrition or money advice.

## Rules
- `npm test` must pass before every commit: `validate.mjs`, `test.mjs` and `test-browser.mjs` (real Chrome through playwright-core; `npm install` once).
- Every rule change in a pure file gets a test. Every new screen gets a browser test, including the sizes below.
- Everything that needs a user gesture (sound, speech) happens inside a tap.
- Anything that must not be cut by an update reload calls `App.busy(true)` and then `App.busy(false)`.
- Everything on the phone is in `localStorage` under `rvlabs-skeleton.*` through `App.store`.
- Check 320×568 and 390×844, light and dark, after any UI change. Run with `npm start` (port 8770).
- Release: `VERSION` in `app.js`, a new section on top of `CHANGELOG.md` (Keep a Changelog + SemVer), `CACHE` in `sw.js` (`rvlabs-skeleton-<version>`),
  a line in `data/news.json` when a player would notice, new files in `SHELL`. All in the same commit as the change.
- Icons and `docs/mascot.svg` come from `npm run icons`, the link preview from `npm run og`, `docs/phones.png` from `npm run shots`. Never edit them by hand; look at them after.
- Tooling is Node and Google Chrome only: no uv, no Python tools.
- Commits use the GitHub noreply email (repo-local git config), never a work address.
