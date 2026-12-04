# Changelog

All notable changes to RV Labs Skeleton. Format: [Keep a Changelog](https://keepachangelog.com/), versions: [SemVer](https://semver.org/). New feature = minor, fix or content tweak = patch.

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
