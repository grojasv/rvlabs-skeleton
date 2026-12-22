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
3. Every clip of the line is fetched before the first one plays (1.7). One that cannot be had (offline and not yet cached) sends the
   whole line to step 2, so a line is never lost and never changes voice half way.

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
node kit/tools/speech.mjs --slim             # takes the encoder's padding out of clips recorded before 1.7 (same sound, no network)
```

`.github/workflows/speech.yml` does the same on GitHub whenever the lines change, and commits the clips.

- `speech/config.json`: `{ "langs": ["es"], "provider": "piper", "voices": { "es": { "voice": "es_ES-davefx-medium" } } }`.
  `voice` is a Piper voice name (listen to them at https://rhasspy.github.io/piper-samples/); `speaker` picks one in a model
  with several, `speed` is 1 by default. The model is downloaded once into `~/.cache/rvlabs-speech`.
- Piper needs the dev dependency `sherpa-onnx-node` **1.x** (2.x dropped the phonemizer Piper needs) and an encoder:
  `afconvert` (on every Mac) or `ffmpeg`.
- **Kokoro** (kit 1.6) is the other local voice: open source (Kokoro 82M, multi-lang v1.0), on the same `sherpa-onnx-node`, free,
  nothing sent anywhere, and more expressive than Piper. `{ "provider": "kokoro", "voice": "em_santa", "lang": "es-419" }`:
  `voice` is a Kokoro voice name (`node kit/tools/speech.mjs --provider kokoro --voices` lists the model's 54 with their ids),
  `lang` the accent it reads with (`es` by default for Spanish, `es-419` Latin American, `en-us` by default for English, `en-gb`);
  `speaker` (an id) overrides the name, `speed` works as in Piper. The model (`kokoro-multi-lang-v1_0`, 350 MB to download, about
  400 MB unpacked) goes once into the same cache as Piper's voices; GitHub keeps it in the workflow's cache. Kokoro has no Catalan:
  use a Piper voice for it (each language can have its own `provider`).

### A language recorded by the app's own tool (1.7)
Some voices run on neither engine above (a Python model, say). The app then brings its own recorder for that language, and the kit
plays its clips like any other:

- `speech/config.json`: `"voices": { "ca": { "provider": "external", … } }`. Leave the language **out of `langs`**: this tool never
  records, removes or renames its clips, on a computer or on GitHub.
- The recorder writes `speech/<lang>/<key>-<tag>.m4a` (`key`: `Kit.speech.key(sentence)`; `tag`: six hex digits, its own business, new
  when the voice or the spoken text changes) and `clips.<lang>` in `speech/manifest.json`. `encode(wavFile, tmpFolder)`, `slim`,
  `respell`, `voiceTag` and `clipTag` can be imported from `kit/tools/speech.mjs`.
- The language may be **half recorded**: `--check` counts the sentences with no clip, and the clips nothing says any more, as a
  warning, not an error. A line with a sentence missing is read whole by the phone. A file nobody lists, or a listed clip that is
  not there, is still an error.
- The first example is laboratorio-mellis' Catalan (`speech/catalan/`).

### Shaping the delivery (piper and kokoro)
`delivery`, per language, makes a neural voice sound like a character rather than a reader. Every sentence is recorded on its own,
so each one gets its own energy:

```json
"delivery": { "shout": { "speed": 1.28, "varispeed": 1.04 }, "calm": { "speed": 1.05, "varispeed": 0.97 },
              "compress": { "threshold": 0.2, "ratio": 3 }, "normalize": -1 }
```

- A sentence ending in `!` is said with `shout`, every other one with `calm`. `speed` is the voice's own (it changes the tempo and
  keeps the pitch, and replaces the language's `speed`); `varispeed` then plays the clip faster or slower, like a tape: 1.04 is a
  little higher and quicker, 0.97 a little lower and heavier.
- The silence before and after each clip is trimmed (a few milliseconds are kept), so the clips of a line follow each other tightly.
- `compress` is a light compressor (over `threshold`, the level is turned down by `ratio`); `normalize` puts the loudest sample at
  that level in dBFS. Both optional. Every clip then sounds as loud as the next one.
- Plain JavaScript, no other tool: it runs the same on a Mac and on GitHub's Linux runner. Without `delivery` a clip is exactly what
  it was before 1.6.
- The delivery is part of the voice: changing any of it records every clip again.

### Respelling a word for the voice
A voice sometimes says a word wrong, or flatter than the character would. `respell` gives it another spelling, for the voice only:

```json
"respell": { "Mitad": "Mitá", "fiera": "fiéra" }
```

- Whole words, case-sensitive (`Mitad` is not `mitad`, and `fiera` does not touch `fieras`); punctuation next to the word is fine.
  The replacements are made at once, so a respelling is never respelled.
- The app, the bubble and the manifest keep the real text: the key of a sentence is its own, and the phone's voice reads the real
  words. Only the text sent to the recording voice changes. `--list` and `--dry` show `→ said as: …` where it differs.
- A sentence a respelling changes gets a tag of its own (the voice's tag and the spoken text), so adding or editing one respelling
  records again only the sentences it touches; the others keep their clips.
- Paid voices sound more natural: `"provider": "elevenlabs"` (`ELEVENLABS_API_KEY`, `voice` is a voice id, `--voices` lists
  them) or `"openai"` (`OPENAI_API_KEY`; `style` is a spoken-style instruction). `--key-file <path>` reads the key from a file;
  it never goes in the repo. With these, the texts of the lines are sent to the provider. `say` is the Mac's own voice, only to
  try the pipeline.
- `speech/phrases.mjs`: every text the app may say. `lines(vars)` is all of `data/lines.json`; a line with `{name}` is recorded
  once per value given for `name`. A text built at run time with no values listed (a player's name) is read by the phone.
- The clips (`speech/<lang>/<key>-<tag>.m4a`) and the manifest are committed. The tag is the recording voice (provider, voice,
  model, speed, delivery…): another voice makes new files, and the phones fetch them. A respelled sentence's tag also has its spoken
  text. `--check` fails on a clip whose tag is not the one the config makes now: record again.

## One voice per mascot
Every mascot has its own voice, chosen for its personality: it is part of the character, like its colours. A new app never
keeps the skeleton's voice as it is. Pick one in `speech/config.json` (`provider`, `voice`, `speaker`, `speed`, `delivery`), run
`npm run speech`, and add it to this table.

| Mascot | App | Voice | Speaker | Speed | Why |
|---|---|---|---|---|---|
| Pip | rvlabs-skeleton | `es_ES-davefx-medium` | | 1 | the template's default: change it in a new app |
| Bolo | padel-score | `es_ES-davefx-medium` | | 1.1 | a bouncy ball calling the score: lively |
| El Titán | gym-coach | kokoro `em_santa` (`es-419`, delivery); EN kokoro `am_santa` (`en-us`, delivery); no Catalan clips | | shout 1.28 × 1.04, calm 1.05 × 0.97 | a luchador coach: big, warm, shouting the hype and steady on the form |
| Sello | bitacora | `es_ES-sharvard-medium` | 1 (female) | 0.92 | an old travel journal: calm, unhurried |
| El Heladero | heladero-loco | `es_ES-sharvard-medium` | 0 (male) | 1.15 | a mad ice cream scientist: quick, excited |
| The twins | laboratorio-mellis | `es_ES-sharvard-medium` | 1 (female) | 1 | two girl hosts for small children: warm, clear |
| Duro | economics-game | `es_ES-davefx-medium` | | 0.95 | a quiz-show host: measured, clear |
| Gus | school-menu | `es_ES-sharvard-medium` | 0 (male) | 1.08 | a cheerful chef reading the menu: brisk |

El Titán's `speech/config.json`, the model for a mascot with a Kokoro voice and a delivery:

```json
{
  "langs": ["es", "en"],
  "voices": {
    "es": { "provider": "kokoro", "voice": "em_santa", "lang": "es-419",
            "delivery": { "shout": { "speed": 1.28, "varispeed": 1.04 }, "calm": { "speed": 1.05, "varispeed": 0.97 },
                          "compress": { "threshold": 0.2, "ratio": 3 }, "normalize": -1 },
            "respell": { "WaterRower": "Uáter Róuer", "Lo": "Ló" } },
    "en": { "provider": "kokoro", "voice": "am_santa", "lang": "en-us",
            "delivery": { "shout": { "speed": 1.28, "varispeed": 1.04 }, "calm": { "speed": 1.05, "varispeed": 0.97 },
                          "compress": { "threshold": 0.2, "ratio": 3 }, "normalize": -1 } }
  }
}
```

Catalan has no clips: the only male Catalan Piper voice (`ca_ES-upc_pau-x_low`) is hard to understand, and a female voice does not
fit a luchador. The phone reads Catalan.

The Spanish Piper voices (all free, all run locally):

| Voice | Accent | Who | Notes |
|---|---|---|---|
| `es_ES-davefx-medium` | Spain | male | clear, the default |
| `es_ES-sharvard-medium` | Spain | speaker 0 male, 1 female | two voices in one model |
| `es_ES-carlfm-x_low` | Spain | male | rougher, lower quality |
| `es_MX-ald-medium` | Mexico | male | |
| `es_MX-claude-high` | Mexico | | high quality |
| `es_AR-daniela-high` | Argentina | female | high quality |

Kokoro's Spanish and English voices (`kokoro-multi-lang-v1_0`; the name is what `voice` takes, the id is `speaker`):

| Voice | Id | Language | Who | Notes |
|---|---|---|---|---|
| `em_santa` | 53 | Spanish | male | jolly and big; with `es-419`, El Titán's |
| `em_alex` | 29 | Spanish | male | plain, younger |
| `ef_dora` | 28 | Spanish | female | |
| `am_santa` | 19 | English (US) | male | the English Santa: El Titán's |
| `am_adam`, `am_echo`, `am_eric`, `am_fenrir`, `am_liam`, `am_michael`, `am_onyx`, `am_puck` | 11 to 18 | English (US) | male | |
| `af_heart`, `af_bella`, `af_nicole`, `af_sarah`, `af_sky`… | 0 to 10 | English (US) | female | `af_heart` and `af_bella` are the best |
| `bm_daniel`, `bm_fable`, `bm_george`, `bm_lewis` | 24 to 27 | English (UK) | male | with `"lang": "en-gb"` |
| `bf_alice`, `bf_emma`, `bf_isabella`, `bf_lily` | 20 to 23 | English (UK) | female | with `"lang": "en-gb"` |

The Catalan Piper voices sherpa-onnx publishes: `ca_ES-upc_ona-medium` (female, the default), `ca_ES-upc_ona-x_low` (female) and
`ca_ES-upc_pau-x_low`, the only male one (lower quality, 16 kHz, hard to understand). Kokoro has no Catalan.

Spain has only three good voices (davefx, and sharvard's two speakers) and all three are taken. A new mascot can still differ:
- **Speed** gives the same voice another character: 0.9 to 0.95 calm or heavy, 1.1 to 1.15 quick and excited. Keep it between
  0.85 and 1.2; past that it sounds wrong. Slower clips are also larger.
- **Another accent** when it suits the mascot (a Mexican or Argentine character).
- **Kokoro** (above): more voices and more life, still free and local; with `delivery` a voice gets a character of its own.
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
   dev dependency `sherpa-onnx-node` pinned to 1.13.8 (Piper and Kokoro both run on it).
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
