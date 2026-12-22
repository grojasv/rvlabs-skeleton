// Records the app's spoken lines with a neural voice, once, so the app ships them as files: node kit/tools/speech.mjs
// The app then plays the recording for any line that has one (kit/speech.js) and the phone's voice reads the rest.
//   node kit/tools/speech.mjs              record what is missing, in the languages of speech/config.json (Spanish first)
//     --lang es,ca                         only these languages
//     --provider <name> --voice <id>       instead of what speech/config.json says
//     --force                              record again the clips that exist
//     --dry                                say what it would record and how many characters that is; no network, no files
//     --key-file <path>                    read the API key from a file instead of the environment
//   node kit/tools/speech.mjs --check      no network: every clip exists and is of the voice and spelling of the config, nothing is
//                                          stray, and every sentence of a recorded language has its clip
//   node kit/tools/speech.mjs --list       the lines, with their keys, whether they are recorded, and what the voice is given to say
//   node kit/tools/speech.mjs --slim       no network: takes the encoder's padding out of the clips that exist (the sound is the same)
//   node kit/tools/speech.mjs --voices     the voices of the provider (elevenlabs: the account's; kokoro: the model's)
//   --app <path>                           another app than the one this kit copy is in
//
// What it reads, in the app:
//   speech/config.json   { langs: ['es'], provider, voices: { es: { voice, model, style, speed, language, provider, speaker, lang,
//                        delivery, respell } } }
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
//   kokoro       Kokoro 82M (multi-lang v1.0), open source and local like Piper, on the same sherpa-onnx-node, more expressive.
//                voice: a Kokoro voice name (em_santa, am_santa…; --voices lists them), lang: the accent it reads with (es, es-419,
//                en-us, en-gb). The model (350 MB) is downloaded once into the same cache. speaker: a speaker id instead of the name.
//   elevenlabs   ELEVENLABS_API_KEY. openai: OPENAI_API_KEY. More natural, paid; the texts of the lines are sent to them.
//   say          the Mac's own voice: only to try the pipeline, it is no better than a phone's voice.
//   external     the clips come from a recorder of the app's own (a voice none of the above can run), which writes the same files and the
//                same manifest entries. This tool never records or removes them, and the language may be half recorded: --check
//                counts the sentences with no clip, and the clips nothing says any more, as a warning. Never list it in langs.
//
// Shaping the voice (both optional, per language):
//   delivery     piper and kokoro: { shout: { speed, varispeed }, calm: { speed, varispeed }, compress: { threshold, ratio },
//                normalize: -1 }. A sentence ending in '!' is said with shout, any other with calm; varispeed plays the clip faster
//                (> 1: higher and quicker) or slower; the silence around it is trimmed; then a light compressor and a peak level in
//                dBFS. Part of the voice: changing it records everything again.
//   respell      { "Mitad": "Mitá" }: whole words, case-sensitive, replaced in the text the voice is given, never in the app. The
//                key stays the sentence's own; a sentence a respelling changes gets a tag of its own (the voice's tag and the
//                spoken text), so editing one respelling records again only the sentences it touches.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, mkdtempSync, realpathSync, createWriteStream, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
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

// ---------- the pure parts: how a sentence is given to the voice and shaped after (exported for the tests) ----------
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The text the voice is given: each word of the map replaced by its respelling, whole words only (a letter or digit next to it
// means it is part of another word), case-sensitive, all at once (a respelling is never respelled again).
export function respell(text, map) {
  const words = Object.keys(map || {}).map((w) => w.normalize('NFC')).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!words.length) return text;
  const to = Object.fromEntries(Object.entries(map).map(([a, b]) => [a.normalize('NFC'), String(b).normalize('NFC')]));
  const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])(?:${words.map(escape).join('|')})(?![\\p{L}\\p{M}\\p{N}_])`, 'gu');
  return text.normalize('NFC').replace(re, (w) => to[w]);
}
// The voice's tag: everything that changes how it sounds (the provider, the voice, the model, the speed, the delivery…), never the
// respellings. Keys with no value are left out, so a config written before a field existed keeps its tag and its clips.
export function voiceTag(v) {
  const { tag, respell: _, ...sound } = v;
  return createHash('sha256').update(JSON.stringify(sound)).digest('hex').slice(0, 6);
}
// A clip's tag: the voice's, or for a sentence said with other words, one of its own from the voice's tag and those words.
export const clipTag = (tag, text, spoken) => (spoken === text ? tag : createHash('sha256').update(tag + spoken).digest('hex').slice(0, 6));
// shout for a sentence ending in '!' (a closing quote or bracket after it is fine), calm for any other.
export const mode = (text) => (/![\s"'»”’)\]]*$/.test(text) ? 'shout' : 'calm');
// Plays the samples at factor times the speed (linear interpolation): > 1 is shorter, higher and quicker.
export function varispeed(samples, factor) {
  if (!factor || factor === 1) return samples;
  const n = Math.floor(samples.length / factor), out = new Float32Array(n);
  for (let k = 0; k < n; k++) { const x = k * factor, x0 = Math.floor(x), f = x - x0; out[k] = (samples[x0] || 0) * (1 - f) + (samples[x0 + 1] || 0) * f; }
  return out;
}
// The silence before and after, cut, keeping a few milliseconds so the first and last sounds are whole.
export function trim(samples, rate, { floor = 0.005, before = 8, after = 16 } = {}) {
  let i = 0, j = samples.length - 1;
  while (i < j && Math.abs(samples[i]) < floor) i++;
  while (j > i && Math.abs(samples[j]) < floor) j--;
  return samples.slice(Math.max(0, i - Math.round(rate * before / 1000)), Math.min(samples.length, j + 1 + Math.round(rate * after / 1000)));
}
// A light compressor: an envelope follower (3 ms attack, 120 ms release) turns down what goes over the threshold by the ratio.
export function compress(samples, rate, { threshold = 0.25, ratio = 3 } = {}) {
  const out = Float32Array.from(samples), att = Math.exp(-1 / (rate * 0.003)), rel = Math.exp(-1 / (rate * 0.12));
  let env = 0;
  for (let k = 0; k < out.length; k++) {
    const x = Math.abs(out[k]);
    env = x > env ? att * env + (1 - att) * x : rel * env + (1 - rel) * x;
    if (env > threshold) out[k] *= Math.pow(env / threshold, 1 / ratio - 1);
  }
  return out;
}
// The loudest sample at db dBFS.
export function normalize(samples, db) {
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  if (!peak) return samples;
  const g = 10 ** (db / 20) / peak, out = new Float32Array(samples.length);
  for (let k = 0; k < out.length; k++) out[k] = samples[k] * g;
  return out;
}
// What delivery does to a sentence the voice has said: the speed of its mode, then the silence trimmed, compressed, levelled.
export function shape(samples, rate, text, delivery) {
  const m = delivery[mode(text)] || {};
  let s = trim(varispeed(Float32Array.from(samples), m.varispeed), rate);
  if (delivery.compress) s = compress(s, rate, delivery.compress);
  if (delivery.normalize != null) s = normalize(s, delivery.normalize);
  return s;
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
export function encode(wavFile, tmp) {
  const out = join(tmp, 'a.m4a');
  if (process.platform === 'darwin') execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '32000', wavFile, out]);
  else execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wavFile, '-c:a', 'aac', '-b:a', '32k', '-movflags', '+faststart', out]);
  return slim(readFileSync(out));
}
// An .m4a without its padding: afconvert leaves about 3 KB of empty `free` atoms in every file, near half of a short clip. The sound
// itself (mdat) is not touched; the table that says where it starts (stco) moves back by what was cut before it.
export function slim(b) {
  const atoms = [];
  for (let p = 0; p < b.length;) {
    const size = p + 8 <= b.length ? b.readUInt32BE(p) : 0;
    if (size < 8 || p + size > b.length) return b; // not a plain .m4a: left as it is
    atoms.push({ type: b.toString('latin1', p + 4, p + 8), at: p, size });
    p += size;
  }
  const mdat = atoms.find((a) => a.type === 'mdat'), moov = atoms.find((a) => a.type === 'moov');
  const cut = mdat ? atoms.filter((a) => a.type === 'free' && a.at < mdat.at).reduce((n, a) => n + a.size, 0) : 0;
  if (!mdat || !moov || atoms.filter((a) => a.type === 'mdat').length > 1 || !atoms.some((a) => a.type === 'free')) return b;
  const head = Buffer.from(b.subarray(moov.at, moov.at + moov.size)), at = head.indexOf('stco', 0, 'latin1');
  if (at < 0) return b;
  for (let i = 0, n = head.readUInt32BE(at + 8); i < n; i++) { const e = at + 12 + i * 4; head.writeUInt32BE(head.readUInt32BE(e) - cut, e); }
  return Buffer.concat(atoms.filter((a) => a.type !== 'free').map((a) => (a === moov ? head : b.subarray(a.at, a.at + a.size))));
}
function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}
// The local voices' models: fetched once and kept outside the repo, on this computer or in the CI cache.
const MODELS = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';
const cacheDir = () => process.env.RVLABS_SPEECH_CACHE || join(homedir(), '.cache', 'rvlabs-speech');
async function fetchModel(name, file, what, missing) {
  const dir = join(cacheDir(), name);
  if (existsSync(join(dir, file))) return dir;
  mkdirSync(cacheDir(), { recursive: true });
  console.log(`downloading ${what} (once)…`);
  const res = await fetch(`${MODELS}/${name}.tar.bz2`);
  if (!res.ok) throw new Error(`${missing} (${res.status})`);
  const tar = join(cacheDir(), `${name}.tar.bz2`);
  try { await pipeline(Readable.fromWeb(res.body), createWriteStream(tar)); execFileSync('tar', ['-xjf', tar, '-C', cacheDir()]); } finally { rmSync(tar, { force: true }); }
  if (!existsSync(join(dir, file))) throw new Error(`${name}.tar.bz2 has no ${file}`);
  return dir;
}
function sherpa() {
  try { return createRequire(join(root, 'package.json'))('sherpa-onnx-node'); } catch {
    try { return createRequire(import.meta.url)('sherpa-onnx-node'); } catch { throw new Error('the piper and kokoro voices need a dev dependency: npm install --save-dev sherpa-onnx-node@1.13.8'); }
  }
}
const engines = new Map();
// A Piper voice, ready to speak.
async function piper(voice) {
  if (engines.has(voice)) return engines.get(voice);
  const model = await fetchModel(`vits-piper-${voice}`, `${voice}.onnx`, `the voice ${voice}`, `no Piper voice called ${voice}: see https://rhasspy.github.io/piper-samples/ for the names`);
  const tts = new (sherpa().OfflineTts)({ model: { vits: { model: join(model, `${voice}.onnx`), tokens: join(model, 'tokens.txt'), dataDir: join(model, 'espeak-ng-data') }, numThreads: 2, provider: 'cpu' }, maxNumSentences: 1 });
  engines.set(voice, tts);
  return tts;
}
// Kokoro's voice names, from the model itself: the ONNX metadata entry speaker2id ('af_alloy->0,…,em_santa->53'), near the end of the file.
function kokoroVoices(dir) {
  const fd = openSync(join(dir, 'model.onnx'), 'r');
  try {
    const size = fstatSync(fd).size, n = Math.min(size, 1 << 20), b = Buffer.alloc(n);
    readSync(fd, b, 0, n, size - n);
    const at = b.lastIndexOf('speaker2id');
    if (at < 0) throw new Error('the Kokoro model lists no voices');
    let i = at + 'speaker2id'.length + 1, len = 0, shift = 0; // the value: a 0x12 tag, a varint length, the text
    for (;;) { const byte = b[i++]; len |= (byte & 0x7f) << shift; shift += 7; if (byte < 0x80) break; }
    return Object.fromEntries(b.toString('utf8', i, i + len).split(',').map((x) => x.split('->')).map(([name, id]) => [name, Number(id)]));
  } finally { closeSync(fd); }
}
async function kokoro(model, lang) {
  const id = `${model}|${lang}`;
  if (engines.has(id)) return engines.get(id);
  const dir = await fetchModel(model, 'model.onnx', `the Kokoro model ${model}, 350 MB`, `no Kokoro model called ${model}`);
  const lexicon = join(dir, /^en-gb/i.test(lang) ? 'lexicon-gb-en.txt' : 'lexicon-us-en.txt');
  const tts = new (sherpa().OfflineTts)({
    model: { kokoro: { model: join(dir, 'model.onnx'), voices: join(dir, 'voices.bin'), tokens: join(dir, 'tokens.txt'), dataDir: join(dir, 'espeak-ng-data'), dictDir: join(dir, 'dict'), lexicon, lang }, numThreads: 2, provider: 'cpu' },
    maxNumSentences: 1,
  });
  const e = { tts, voices: kokoroVoices(dir) };
  engines.set(id, e);
  return e;
}
// A local voice's samples, shaped by the delivery when there is one, as an .m4a.
function local({ samples, sampleRate }, text, v) {
  const s = v.delivery ? shape(samples, sampleRate, text, v.delivery) : samples;
  const tmp = mkdtempSync(join(tmpdir(), 'speech-'));
  try { writeFileSync(join(tmp, 'a.wav'), wav(s, sampleRate)); return encode(join(tmp, 'a.wav'), tmp); } finally { rmSync(tmp, { recursive: true, force: true }); }
}
const speedOf = (text, v) => (v.delivery?.[mode(text)]?.speed ?? v.speed) || 1;
const PROVIDERS = {
  piper: {
    ext: 'm4a', local: true, voice: { es: 'es_ES-davefx-medium', ca: 'ca_ES-upc_ona-medium', en: 'en_GB-alba-medium' },
    async speak(text, v) {
      const tts = await piper(v.voice);
      return local(tts.generate({ text, sid: v.speaker || 0, speed: speedOf(text, v) }), text, v);
    },
  },
  kokoro: {
    ext: 'm4a', local: true, model: 'kokoro-multi-lang-v1_0', lang: { es: 'es', en: 'en-us' },
    needs: 'a Kokoro voice name (node kit/tools/speech.mjs --provider kokoro --voices lists them)',
    async speak(text, v) {
      if (!v.lang) throw new Error('kokoro: no lang for this language (Kokoro has no Catalan): set voices.<lang>.lang, or use piper');
      const { tts, voices } = await kokoro(v.model, v.lang);
      const sid = v.speaker ?? voices[v.voice];
      if (sid == null) throw new Error(`kokoro: no voice called ${v.voice} in ${v.model}: ${Object.keys(voices).join(', ')}`);
      return local(tts.generate({ text, sid, speed: speedOf(text, v) }), text, v);
    },
    async voices() {
      const dir = await fetchModel(this.model, 'model.onnx', `the Kokoro model ${this.model}, 350 MB`, `no Kokoro model called ${this.model}`);
      return Object.entries(kokoroVoices(dir)).map(([name, id]) => `${name}  ${id}`);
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
  external: { // recorded by a tool of the app's own
    ext: 'm4a', external: true,
    speak() { throw new Error('this language is recorded by the app\'s own recorder, not by this tool'); },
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
  if (opt('provider') && opt('provider') !== (c.provider || config.provider)) for (const k of ['voice', 'model', 'settings', 'language', 'speaker', 'lang']) delete c[k]; // another provider's ids mean nothing here
  const of = (d) => (d && typeof d === 'object' ? d[lang] : d);
  const voice = opt('voice') || c.voice || of(P.voice);
  // In this order and with these names: the tag is a hash of this object, and the apps' clips are named after it.
  const v = { provider, voice, model: c.model || P.model, style: c.style, speed: c.speed, language: c.language, settings: c.settings, speaker: c.speaker };
  if (P.lang) v.lang = c.lang || of(P.lang);
  if (P.local && c.delivery) v.delivery = c.delivery;
  v.tag = voiceTag(v);
  if (c.respell) v.respell = c.respell; // not in the tag: a respelling changes only the clips of the sentences it touches
  return { v, P };
}
// The file a sentence's clip has, for this voice and its respellings.
const clipFile = (lang, key, text, v, P) => `${lang}/${key}-${clipTag(v.tag, text, respell(text, v.respell))}.${P.ext}`;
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

// Every problem a release must not ship with, and what is only worth knowing (an external language half recorded). No network.
function check(manifest, all, config) {
  const problems = [], notes = [];
  for (const [lang, clips] of Object.entries(manifest.clips)) {
    if (!LANGS.includes(lang)) { problems.push(`manifest: unknown language ${lang}`); continue; }
    const { v, P } = voiceFor(lang, config);
    const files = new Set(Object.values(clips));
    if (P.external) { // the app's recorder knows its own tags; a sentence with no clip is read by the phone
      const none = [...all[lang].keys()].filter((k) => !clips[k]).length, stale = Object.keys(clips).filter((k) => !all[lang].has(k)).length;
      if (none) notes.push(`${NAMES[lang]}: ${none} of ${all[lang].size} sentences have no recording yet (the phone's voice reads them)`);
      if (stale) notes.push(`${NAMES[lang]}: ${stale} clip(s) of sentences the app no longer says`);
    }
    for (const [key, file] of Object.entries(clips)) {
      if (!new RegExp(`^${lang}/${key}-[0-9a-f]{6}\\.\\w+$`).test(file)) problems.push(`manifest ${lang}.${key}: odd file name ${file}`);
      else if (!existsSync(rel(file)) || !statSync(rel(file)).size) problems.push(`missing or empty: speech/${file}`);
      if (P.external) continue;
      if (!all[lang].has(key)) problems.push(`speech/${file}: a clip of a sentence the app no longer says`);
      else if (v.voice && file !== clipFile(lang, key, all[lang].get(key), v, P)) problems.push(`${NAMES[lang]} sentence recorded with another voice, delivery or respelling: ${all[lang].get(key)}`);
    }
    for (const f of onDisk(lang)) if (!files.has(f)) problems.push(`stray file: speech/${f}`);
    if (files.size && !P.external) for (const [key, text] of all[lang]) if (!clips[key]) problems.push(`${NAMES[lang]} sentence with no recording: ${text}`);
  }
  for (const lang of LANGS) if (!manifest.clips[lang]) for (const f of onDisk(lang)) problems.push(`stray file: speech/${f}`);
  return { problems, notes };
}

// ---------- run ----------
async function main() {
  const config = readJson(rel('config.json'), {});
  const all = await phrases();
  const manifest = readManifest();

  if (flag('check')) {
    const { problems, notes } = check(manifest, all, config);
    for (const n of notes) console.warn(`speech: warning: ${n}`);
    if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problem(s) with the recordings: node kit/tools/speech.mjs records what is missing and removes what is stale`); process.exit(1); }
    const parts = LANGS.map((l) => { const files = Object.values(manifest.clips[l] || {}); return `${l} ${files.length}/${all[l].size}${files.length ? ` (${kb(files.reduce((n, f) => n + statSync(rel(f)).size, 0))})` : ''}`; });
    console.log(`speech: ok (recorded lines: ${parts.join(', ')})`);
    process.exit(0);
  }
  if (flag('slim')) {
    let n = 0, saved = 0;
    for (const f of LANGS.flatMap(onDisk).filter((x) => x.endsWith('.m4a'))) {
      const b = readFileSync(rel(f)), s = slim(b);
      if (s.length < b.length) { writeFileSync(rel(f), s); n++; saved += b.length - s.length; }
    }
    console.log(`speech: ${n} clips slimmed, ${kb(saved)} less`);
    process.exit(0);
  }
  if (flag('list')) {
    for (const l of LANGS) {
      const { v } = voiceFor(l, config);
      for (const [key, text] of all[l]) {
        const spoken = respell(text, v.respell);
        console.log(`${l}  ${key}  ${manifest.clips[l]?.[key] ? 'recorded' : 'phone   '}  ${text}${spoken !== text ? `  → said as: ${spoken}` : ''}`);
      }
    }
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
    if (P.external) { console.error(`${NAMES[lang]} is recorded by the app's own recorder: leave ${lang} out of langs in speech/config.json`); process.exit(2); }
    if (!v.voice) { console.error(`${NAMES[lang]}: no voice. ${v.provider} needs ${P.needs || 'one'}: set voices.${lang}.voice in speech/config.json or pass --voice`); process.exit(2); }
    const before = manifest.clips[lang] || {}, after = {};
    const todo = [];
    for (const [key, text] of all[lang]) {
      const file = clipFile(lang, key, text, v, P);
      if (!flag('force') && before[key] === file && existsSync(rel(file))) { after[key] = file; kept++; } else todo.push({ key, text, spoken: respell(text, v.respell), file });
    }
    chars += todo.reduce((n, x) => n + x.spoken.length, 0);
    if (flag('dry')) { for (const x of todo) console.log(`${lang}  would record  ${x.text}${x.spoken !== x.text ? `  → said as: ${x.spoken}` : ''}`); continue; }
    const key = todo.length ? apiKey(P) : '';
    mkdirSync(rel(lang), { recursive: true });
    try {
      for (const x of todo) {
        const audio = await P.speak(x.spoken, v, key);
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
}
// Run from the command line; imported (the tests), it only lends its pure parts.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main();
