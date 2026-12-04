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
Only `--id`, `--name` and `--mascot` are required; `--short` (home screen name) and `--prefix` (storage prefix, only for an older app moving in) exist too.
Add `--dry` to see what would change. It:
- replaces the id, name, mascot name, colours, URLs and port in every file, and builds the brand in the top bar from the name;
- resets the version to 0.1.0 with a fresh `CHANGELOG.md` and one news entry, and the cache to `<id>-0.1.0`;
- removes what belongs to the skeleton only (`docs/CONVENTIONS.md`, this page, `new-app.mjs`, `audit.mjs`);
- redraws `icons/og.png` with the new name, and prints what is left to do by hand.

Then check that nothing broke: `npm test`.

## 3. The hand work it prints
1. **Draw the mascot** in `mascot.js`. Keep the API: `svg(pose)`, `head(pose)`, `POSES` with at least `idle` and `cheer`, `NAME`, and the part classes
   (`mascot-body`, `mascot-eyes`, `mascot-pupils`, `mascot-mouth`). Then `npm run icons`, and look at the icons at 16, 32 and 192 px.
2. **Describe the app:** `<meta name="description">` (ES) and `og:description` (EN) in `index.html`, and the manifest's description.
3. **Give the mascot its voice:** `data/lines.json`, the `hello` and `mascotLabel` strings in `app.js`, and the first news line.
4. **Replace the example feature.** Delete `lab.js`, `mix.js`, `data/mixes.json`, their tests in `scripts/test.mjs`, their checks in `scripts/validate.mjs`
   and `scripts/test-browser.mjs`, and their lines in `sw.js` and `index.html`. Write your own screens the same way (see `docs/CONVENTIONS.md` § 4 in the skeleton).
5. **Colours:** check the dark `--brand` in `style.css` and the intro layer's colours.
6. **Docs:** `SPEC.md` (the plan and decisions), the summary at the top of `CLAUDE.md`, and the README's pitch, bullets and alt texts.
7. **Images:** `npm run og`, and `npm run shots` once the app has real screens (change the screens in `scripts/shots.mjs`). Look at every PNG.

## 4. Publish
1. `npm test`, then commit and push.
2. On GitHub: **Settings → Pages**, deploy from the `main` branch, root folder. The app appears at `https://grojasv.github.io/<id>/`.
3. Add it to the shelf: a new entry in `projects.js` of rvlabs-website, its mascot in `assets/mascots/<id>.svg` (copy `docs/mascot.svg`) and two shots.
4. Check it against the standard from the skeleton's folder: `node scripts/audit.mjs ../star-cards`. Every check should pass.

## Every release after that
In the same commit: the change, a new section on top of `CHANGELOG.md`, `VERSION` in `app.js`, `CACHE` in `sw.js`, a line in `data/news.json`
when players would notice, new files in `SHELL`. `npm test` must pass.
