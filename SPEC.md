# RV Labs Skeleton: spec (v1)

The template every RV Labs app starts from. Replace this page with the new app's plan: keep the headings, fill in the
sections, delete what does not apply. Decisions are made with Guille and dated; the code follows this page, not the other way round.

## Goal
What the app is for, for whom, in two or three numbered points. The first one is most of the value.

For the skeleton:
1. **A new app starts in minutes**, with the shell, the intro, the service worker and the checks already working.
2. **One written standard** (`docs/CONVENTIONS.md`) that the five apps are measured against (`scripts/audit.mjs`).
3. Keep the demo tiny: one feature that shows how a screen plugs in, and nothing else.

## Decisions

| Topic | Decision |
|---|---|
| Audience | Public GitHub template, with a live demo. No accounts; all data stays on the phone. |
| Repo | `grojasv/rvlabs-skeleton` → `https://grojasv.github.io/rvlabs-skeleton/`. Public, Pages from `main`. |
| Languages | ES / CA / EN, choice remembered. **ES is the source.** |
| Mascot | **Pip**, a round lab flask with a face and a blue cork, the RV Labs house mascot. Poses: idle, cheer, think, oops. |
| Style | A bright lab notebook: graph paper, DOS blue, yellow and cyan from rvlabs.app, ink outlines, offset shadows. Light and dark. |
| Sound | Soft synthesised effects and Pip's voice (recorded Spanish clips, the phone's best voice for the rest; see docs/SPEECH.md). On by default; one mute. |
| Example feature | The Lab: two elements make one of ten results; discoveries are saved. |
| Publishing | Guille publishes it as a template after review. |

## Screens
- **Hub:** Pip and the speech bubble, a news card when there is news the player has not seen, one card per feature (`App.homeCards`).
- **Lab** (`#/lab`): two slots, four elements, the Mix button, the result, the discoveries grid, "start again".
- **What's new** (`#/news`) and the **changelog** (`#/changelog`), from the footer.

## Data

### `data/lines.json`: the mascot's line pools, keyed by moment
```jsonc
{ "hello": { "es": ["…"], "ca": ["…"], "en": ["…"] } }   // same number of lines per language; 12 words at most, no emoji, symbols or digits
```

### `data/news.json`: What's new, newest first
```jsonc
[{ "id": 1, "version": "0.1.0", "date": "2026-12-05", "emoji": "🧪", "text": { "es": "…", "ca": "…", "en": "…" } }]
```

### `data/mixes.json`: the example feature
```jsonc
{
  "elements": { "water": { "emoji": "💧", "color": "#54fefe", "name": { "es": "Agua", "ca": "Aigua", "en": "Water" } } },
  "results": [{ "id": "steam", "n": 5, "of": ["water", "fire"], "emoji": "♨️", "name": { … } }]   // n is stable, never reused
}
```

### On the phone (`localStorage`, prefix `rvlabs-skeleton.`)
| Key | What |
|---|---|
| `lang` | `"es"`, `"ca"` or `"en"` |
| `mute` | `true` or `false` |
| `newsSeen` | the newest news id the player has seen |
| `lastVersion` | the version that ran last time (to say "updated") |
| `found` | the example feature's discovered result ids |

## Shell
Shared with every RV Labs app: see `docs/CONVENTIONS.md`.

## Later
Ideas that are agreed but not built.
