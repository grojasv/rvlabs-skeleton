# The voice

Every RV Labs app speaks through `kit/speech.js`. A line that has a **recording** plays it; every other text is read by the
**best voice the phone has**. The app only ever calls `Kit.speech.say(text, { lang })` (the skeleton does it through `Sound.speak`).

## How a line is said
1. A line is said sentence by sentence. `speech/manifest.json` maps the key of each sentence (a hash of its exact text) to a clip.
   When every sentence of the line has one, the clips play one after another; otherwise the phone reads the whole line, so a line
   never mixes two voices. This is what lets a score built from parts ('Juegos tres dos. Quince cero.') be recorded: each
   sentence once, not every combination.
2. Otherwise the phone's own voice reads it. The voices are ranked: the exact locale first (`es-ES`), premium, natural and enhanced
   voices over compact ones, and Apple's robotic voices (Eddy, Flo, Grandma…) last. The player can pick another one
   (`Kit.speech.section(el)`, added to the More sheet when the app has one).
3. A clip that cannot be fetched (offline and not yet cached) falls back to step 2, so a line is never lost.

Clips are downloaded in the background after the app opens and kept in their own cache (`<repo>-speech`) across releases, so
the recorded voice works offline. The service worker leaves that cache and those requests alone.

## Recording the lines
The default voice is **Piper**, an open-source voice that runs on the computer: no account, no key, no cost, and nothing is sent
anywhere. Spanish is recorded first; Catalan and English use the phone's voice until they are added to `langs`.

```bash
npm run speech                               # records what is missing, removes what is stale
npm run speech -- --dry                      # what it would record, and how many characters
npm run speech -- --list                     # every line, its key, and whether it is recorded
npm run speech -- --lang es,ca               # other languages than the config's
npm run speech -- --force                    # everything again (after changing the voice)
node kit/tools/speech.mjs --check            # part of npm test: no network
```

`.github/workflows/speech.yml` does the same on GitHub whenever the lines change, and commits the clips.

- `speech/config.json`: `{ "langs": ["es"], "provider": "piper", "voices": { "es": { "voice": "es_ES-davefx-medium" } } }`.
  `voice` is a Piper voice name (listen to them at https://rhasspy.github.io/piper-samples/); `speaker` picks one in a model
  with several, `speed` is 1 by default. The model is downloaded once into `~/.cache/rvlabs-speech`.
- Piper needs the dev dependency `sherpa-onnx-node` **1.x** (2.x dropped the phonemizer Piper needs) and an encoder:
  `afconvert` (on every Mac) or `ffmpeg`.
- Paid voices sound more natural: `"provider": "elevenlabs"` (`ELEVENLABS_API_KEY`, `voice` is a voice id, `--voices` lists
  them) or `"openai"` (`OPENAI_API_KEY`; `style` is a spoken-style instruction). `--key-file <path>` reads the key from a file;
  it never goes in the repo. With these, the texts of the lines are sent to the provider. `say` is the Mac's own voice, only to
  try the pipeline.
- `speech/phrases.mjs`: every text the app may say. `lines(vars)` is all of `data/lines.json`; a line with `{name}` is recorded
  once per value given for `name`. A text built at run time with no values listed (a player's name) is read by the phone.
- The clips (`speech/<lang>/<key>-<tag>.m4a`) and the manifest are committed. The tag is the recording voice: another voice
  makes new files, and the phones fetch them.

## One voice per mascot
Every mascot has its own voice, chosen for its personality: it is part of the character, like its colours. A new app never
keeps the skeleton's voice as it is. Pick one in `speech/config.json` (`voice`, `speaker`, `speed`), run `npm run speech`, and add
it to this table.

| Mascot | App | Voice | Speaker | Speed | Why |
|---|---|---|---|---|---|
| Pip | rvlabs-skeleton | `es_ES-davefx-medium` | | 1 | the template's default: change it in a new app |
| Bolo | padel-score | `es_ES-davefx-medium` | | 1.1 | a bouncy ball calling the score: lively |
| El Titán | gym-coach | `es_ES-sharvard-medium` | 0 (male) | 0.95 | a luchador coach: heavier, commanding |
| Sello | bitacora | `es_ES-sharvard-medium` | 1 (female) | 0.92 | an old travel journal: calm, unhurried |
| El Heladero | heladero-loco | `es_ES-sharvard-medium` | 0 (male) | 1.15 | a mad ice cream scientist: quick, excited |
| The twins | laboratorio-mellis | `es_ES-sharvard-medium` | 1 (female) | 1 | two girl hosts for small children: warm, clear |
| Duro | economics-game | `es_ES-davefx-medium` | | 0.95 | a quiz-show host: measured, clear |
| Gus | school-menu | `es_ES-sharvard-medium` | 0 (male) | 1.08 | a cheerful chef reading the menu: brisk |

The Spanish Piper voices (all free, all run locally):

| Voice | Accent | Who | Notes |
|---|---|---|---|
| `es_ES-davefx-medium` | Spain | male | clear, the default |
| `es_ES-sharvard-medium` | Spain | speaker 0 male, 1 female | two voices in one model |
| `es_ES-carlfm-x_low` | Spain | male | rougher, lower quality |
| `es_MX-ald-medium` | Mexico | male | |
| `es_MX-claude-high` | Mexico | | high quality |
| `es_AR-daniela-high` | Argentina | female | high quality |

Spain has only three good voices (davefx, and sharvard's two speakers) and all three are taken. A new mascot can still differ:
- **Speed** gives the same voice another character: 0.9 to 0.95 calm or heavy, 1.1 to 1.15 quick and excited. Keep it between
  0.85 and 1.2; past that it sounds wrong. Slower clips are also larger.
- **Another accent** when it suits the mascot (a Mexican or Argentine character).
- **A paid voice** (`elevenlabs`, `openai`) has many more voices, at the cost of an account and sending the lines out.

To hear a voice before choosing: on a throwaway branch, set the candidate in `speech/config.json` and run `npm run speech`
(it records every line again; a few minutes at most), listen to a few clips in `speech/es/`, then drop the branch. Keep the one
that sounds like the character. Each model is downloaded once and cached.

## Adding the voice to an app
`scripts/sync.mjs` brings `kit/speech.js` and `kit/tools/speech.mjs`. The rest is the app's:
1. `index.html`: `<script src="kit/speech.js"></script>` before the script that speaks. The app's speak function calls
   `Kit.speech.start({ id, onStart, onEnd })` once and `Kit.speech.say(text, { lang })` for each line; its mute calls
   `Kit.speech.stop()`. See the skeleton's `sound.js`.
2. `sw.js`: never list clips in the shell; on activate, keep every cache whose name ends in `-speech`; in `fetch`, return
   without `respondWith` for `/speech/<lang>/<file>` (the kit caches those itself). See the skeleton's `sw.js`.
3. `speech/config.json` with the mascot's own voice (above) and `speech/phrases.mjs` listing every text the app can say:
   the line pools, and the app's other spoken texts with their values (`lines({ name: [...] })`). Spoken text is built from whole
   sentences (see Rules).
4. `package.json`: the script `"speech": "node kit/tools/speech.mjs"`, `node kit/tools/speech.mjs --check` in `test`, and the
   dev dependency `sherpa-onnx-node` pinned to 1.13.8.
5. `.github/workflows/speech.yml` from the skeleton. Add to its `paths` every file the app builds spoken text in (the
   skeleton's lists only `data/**`), or a change there will not be recorded on GitHub. Pushing a workflow needs the gh token's
   `workflow` scope.
6. Tests that count caches must ignore the `-speech` cache. If the app runs a local server, it must serve `.m4a` as `audio/mp4`.
7. `npm run speech`, `npm test`, commit `speech/`. A voice picker for the phone's voice comes with the More sheet
   (`Kit.speech.section`); an app without one can call it where it has settings.

## Rules
- The unit is the **sentence**: build spoken text from whole sentences joined by '. ', never from words glued inside a sentence
  ('Juego' + ' rojo'), which cannot be recorded.
- **Change a line, record again.** `npm test` fails while a recorded language has a sentence with no clip, a clip of a sentence
  the app no longer says, or a stray file. On GitHub the speech workflow records it for you.
- `Kit.speech.say(text, { onEnd })` calls onEnd once when the line is over, however it ended (an app that listens on the
  microphone reopens it there).
- The app checks its mute before speaking, and calls `Kit.speech.stop()` when the player mutes.
