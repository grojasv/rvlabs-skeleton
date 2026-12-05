# Start a new app

From nothing to a new RV Labs app on GitHub Pages. About fifteen minutes before the app-specific work starts.

## 1. Make the repo
1. On GitHub, open [grojasv/rvlabs-skeleton](https://github.com/grojasv/rvlabs-skeleton) and press **Use this template**. Name the repo with the app's id
   (lower case and dashes, for example `star-cards`). Public.
2. Clone it next to the other apps and set the commit identity for this repo:
   ```bash
   git clone https://github.com/grojasv/star-cards && cd star-cards
   git config user.name grojasv && git config user.email "4202945+grojasv@users.noreply.github.com"
   npm install
   ```

## 2. Rename everything in one command
```bash
node scripts/new-app.mjs --id star-cards --name "Star Cards" --mascot Nova --color "#c2185b" --ink "#ffffff" \
  --light "#fff4f8" --dark "#22101a" --port 8771
```
Only `--id`, `--name` and `--mascot` are required; `--short` (home screen name), `--pitch` (one line in English), `--description` (one sentence in Spanish)
and `--prefix` (storage prefix, only for an older app moving in) exist too.
Add `--dry` to see what would change. It:
- replaces the id, name, mascot name, colours, URLs and port in every file, and builds the brand in the top bar from the name;
- resets the version to 0.1.0 with a fresh `CHANGELOG.md` and one news entry, and the cache to `<id>-0.1.0`;
- writes `app.json` (the app's identity, with today as its birthday) and every place generated from it (`node kit/tools/app-json.mjs --write`);
- keeps the kit (`kit/`, untouched) and the CI workflow (`.github/workflows/test.yml`), so the app starts on the shared parts with its checks on;
- removes what belongs to the skeleton only (`docs/CONVENTIONS.md`, `docs/KIT.md`, this page, `new-app.mjs`, `audit.mjs`, `sync.mjs`, `shelf.mjs`);
- redraws the icons and `icons/og.png` from `app.json`, and prints what is left to do by hand.

Then check that nothing broke: `npm test`.

## 3. The hand work it prints
1. **Draw the mascot** in `mascot.js`. Keep the API: `svg(pose)`, `head(pose)`, `POSES` with at least `idle` and `cheer`, `NAME`, and the part classes
   (`mascot-body`, `mascot-eyes`, `mascot-pupils`, `mascot-mouth`). Then `npm run icons`, and look at the icons at 16, 32 and 192 px.
2. **Describe the app** in `app.json`: `pitch` (EN), `description` (ES), `shelf.blurb`, `birthday`. Then `node kit/tools/app-json.mjs --write`.
   **Dress the mascot:** move the `costume` anchors in `app.json` onto it and look at `node kit/tools/costumes.mjs --out costumes.png`
   (every season, every pose, light and dark; the skeleton's `docs/KIT.md` explains the anchors). Write the `secret` pool in `data/lines.json`.
3. **Give the mascot its voice:** `data/lines.json`, the `hello` and `mascotLabel` strings in `app.js`, and the first news line.
4. **Replace the example feature.** Delete `lab.js`, `mix.js`, `data/mixes.json`, their tests in `scripts/test.mjs`, their checks in `scripts/validate.mjs`
   and `scripts/test-browser.mjs`, and their lines in `sw.js` and `index.html`. Write your own screens the same way (see `docs/CONVENTIONS.md` § 4 in the skeleton).
   Keep the size checks: every screen at the `SIZES` in `scripts/test-browser.mjs` (360×640 up to 412×915, landscape 640×360 and 844×390),
   text at 130 % on 360×640 and 160 % on 390×844, and your one-screen screens' main action on screen at 360×640 (§ 10, the smallest supported screen).
5. **Colours:** check the dark `--brand` in `style.css` and the intro layer's colours.
6. **Docs:** `SPEC.md` (the plan and decisions), the summary at the top of `CLAUDE.md`, and the README's pitch, bullets and alt texts.
7. **Images:** `npm run og`, and `npm run shots` once the app has real screens (change the screens in `scripts/shots.mjs`). Look at every PNG.

## 4. Publish
1. `npm test`, then commit and push.
2. On GitHub: **Settings → Pages**, deploy from the `main` branch, root folder. The app appears at `https://grojasv.github.io/<id>/`.
3. Add it to the shelf: `node scripts/shelf.mjs ../star-cards` in the skeleton prints its `projects.js` entry for rvlabs-website; its mascot goes in
   `assets/mascots/<id>.svg` (copy `docs/mascot.svg`) and two shots.
   GitHub Actions runs `.github/workflows/test.yml` on every push: the kit check and `npm test`.
4. Check it against the standard from the skeleton's folder: `node scripts/audit.mjs ../star-cards`. Every check should pass.

## Every release after that
In the same commit: the change, a new section on top of `CHANGELOG.md`, `VERSION` in `app.js`, `CACHE` in `sw.js`, a line in `data/news.json`
when players would notice, new files in `SHELL`. `npm test` must pass.

When the skeleton releases a new kit: `node scripts/sync.mjs ../star-cards` from the skeleton, then a release of the app as above.
