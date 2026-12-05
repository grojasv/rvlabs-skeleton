// Records the app's spoken lines with a neural voice, once, so the app ships them as files: node kit/tools/speech.mjs
// The app then plays the recording for any line that has one (kit/speech.js) and the phone's voice reads the rest.
//   node kit/tools/speech.mjs              record what is missing, in the languages of speech/config.json (Spanish first)
//     --lang es,ca                         only these languages
//     --provider <name> --voice <id>       instead of what speech/config.json says
//     --force                              record again the clips that exist
//     --dry                                say what it would record and how many characters that is; no network, no files
//     --key-file <path>                    read the API key from a file instead of the environment
//   node kit/tools/speech.mjs --check      no network: every clip exists, nothing is stray, and every sentence of a recorded language has its clip
//   node kit/tools/speech.mjs --list       the lines, with their keys and whether they are recorded
//   node kit/tools/speech.mjs --voices     the voices of the provider's account (elevenlabs)
//   --app <path>                           another app than the one this kit copy is in
//
// What it reads, in the app:
//   speech/config.json   { langs: ['es'], provider, voices: { es: { voice, model, style, speed, language, provider } } }
//   speech/phrases.mjs   export default ({ root, json, lines }) => ({ es: [...], ca: [...], en: [...] })   every text the app may say.
//                        lines(vars) expands data/lines.json: a line with {name} once per value in vars.name[lang]; a line whose
//                        placeholder has no values is left to the phone's voice. Without the file: lines() with no vars.
// What it writes: speech/<lang>/<key>-<tag>.<ext> and speech/manifest.json, one clip per sentence (Kit.speech.sentences), so a
// score built from sentences is covered by recording each sentence once. The key is Kit.speech.key(sentence); the tag is the
// recording voice, so changing the voice makes new files and the phones fetch them. Clips nothing says any more are deleted.
//
// Providers:
//   piper        the default. Open-source voices (github.com/rhasspy/piper) that run on this computer: no account, no key, no cost,
//                nothing sent anywhere. Needs the dev dependency sherpa-onnx-node 1.x (the 2.x line dropped the phonemizer Piper
//                needs) and an encoder: afconvert (on every Mac) or ffmpeg. The voice model (60 to 80 MB) is downloaded once into
//                ~/.cache/rvlabs-speech (RVLABS_SPEECH_CACHE moves it). voice: a Piper voice name, speaker: for a model with several.
//   elevenlabs   ELEVENLABS_API_KEY. openai: OPENAI_API_KEY. More natural, paid; the texts of the lines are sent to them.
//   say          the Mac's own voice: only to try the pipeline, it is no better than a phone's voice.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, mkdtempSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const Speech = createRequire(import.meta.url)(join(HERE, '..', 'speech.js'));
const LANGS = ['es', 'ca', 'en']; // Spanish is the source language, and the first to be recorded
const NAMES = { es: 'Spanish', ca: 'Catalan', en: 'English' };

// ---------- arguments ----------
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const root = resolve(opt('app') || join(HERE, '..', '..'));
const dir = join(root, 'speech');
const rel = (f) => join(dir, f);
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };

// ---------- the lines the app may say ----------
// Every line of data/lines.json. A line with placeholders is said once per combination of the values given for them.
function lines(vars = {}) {
  const pools = readJson(join(root, 'data/lines.json'), {});
  const out = Object.fromEntries(LANGS.map((l) => [l, []]));
  for (const pool of Object.values(pools)) {
    for (const l of LANGS) {
      for (const line of pool[l] || []) {
        let texts = [line];
        for (const hole of new Set((line.match(/\{\w+\}/g) || []).map((h) => h.slice(1, -1)))) {
          const values = vars[hole]?.[l];
          texts = values ? texts.flatMap((t) => values.map((v) => t.split(`{${hole}}`).join(v))) : []; // no values: the phone reads it
        }
        out[l].push(...texts);
      }
    }
  }
  return out;
}
async function phrases() {
  const file = rel('phrases.mjs');
  const given = existsSync(file) ? await (await import(pathToFileURL(file).href)).default({ root, lines, json: (f) => readJson(join(root, f), null) }) : lines();
  const out = {};
  for (const l of LANGS) { // one entry per key, in the order given
    const seen = new Map();
    for (const text of given[l] || []) for (const t of Speech.sentences(text)) if (!seen.has(Speech.key(t))) seen.set(Speech.key(t), t); // clips are per sentence
    out[l] = seen;
  }
  return out;
}

// ---------- the providers: text in, audio bytes out ----------
async function post(url, headers, body, tries = 3) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const text = (await res.text()).slice(0, 300);
    if (i >= tries || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} ${text}`);
    await new Promise((r) => setTimeout(r, 1500 * i)); // busy or rate limited: wait and try again
  }
}
// WAV (16-bit mono) → AAC in an .m4a, which every phone plays. afconvert is on every Mac, ffmpeg on the CI machines.
function encode(wavFile, tmp) {
  const out = join(tmp, 'a.m4a');
  if (process.platform === 'darwin') execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '32000', wavFile, out]);
  else execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wavFile, '-c:a', 'aac', '-b:a', '32k', '-movflags', '+faststart', out]);
  return readFileSync(out);
}
function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}
// A Piper voice, ready to speak: the model is fetched once and kept outside the repo.
const PIPER_MODELS = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';
const engines = new Map();
async function piper(voice) {
  if (engines.has(voice)) return engines.get(voice);
  let sherpa;
  try { sherpa = createRequire(join(root, 'package.json'))('sherpa-onnx-node'); } catch {
    try { sherpa = createRequire(import.meta.url)('sherpa-onnx-node'); } catch { throw new Error('the piper voice needs a dev dependency: npm install --save-dev sherpa-onnx-node@1.13.8'); }
  }
  const cache = process.env.RVLABS_SPEECH_CACHE || join(homedir(), '.cache', 'rvlabs-speech');
  const model = join(cache, `vits-piper-${voice}`);
  if (!existsSync(join(model, `${voice}.onnx`))) {
    mkdirSync(cache, { recursive: true });
    console.log(`downloading the voice ${voice} (once)…`);
    const res = await fetch(`${PIPER_MODELS}/vits-piper-${voice}.tar.bz2`);
    if (!res.ok) throw new Error(`no Piper voice called ${voice} (${res.status}): see https://rhasspy.github.io/piper-samples/ for the names`);
    const tar = join(cache, `${voice}.tar.bz2`);
    writeFileSync(tar, Buffer.from(await res.arrayBuffer()));
    try { execFileSync('tar', ['-xjf', tar, '-C', cache]); } finally { rmSync(tar, { force: true }); }
  }
  const tts = new sherpa.OfflineTts({ model: { vits: { model: join(model, `${voice}.onnx`), tokens: join(model, 'tokens.txt'), dataDir: join(model, 'espeak-ng-data') }, numThreads: 2, provider: 'cpu' }, maxNumSentences: 1 });
  engines.set(voice, tts);
  return tts;
}
const PROVIDERS = {
  piper: {
    ext: 'm4a', voice: { es: 'es_ES-davefx-medium', ca: 'ca_ES-upc_ona-medium', en: 'en_GB-alba-medium' },
    async speak(text, v) {
      const tts = await piper(v.voice);
      const a = tts.generate({ text, sid: v.speaker || 0, speed: v.speed || 1 });
      const tmp = mkdtempSync(join(tmpdir(), 'speech-'));
      try { writeFileSync(join(tmp, 'a.wav'), wav(a.samples, a.sampleRate)); return encode(join(tmp, 'a.wav'), tmp); } finally { rmSync(tmp, { recursive: true, force: true }); }
    },
  },
  elevenlabs: {
    ext: 'mp3', env: 'ELEVENLABS_API_KEY', model: 'eleven_multilingual_v2',
    needs: 'a voice id (node kit/tools/speech.mjs --voices lists the account\'s)',
    speak: (text, v, key) => post(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(v.voice)}?output_format=mp3_44100_64`, { 'xi-api-key': key }, {
      text, model_id: v.model, ...(v.language ? { language_code: v.language } : {}), ...(v.settings ? { voice_settings: v.settings } : {}),
    }),
    async voices(key) {
      const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
      return (await res.json()).voices.map((x) => `${x.voice_id}  ${x.name}  ${Object.values(x.labels || {}).join(', ')}`);
    },
  },
  openai: {
    ext: 'mp3', env: 'OPENAI_API_KEY', model: 'gpt-4o-mini-tts', voice: 'coral',
    speak: (text, v, key) => post('https://api.openai.com/v1/audio/speech', { authorization: `Bearer ${key}` }, {
      model: v.model, voice: v.voice, input: text, response_format: 'mp3', ...(v.style ? { instructions: v.style } : {}), ...(v.speed ? { speed: v.speed } : {}),
    }),
  },
  say: { // macOS only, to try the pipeline with no key
    ext: 'm4a', voice: { es: 'Mónica', ca: 'Montse', en: 'Daniel' },
    speak(text, v) {
      const tmp = mkdtempSync(join(tmpdir(), 'speech-'));
      try {
        execFileSync('say', ['-v', v.voice, '-o', join(tmp, 'a.aiff'), text]);
        return encode(join(tmp, 'a.aiff'), tmp);
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    },
  },
};
// The voice of a language: the config, the command line over it, the provider's defaults under it.
function voiceFor(lang, config) {
  const c = { ...(config.voices?.[lang] || {}) };
  const provider = opt('provider') || c.provider || config.provider || 'piper';
  const P = PROVIDERS[provider];
  if (!P) throw new Error(`unknown provider ${provider} (${Object.keys(PROVIDERS).join(', ')})`);
  if (opt('provider') && opt('provider') !== (c.provider || config.provider)) for (const k of ['voice', 'model', 'settings', 'language', 'speaker']) delete c[k]; // another provider's ids mean nothing here
  const voice = opt('voice') || c.voice || (typeof P.voice === 'object' ? P.voice[lang] : P.voice);
  const v = { provider, voice, model: c.model || P.model, style: c.style, speed: c.speed, language: c.language, settings: c.settings, speaker: c.speaker };
  v.tag = createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 6);
  return { v, P };
}
function apiKey(P) {
  if (!P.env) return '';
  const key = opt('key-file') ? readFileSync(opt('key-file'), 'utf8').trim() : process.env[P.env];
  if (!key) throw new Error(`no API key: set ${P.env} or pass --key-file <path>`);
  return key;
}

// ---------- what is on disk ----------
const manifestFile = rel('manifest.json');
const readManifest = () => { const m = readJson(manifestFile, null); return m && m.clips ? m : { clips: {} }; };
const onDisk = (lang) => (existsSync(rel(lang)) ? readdirSync(rel(lang)).filter((f) => !f.startsWith('.')).map((f) => `${lang}/${f}`) : []);
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

// Every problem a release must not ship with. No network.
function check(manifest, all) {
  const problems = [];
  for (const [lang, clips] of Object.entries(manifest.clips)) {
    if (!LANGS.includes(lang)) { problems.push(`manifest: unknown language ${lang}`); continue; }
    const files = new Set(Object.values(clips));
    for (const [key, file] of Object.entries(clips)) {
      if (!new RegExp(`^${lang}/${key}-[0-9a-f]{6}\\.\\w+$`).test(file)) problems.push(`manifest ${lang}.${key}: odd file name ${file}`);
      else if (!existsSync(rel(file)) || !statSync(rel(file)).size) problems.push(`missing or empty: speech/${file}`);
      if (!all[lang].has(key)) problems.push(`speech/${file}: a clip of a sentence the app no longer says`);
    }
    for (const f of onDisk(lang)) if (!files.has(f)) problems.push(`stray file: speech/${f}`);
    if (files.size) for (const [key, text] of all[lang]) if (!clips[key]) problems.push(`${NAMES[lang]} sentence with no recording: ${text}`);
  }
  for (const lang of LANGS) if (!manifest.clips[lang]) for (const f of onDisk(lang)) problems.push(`stray file: speech/${f}`);
  return problems;
}

// ---------- run ----------
const config = readJson(rel('config.json'), {});
const all = await phrases();
const manifest = readManifest();

if (flag('check')) {
  const problems = check(manifest, all);
  if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problem(s) with the recordings: node kit/tools/speech.mjs records what is missing and removes what is stale`); process.exit(1); }
  const parts = LANGS.map((l) => { const files = Object.values(manifest.clips[l] || {}); return `${l} ${files.length}/${all[l].size}${files.length ? ` (${kb(files.reduce((n, f) => n + statSync(rel(f)).size, 0))})` : ''}`; });
  console.log(`speech: ok (recorded lines: ${parts.join(', ')})`);
  process.exit(0);
}
if (flag('list')) {
  for (const l of LANGS) for (const [key, text] of all[l]) console.log(`${l}  ${key}  ${manifest.clips[l]?.[key] ? 'recorded' : 'phone   '}  ${text}`);
  process.exit(0);
}
if (flag('voices')) {
  const { P } = voiceFor('es', config);
  if (!P.voices) { console.error('this provider has no voice list here'); process.exit(2); }
  console.log((await P.voices(apiKey(P))).join('\n'));
  process.exit(0);
}

const langs = (opt('lang') ? opt('lang').split(',') : config.langs || ['es']).filter((l) => LANGS.includes(l)).sort((a, b) => LANGS.indexOf(a) - LANGS.indexOf(b));
let recorded = 0, kept = 0, removed = 0, chars = 0;
for (const lang of langs) {
  const { v, P } = voiceFor(lang, config);
  if (!v.voice) { console.error(`${NAMES[lang]}: no voice. ${v.provider} needs ${P.needs || 'one'}: set voices.${lang}.voice in speech/config.json or pass --voice`); process.exit(2); }
  const before = manifest.clips[lang] || {}, after = {};
  const todo = [];
  for (const [key, text] of all[lang]) {
    const file = `${lang}/${key}-${v.tag}.${P.ext}`;
    if (!flag('force') && before[key] === file && existsSync(rel(file))) { after[key] = file; kept++; } else todo.push({ key, text, file });
  }
  chars += todo.reduce((n, x) => n + x.text.length, 0);
  if (flag('dry')) { for (const x of todo) console.log(`${lang}  would record  ${x.text}`); continue; }
  const key = todo.length ? apiKey(P) : '';
  mkdirSync(rel(lang), { recursive: true });
  try {
    for (const x of todo) {
      const audio = await P.speak(x.text, v, key);
      if (!audio.length) throw new Error(`empty audio for: ${x.text}`);
      writeFileSync(rel(x.file), audio);
      after[x.key] = x.file;
      recorded++;
      process.stdout.write(`\r${NAMES[lang]}: ${recorded} recorded`);
    }
  } finally {
    // Whatever happened, the manifest names exactly the clips that exist: a run that stops half way can be run again.
    if (recorded) process.stdout.write('\n');
    for (const [k, f] of Object.entries(before)) if (!after[k] && all[lang].has(k) && existsSync(rel(f))) after[k] = f; // not re-recorded yet: keep the old clip
    manifest.clips[lang] = Object.fromEntries(Object.entries(after).sort());
    const wanted = new Set(Object.values(after));
    for (const f of onDisk(lang)) if (!wanted.has(f)) { rmSync(rel(f)); removed++; }
    if (!Object.keys(after).length) { delete manifest.clips[lang]; if (existsSync(rel(lang)) && !readdirSync(rel(lang)).length) rmSync(rel(lang), { recursive: true }); }
    manifest.clips = Object.fromEntries(LANGS.filter((l) => manifest.clips[l]).map((l) => [l, manifest.clips[l]]));
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  }
}
if (flag('dry')) console.log(`dry run: ${chars} characters to record in ${langs.join(', ')}; ${kept} clips already there`);
else console.log(`speech: ${recorded} recorded (${chars} characters), ${kept} kept, ${removed} removed → speech/manifest.json`);
