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
Only `--id`, `--name` and `--mascot` are required; `--short` (the name under the icon on a phone: one short word, needed when the name is long), `--subdomain` (the app's address,
`https://<subdomain>.rvlabs.app/`; default: `--short` in lower-case ASCII, so `--short Stars` gives `stars.rvlabs.app`), `--pitch` (one line in English), `--description` (one sentence in Spanish)
and `--prefix` (storage prefix, only for an older app moving in) exist too.
Add `--dry` to see what would change. It:
- replaces the id, name, mascot name, colours, URLs and port in every file, and builds the brand in the top bar from the name;
- resets the version to 0.1.0 with a fresh `CHANGELOG.md` and one news entry, and the cache to `<id>-0.1.0`;
- writes `app.json` (the app's identity, with today as its birthday, its `subdomain` and `url`) and every place generated from it
  (`node kit/tools/app-json.mjs --write`), the `CNAME` file with its address among them;
- keeps the kit (`kit/`, untouched) and the workflows: `.github/workflows/test.yml` (CI) and `.github/workflows/kit-update.yml` (the kit
  updates itself every day when the app's tests pass with it), so the app starts on the shared parts with its checks on;
- keeps the sound (`kit/sound.js` behind the app's one mute, with a **placeholder jingle** in `app.json` `sound`) and the share card
  (`kit/share.js`, the Lab's **Share** button) wired, as examples to keep;
- removes what belongs to the skeleton only (`docs/CONVENTIONS.md`, `docs/KIT.md`, this page, `new-app.mjs`, `audit.mjs`, `sync.mjs`, `kit-update.mjs`, `shelf.mjs`, `subdomain.mjs`);
- redraws the icons and `icons/og.png` from `app.json`, and prints what is left to do by hand.

Then check that nothing broke: `npm test`.

## 3. The hand work it prints
1. **Draw the mascot** in `mascot.js`. Keep the API: `svg(pose)`, `head(pose)`, `POSES` with at least `idle` and `cheer`, `NAME`, and the part classes
   (`mascot-body`, `mascot-eyes`, `mascot-pupils`, `mascot-mouth`). Mark sparkles, steam and shadows `mascot-deco`, set `colors.ink` (its outline colour) and `colors.icon` (a flat colour
   its head stands out on, unlike the other apps') in `app.json`. Then `npm run icons`, and look at the icons at 16, 32 and 48 px, the maskable one too.
   The family rules are in [CONVENTIONS.md § 8](CONVENTIONS.md#8-the-mascot).
2. **Describe the app** in `app.json`: `pitch` (EN), `description` (ES), `shelf.blurb`, `birthday`. Then `node kit/tools/app-json.mjs --write`.
   **Dress the mascot:** move the `costume` anchors in `app.json` onto it and look at `node kit/tools/costumes.mjs --out costumes.png`
   (every season, every pose, light and dark; the skeleton's `docs/KIT.md` explains the anchors). Write the `secret` pool in `data/lines.json`.
3. **Give the mascot its voice:** `data/lines.json`, the `hello` and `mascotLabel` strings in `app.js`, and the first news line.
   **And its jingle:** replace the placeholder in `app.json` `sound` with a motif of its own (a new app never keeps the skeleton's jingle,
   like the voice): the format and the jingle table are in the skeleton's `docs/KIT.md` ("One jingle per mascot"). Tune it by ear on
   `#/sounds`, and add the mascot's row to that table. Sounds are for moments only: the jingle on a mascot tap and on wins, success and error.
4. **Replace the example feature.** Keep a share card where your app shows a result (`Kit.share.open`, as the Lab's Share button does; the
   audit's `share-card` check wants one) and a sounds page if you like (the Lab's `#/sounds`). Delete `lab.js`, `mix.js`, `data/mixes.json`, their tests in `scripts/test.mjs`, their checks in `scripts/validate.mjs`
   and `scripts/test-browser.mjs`, and their lines in `sw.js` and `index.html`. Write your own screens the same way (see `docs/CONVENTIONS.md` § 4 in the skeleton).
   Keep the size checks: every screen at the `SIZES` in `scripts/test-browser.mjs` (360×640 up to 412×915, and 1280×720 for tablets and computers),
   text at 130 % on 360×640 and 160 % on 390×844, and your one-screen screens' main action on screen at 360×640 (§ 10, the smallest supported screen).
   Phones are upright: `index.html` loads `kit/turn.js`, so a phone on its side sees "turn your phone" with your mascot and needs no layout. Only if the app is
   played sideways on purpose: `data-sideways` on `<html>`, that script line and its `SHELL` entry out, and 640×360 instead of 1280×720 in `SIZES`.
5. **Colours:** check the dark `--brand` in `style.css` and the intro layer's colours.
6. **Docs:** `SPEC.md` (the plan and decisions), the summary at the top of `CLAUDE.md`, and the README's pitch, bullets and alt texts.
7. **Images:** `npm run og`, and `npm run shots` once the app has real screens (change the screens in `scripts/shots.mjs`). Look at every PNG.

## 4. Publish
1. `npm test`, then commit and push.
2. Claim the address, from the skeleton's folder: `node scripts/subdomain.mjs ../star-cards`. It turns Pages on (the `main` branch,
   root folder), sets the custom domain from `CNAME`, waits for the certificate (under a minute for the skeleton; if it takes longer than
   15 minutes it stops with exit 3: run it again later), enforces HTTPS, sets the repo's homepage and checks `https://stars.rvlabs.app/` live. No DNS work: the wildcard
   and the verified domain are there for good ([CONVENTIONS.md § 2](CONVENTIONS.md#2-browser-facing-conventions)).
3. Add it to the shelf: `node scripts/shelf.mjs ../star-cards` in the skeleton prints its `projects.js` entry for rvlabs-website; its mascot goes in
   `assets/mascots/<id>.svg` (copy `docs/mascot.svg`) and two shots.
   GitHub Actions runs `.github/workflows/test.yml` on every push: the kit check and `npm test`. **Settings → Actions → General** must allow
   actions; then run **Actions → Kit update → Run workflow** once: it ends with nothing to do, and from then on the kit updates itself.
4. Check it against the standard from the skeleton's folder: `node scripts/audit.mjs ../star-cards`. Every check should pass.

## Every release after that
In the same commit: the change, a new section on top of `CHANGELOG.md`, `VERSION` in `app.js`, `CACHE` in `sw.js`, a line in `data/news.json`
when players would notice, new files in `SHELL`. `npm test` must pass.

`node kit/tools/release.mjs --patch|--minor --note "…"` does the version, cache and changelog in one go.

When the skeleton releases a new kit of the same major version, the kit-update workflow installs it by itself once the app's tests pass
with it. A new major version, or a new `kit-update.yml`, is done by hand: `node scripts/sync.mjs --workflow ../star-cards` from the
skeleton, then a release of the app as above.
