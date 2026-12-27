// Tests for the voice (kit/speech.js and kit/tools/speech.mjs): node scripts/test-speech.mjs
// 1. The pure rules in Node: the key of a text, which of a phone's voices is picked, and the recording tool's respellings, tags and
//    delivery (shout or calm, the varispeed, the trim, the level).
// 2. The recording tool end to end on a throwaway app, with the Mac's own voice (macOS only: it needs `say` and `afconvert`).
// 3. Real Chrome: a recorded line plays its clip and is cached, a line with no clip is read by the best phone voice, a clip that
//    cannot be fetched falls back to the phone, cached clips play with no network, mute silences both, the picker remembers.
//    The phone's voices are faked (a headless Chrome has none) and the clips are a silent WAV, so the test makes no noise.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve, ROOT } from './serve.mjs';

const Speech = createRequire(import.meta.url)(join(ROOT, 'kit/speech.js'));
const TOOL = join(ROOT, 'kit/tools/speech.mjs');
const Tool = await import(TOOL); // imported, it only lends its pure parts
let passed = 0, failed = 0;
const fail = (name, e) => { failed++; console.error(`✗ ${name}\n  ${String(e.message).split('\n').slice(0, 8).join('\n  ')}`); };
function test(name, fn) { try { fn(); passed++; } catch (e) { fail(name, e); } }

// ---------- 1. pure ----------
test('key: the same for the same text, whatever the spaces and the Unicode form', () => {
  // No mascot's name in this text: new-app.mjs renames Pip everywhere, and the key is fixed.
  assert.equal(Speech.key('¡Hola! Soy el matraz. Bienvenido al laboratorio.'), '2fq2hnznat3', 'a key never changes: clips are named after it');
  assert.equal(Speech.key('  ¡Hola!   Soy Pip.\n'), Speech.key('¡Hola! Soy Pip.'));
  assert.equal(Speech.key('Mónica'), Speech.key('Mónica'), 'ó typed as o + accent is the same text');
  assert.notEqual(Speech.key('¡Hola!'), Speech.key('¡Hola'));
  assert.match(Speech.key(''), /^[0-9a-z]{11}$/);
});
const V = (name, lang, voiceURI = name, more = {}) => ({ name, lang, voiceURI, localService: true, default: false, ...more });
const IPHONE = [ // Safari lists them by name: the robotic ones come first
  V('Eddy', 'es-ES', 'com.apple.eloquence.es-ES.Eddy'), V('Flo', 'es-ES', 'com.apple.eloquence.es-ES.Flo'), V('Grandma', 'es-MX', 'com.apple.eloquence.es-MX.Grandma'),
  V('Mónica', 'es-ES', 'com.apple.voice.compact.es-ES.Monica'), V('Paulina', 'es-MX', 'com.apple.voice.compact.es-MX.Paulina'),
  V('Albert', 'en-US', 'com.apple.speech.synthesis.voice.Albert'), V('Daniel', 'en-GB', 'com.apple.voice.compact.en-GB.Daniel'), V('Samantha', 'en-US', 'com.apple.voice.compact.en-US.Samantha'),
  V('Eddy', 'en-GB', 'com.apple.eloquence.en-GB.Eddy'), V('Thomas', 'fr-FR', 'com.apple.voice.compact.fr-FR.Thomas'),
];
const names = (list, lang) => Speech.rank(list, lang).map((v) => `${v.name} ${v.lang}`);
test('rank: Spanish picks Mónica, not the first voice by name', () => {
  assert.deepEqual(names(IPHONE, 'es'), ['Mónica es-ES', 'Paulina es-MX', 'Eddy es-ES', 'Flo es-ES', 'Grandma es-MX']);
});
test('rank: a downloaded enhanced or premium voice wins over the compact one', () => {
  const list = [...IPHONE, V('Marisol', 'es-ES', 'com.apple.voice.enhanced.es-ES.Marisol'), V('Jorge', 'es-ES', 'com.apple.voice.premium.es-ES.Jorge')];
  assert.deepEqual(names(list, 'es').slice(0, 3), ['Jorge es-ES', 'Marisol es-ES', 'Mónica es-ES']);
});
test('rank: Catalan uses a Catalan voice, and a Spanish one when there is none', () => {
  assert.equal(names(IPHONE, 'ca')[0], 'Mónica es-ES');
  assert.equal(names([...IPHONE, V('Montse', 'ca-ES', 'com.apple.voice.compact.ca-ES.Montserrat')], 'ca')[0], 'Montse ca-ES');
});
test('rank: English prefers British, never a novelty voice, and no other language', () => {
  assert.deepEqual(names(IPHONE, 'en'), ['Daniel en-GB', 'Samantha en-US', 'Eddy en-GB', 'Albert en-US']);
  assert.equal(Speech.score(V('Thomas', 'fr-FR'), 'es'), null);
});
test('rank: Android codes (es_ES) and Edge natural voices', () => {
  assert.equal(names([V('español España', 'es_ES'), V('español Estados Unidos', 'es_US')], 'es')[0], 'español España es_ES');
  const edge = [V('Microsoft Helena - Spanish (Spain)', 'es-ES'), V('Microsoft Elvira Online (Natural) - Spanish (Spain)', 'es-ES', undefined, { localService: false })];
  assert.match(names(edge, 'es')[0], /Natural/);
});

test('respell: whole words only, case-sensitive, next to punctuation, with accents', () => {
  const map = { Mitad: 'Mitá', fiera: 'fiéra', 'buenos días': 'buenos díass' };
  assert.equal(Tool.respell('¡Mitad del combate, fiera!', map), '¡Mitá del combate, fiéra!');
  assert.equal(Tool.respell('¿Fiera? fiera. (fiera) «fiera»', map), '¿Fiera? fiéra. (fiéra) «fiéra»', 'case-sensitive; punctuation is not part of a word');
  assert.equal(Tool.respell('Las fieras, la Mitadita, aMitad.', map), 'Las fieras, la Mitadita, aMitad.', 'never inside another word');
  assert.equal(Tool.respell('fieraé fieraá éfiera', map), 'fieraé fieraá éfiera', 'an accented letter is part of the word');
  assert.equal(Tool.respell('Mitad'.normalize('NFD') + ' fiera', map), 'Mitá fiéra', 'any Unicode form');
  assert.equal(Tool.respell('Hola, buenos días.', map), 'Hola, buenos díass.', 'several words');
  assert.equal(Tool.respell('Mitad fiera', { Mitad: 'fiera', fiera: 'Mitad' }), 'fiera Mitad', 'all at once: a respelling is never respelled');
  assert.equal(Tool.respell('Sigue así.', undefined), 'Sigue así.');
});
test('tags: an old config keeps its tag; the sound changes it; a respelling does not, except for the sentences it changes', () => {
  const piper = { provider: 'piper', voice: 'es_ES-davefx-medium', model: undefined, style: undefined, speed: undefined, language: undefined, settings: undefined, speaker: undefined };
  const recorded = Object.values(JSON.parse(readFileSync(join(ROOT, 'speech/manifest.json'), 'utf8')).clips.es || {})[0];
  if (recorded) assert.equal(Tool.voiceTag(piper), recorded.match(/-([0-9a-f]{6})\./)[1], 'the tag of the clips this app has');
  assert.equal(Tool.voiceTag({ provider: 'piper', voice: 'es_ES-sharvard-medium', speed: 0.95, speaker: 0 }), Tool.voiceTag({ provider: 'piper', voice: 'es_ES-sharvard-medium', model: undefined, speed: 0.95, speaker: 0 }));
  const delivery = { shout: { speed: 1.28, varispeed: 1.04 }, calm: { speed: 1.05, varispeed: 0.97 }, compress: { threshold: 0.2, ratio: 3 }, normalize: -1 };
  const kokoro = { provider: 'kokoro', voice: 'em_santa', model: 'kokoro-multi-lang-v1_0', lang: 'es-419', delivery };
  const tag = Tool.voiceTag(kokoro);
  assert.notEqual(Tool.voiceTag({ ...kokoro, delivery: { ...delivery, normalize: -2 } }), tag, 'the delivery is part of the voice');
  assert.notEqual(Tool.voiceTag({ ...kokoro, model: 'kokoro-multi-lang-v1_1' }), tag, 'and the model');
  assert.equal(Tool.voiceTag({ ...kokoro, respell: { Mitad: 'Mitá' }, tag: 'abcdef' }), tag, 'the respellings are not');
  const clip = (text, map) => Tool.clipTag(tag, text, Tool.respell(text, map));
  assert.equal(clip('Sigue así.', { Mitad: 'Mitá' }), tag, 'a sentence no respelling touches keeps the voice\'s tag');
  const mitad = clip('¡Mitad del combate!', { Mitad: 'Mitá' });
  assert.match(mitad, /^[0-9a-f]{6}$/);
  assert.notEqual(mitad, tag);
  assert.equal(clip('¡Mitad del combate!', { Mitad: 'Mitá', fiera: 'fiéra' }), mitad, 'another respelling leaves it alone');
  assert.notEqual(clip('¡Mitad del combate!', { Mitad: 'Mitáa' }), mitad, 'editing its own records it again');
});
test('delivery: shout for a sentence ending in !, calm for the others', () => {
  for (const t of ['¡Vamos!', '¡A darle con todo!', '«¡Vamos!»', '¡Vamos! ']) assert.equal(Tool.mode(t), 'shout', t);
  for (const t of ['Sigue así.', '¿Listo?', '¡Vamos! Sigue.', 'Uno…', 'Hola']) assert.equal(Tool.mode(t), 'calm', t);
});
test('delivery: varispeed, trim and level', () => {
  const s = Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 10) * 0.5);
  assert.equal(Tool.varispeed(s, 1.04).length, Math.floor(24000 / 1.04));
  assert.equal(Tool.varispeed(s, 0.97).length, Math.floor(24000 / 0.97));
  assert.equal(Tool.varispeed(s, 1), s);
  const v = Tool.varispeed(s, 2);
  assert.ok(Math.abs(v[100] - s[200]) < 1e-6, 'factor 2 takes every other sample');
  const padded = new Float32Array(48000); padded.set(s.subarray(0, 2400), 24000); // 1 s of silence, 0.1 s of sound, silence
  const t = Tool.trim(padded, 24000);
  assert.ok(t.length > 2300 && t.length < 2400 + 24 * 8 + 24 * 16 + 2, `trimmed to the sound and a few ms: ${t.length}`);
  const n = Tool.normalize(s, -1);
  assert.ok(Math.abs(Math.max(...n.map(Math.abs)) - 10 ** (-1 / 20)) < 1e-6, 'the peak at -1 dBFS');
  const c = Tool.compress(s, 24000, { threshold: 0.2, ratio: 3 });
  assert.ok(Math.max(...c.subarray(2400).map(Math.abs)) < 0.4 && c.length === s.length, 'louder than the threshold is turned down (after the attack)');
  const shaped = Tool.shape(padded, 24000, '¡Vamos!', { shout: { varispeed: 1.04 }, normalize: -1 });
  assert.ok(shaped.length < t.length && Math.abs(Math.max(...shaped.map(Math.abs)) - 10 ** (-1 / 20)) < 1e-6);
});

// ---------- 2. the recording tool ----------
const tool = (app, ...args) => { try { return { ok: true, out: execFileSync('node', [TOOL, '--app', app, ...args], { encoding: 'utf8', stdio: 'pipe' }) }; } catch (e) { return { ok: false, out: `${e.stdout}${e.stderr}` }; } };
const hasSay = process.platform === 'darwin';
if (hasSay) {
  const app = mkdtempSync(join(tmpdir(), 'speech-app-'));
  try {
    mkdirSync(join(app, 'data'));
    const write = (lines) => writeFileSync(join(app, 'data/lines.json'), JSON.stringify(lines));
    const lines = { hello: { es: ['Hola.', 'Es {name}.'], ca: ['Hola.', 'És {name}.'], en: ['Hello.', 'It is {name}.'] } };
    write(lines);
    mkdirSync(join(app, 'speech'));
    writeFileSync(join(app, 'speech/phrases.mjs'), "export default ({ lines }) => lines({ name: { es: ['agua', 'fuego'], ca: ['aigua', 'foc'], en: ['water', 'fire'] } });\n");
    writeFileSync(join(app, 'speech/config.json'), JSON.stringify({ langs: ['es'], provider: 'say' }));
    const manifest = () => JSON.parse(readFileSync(join(app, 'speech/manifest.json'), 'utf8'));
    test('tool: with nothing recorded the check passes (the phone reads everything)', () => assert.ok(tool(app, '--check').ok));
    test('tool: records Spanish only, one clip per line and per name', () => {
      const r = tool(app);
      assert.ok(r.ok, r.out);
      assert.deepEqual(Object.keys(manifest().clips), ['es']);
      assert.deepEqual(Object.keys(manifest().clips.es).sort(), ['Hola.', 'Es agua.', 'Es fuego.'].map(Speech.key).sort());
      for (const f of Object.values(manifest().clips.es)) assert.ok(readFileSync(join(app, 'speech', f)).length > 500, `${f} has audio`);
      assert.ok(tool(app, '--check').ok);
    });
    test('tool: a second run records nothing', () => assert.match(tool(app).out, /0 recorded .*3 kept/));
    test('tool: a changed line fails the check until it is recorded, and the stale clip goes', () => {
      write({ hello: { ...lines.hello, es: ['Hola, hola.', 'Es {name}.'] } });
      const r = tool(app, '--check');
      assert.ok(!r.ok);
      assert.match(r.out, /Spanish sentence with no recording: Hola, hola\./);
      assert.match(r.out, /a clip of a sentence the app no longer says/);
      assert.match(tool(app).out, /1 recorded .*2 kept, 1 removed/);
      assert.equal(readdirSync(join(app, 'speech/es')).length, 3);
      assert.ok(tool(app, '--check').ok);
    });
    test('tool: another voice makes new file names, so phones fetch the new clips', () => {
      const before = Object.values(manifest().clips.es);
      assert.match(tool(app, '--voice', 'Paulina').out, /3 recorded .*0 kept, 3 removed/);
      for (const f of Object.values(manifest().clips.es)) assert.ok(!before.includes(f));
    });
    test('tool: a file nobody listed fails the check', () => {
      cpSync(join(app, 'speech', Object.values(manifest().clips.es)[0]), join(app, 'speech/es/old.m4a'));
      assert.match(tool(app, '--check').out, /stray file: speech\/es\/old\.m4a/);
    });
    test('tool: a respelling records again only the sentences it changes, and the check wants it', () => {
      assert.match(tool(app).out, /3 recorded .*0 kept, 4 removed/, 'back to the config\'s voice; the stray file goes');
      writeFileSync(join(app, 'speech/config.json'), JSON.stringify({ langs: ['es'], provider: 'say', voices: { es: { respell: { agua: 'awa' } } } }));
      assert.match(tool(app, '--check').out, /Spanish sentence recorded with another voice, delivery or respelling: Es agua\./);
      assert.match(tool(app, '--list').out, /Es agua\. {2}→ said as: Es awa\./);
      assert.match(tool(app).out, /1 recorded .*2 kept, 1 removed/);
      assert.ok(tool(app, '--check').ok);
    });
    test('tool (kit 1.7): --slim drops the encoder\'s padding, new clips have none, and the sound decodes to the same samples', () => {
      const f = join(app, 'speech', Object.values(manifest().clips.es)[0]), after = readFileSync(f);
      const pcm = (b) => { const t = mkdtempSync(join(tmpdir(), 'pcm-')); try { writeFileSync(join(t, 'a.m4a'), b); execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', join(t, 'a.m4a'), join(t, 'a.wav')]); return readFileSync(join(t, 'a.wav')); } finally { rmSync(t, { recursive: true, force: true }); } };
      assert.equal(Tool.slim(after), after, 'nothing left to cut');
      // the same clip with padding again: 100 bytes of `free` before the sound, and the table that points at it moved
      const at = after.indexOf('mdat', 0, 'latin1') - 4, free = Buffer.alloc(100); free.writeUInt32BE(100, 0); free.write('free', 4, 'latin1');
      const padded = Buffer.concat([after.subarray(0, at), free, after.subarray(at)]), st = padded.indexOf('stco', 0, 'latin1');
      for (let i = 0; i < padded.readUInt32BE(st + 8); i++) padded.writeUInt32BE(padded.readUInt32BE(st + 12 + i * 4) + 100, st + 12 + i * 4);
      assert.ok(Tool.slim(padded).equals(after), 'cut back to the same bytes');
      assert.ok(pcm(padded).equals(pcm(after)), 'the same samples');
      writeFileSync(f, padded);
      assert.match(tool(app, '--slim').out, /1 clips slimmed/);
      assert.ok(readFileSync(f).equals(after));
      assert.ok(tool(app, '--check').ok);
      assert.equal(Tool.slim(Buffer.from('not a clip')).toString(), 'not a clip');
    });
    test('tool (kit 1.7): an external language is counted, never recorded, removed or demanded here', () => {
      writeFileSync(join(app, 'speech/config.json'), JSON.stringify({ langs: ['es'], provider: 'say', voices: { es: { respell: { agua: 'awa' } }, ca: { provider: 'external' } } }));
      const m = manifest(), key = Speech.key('Hola.'), file = `ca/${key}-123abc.m4a`, old = `ca/${Speech.key('Adéu.')}-123abc.m4a`;
      const set = (clips) => writeFileSync(join(app, 'speech/manifest.json'), JSON.stringify({ clips: { ...m.clips, ca: clips } }));
      mkdirSync(join(app, 'speech/ca'));
      for (const f of [file, old]) cpSync(join(app, 'speech', Object.values(m.clips.es)[0]), join(app, 'speech', f));
      set({ [key]: file, [Speech.key('Adéu.')]: old });
      assert.ok(tool(app, '--check').ok, 'missing and stale clips are only a warning');
      assert.match(tool(app).out, /0 recorded .*3 kept, 0 removed/);
      assert.deepEqual(manifest().clips.ca, { [key]: file, [Speech.key('Adéu.')]: old }, 'left alone by a run');
      assert.match(tool(app, '--lang', 'ca').out, /recorded by the app's own recorder/);
      set({ [key]: file });
      assert.match(tool(app, '--check').out, /stray file: speech\/ca\//, 'a file nobody lists still fails');
      rmSync(join(app, 'speech', file)); set({ [key]: file });
      assert.match(tool(app, '--check').out, /missing or empty: speech\/ca\//, 'so does a listed clip that is not there');
    });
  } finally { rmSync(app, { recursive: true, force: true }); }
} else console.log('speech: the recording tool is only tested on macOS (it uses `say`)');
test('tool: this app\'s recordings are complete', () => { const r = tool(ROOT, '--check'); assert.ok(r.ok, r.out); });

// ---------- 3. the browser ----------
let chromium;
try { ({ chromium } = await import('playwright-core')); } catch { console.error('playwright-core is missing: run `npm install` first'); process.exit(1); }
const ID = readFileSync(join(ROOT, 'app.js'), 'utf8').match(/const ID = '([^']+)'/)[1];
const lines = JSON.parse(readFileSync(join(ROOT, 'data/lines.json'), 'utf8'));
const POKE = lines.poke.es; // what the mascot says when tapped
const clips = Object.fromEntries(POKE.flatMap(Speech.sentences).map((t) => [Speech.key(t), `es/${Speech.key(t)}-abc123.wav`]));
function wav(seconds = 0.15) { // silent, 8-bit mono
  const n = Math.round(8000 * seconds), b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
}
const server = await serve();
const browser = await chromium.launch({ channel: 'chrome' });
async function page_(ctx, { clipsFail = false } = {}) {
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route('**/speech/manifest.json', (r) => r.fulfill({ json: { clips: { es: clips } } }));
  await page.route('**/speech/es/*', (r) => (clipsFail ? r.abort() : r.fulfill({ body: wav(), contentType: 'audio/wav' })));
  // The phone's voices and what was played, recorded on window.__said and window.__played.
  await page.addInitScript((voices) => {
    window.__said = []; window.__played = [];
    const fake = {
      speaking: false, getVoices: () => voices, cancel() {}, addEventListener() {},
      speak(u) { if (u.text.trim()) window.__said.push({ text: u.text, voice: u.voice && u.voice.name, lang: u.lang, pitch: u.pitch, rate: u.rate }); setTimeout(() => u.onend && u.onend(), 60); },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.pitch = 1; this.volume = 1; }; // the real one refuses a fake voice
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('blob:')) window.__played.push(this.src); return play.call(this); };
  }, IPHONE.map((v) => ({ ...v })));
  await page.goto(server.url);
  await page.locator('#heroMascot').waitFor();
  return page;
}
async function browserTest(name, fn) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'es-ES', hasTouch: true, serviceWorkers: 'block' });
  try { await fn(ctx); passed++; } catch (e) { fail(name, e); }
  await ctx.close();
}
const cached = (page) => page.evaluate(async (id) => (await (await caches.open(`${id}-speech`)).keys()).length, ID);

await browserTest('a recorded line plays its clip, the mascot talks, the clip is cached', async (ctx) => {
  const page = await page_(ctx);
  assert.equal(await page.evaluate((t) => Kit.speech.has(t, 'es'), POKE[0]), true);
  await page.locator('#heroMascot').click();
  await page.waitForFunction(() => window.__played.length >= 1);
  const said = await page.locator('#bubble').textContent();
  assert.ok(POKE.includes(said), 'the bubble shows the line that is spoken');
  await page.waitForFunction(() => !document.body.classList.contains('talking') && !Kit.speech.talking, null, { timeout: 5000 });
  assert.equal(await page.evaluate(() => window.__played.length), Speech.sentences(said).length, 'one clip per sentence, in a row');
  assert.deepEqual(await page.evaluate(() => window.__said), [], 'the phone\'s voice stays quiet');
  const inCache = () => page.evaluate(async (id) => (await (await caches.open(`${id}-speech`)).keys()).length, ID), all = Object.keys(clips).length;
  for (let i = 0; await inCache() !== all; i++) { assert.ok(i < 60, `the rest arrive by themselves: ${await inCache()} of ${all}`); await page.waitForTimeout(100); } // waitForFunction takes a promise for a yes, so it cannot ask the cache
  assert.deepEqual(page.errors, []);
});
await browserTest('a line of recorded sentences plays them in a row; onEnd comes once; one missing sentence and the phone reads it all', async (ctx) => {
  const page = await page_(ctx);
  await page.locator('.brand').click();
  const two = `${Speech.sentences(POKE[0])[0]} ${Speech.sentences(POKE[1])[0]}`; // two recorded sentences, never said together by the app
  const r = await page.evaluate((t) => new Promise((done) => { let ends = 0; Kit.speech.say(t, { lang: 'es', onEnd: () => { ends++; setTimeout(() => done({ ends, played: window.__played.length }), 300); } }).then((how) => { window.__how = how; }); }), two);
  assert.deepEqual(r, { ends: 1, played: 2 });
  assert.equal(await page.evaluate(() => window.__how), 'clip');
  assert.equal(await page.evaluate((t) => Kit.speech.say(`${t} Esto no.`, { lang: 'es' }), POKE[0]), 'device');
  assert.equal(await page.evaluate(() => window.__said.at(-1).text), `${POKE[0]} Esto no.`);
  const cut = await page.evaluate((t) => new Promise((done) => { let a = 0; Kit.speech.say(t, { lang: 'es', onEnd: () => a++ }); setTimeout(() => { Kit.speech.say('Otra.', { lang: 'es' }); setTimeout(() => done(a), 200); }, 30); }), two);
  assert.equal(cut, 1, 'a line cut by the next one still gets its onEnd, once');
  assert.deepEqual(Speech.sentences('¡Hola! Soy Pip.  ¿Qué tal?'), ['¡Hola!', 'Soy Pip.', '¿Qué tal?']);
});
await browserTest('a line with no clip is read by the best phone voice, at a natural pitch', async (ctx) => {
  const page = await page_(ctx);
  await page.locator('.brand').click(); // a tap, so sound may start
  assert.equal(await page.evaluate(() => Kit.speech.say('Esto no está grabado.', { lang: 'es' })), 'device');
  assert.deepEqual(await page.evaluate(() => window.__said), [{ text: 'Esto no está grabado.', voice: 'Mónica', lang: 'es-ES', pitch: 1, rate: 1 }]);
  assert.equal(await page.evaluate((t) => Kit.speech.say(t, { lang: 'ca' }), POKE[0]), 'device', 'a Spanish clip is never played for another language');
  assert.equal(await page.evaluate(() => window.__played.length), 0);
});
await browserTest('a clip that cannot be fetched falls back to the phone; a cached one needs no network', async (ctx) => {
  const offline = await page_(ctx, { clipsFail: true });
  await offline.locator('.brand').click();
  assert.equal(await offline.evaluate((t) => Kit.speech.say(t, { lang: 'es' }), POKE[0]), 'device');
  assert.equal(await cached(offline), 0);
  await offline.close();
  const online = await page_(ctx);
  await online.locator('.brand').click();
  assert.equal(await online.evaluate((t) => Kit.speech.say(t, { lang: 'es' }), POKE[0]), 'clip');
  await online.close();
  const later = await page_(ctx, { clipsFail: true }); // the same phone, no network for clips
  await later.locator('.brand').click();
  assert.equal(await later.evaluate((t) => Kit.speech.say(t, { lang: 'es' }), POKE[0]), 'clip');
});
await browserTest('kit 1.7: a line whose second clip cannot be had is read whole by the phone, never half and half', async (ctx) => {
  const page = await page_(ctx);
  await page.locator('.brand').click();
  const [a, b] = [Speech.sentences(POKE[0])[0], Speech.sentences(POKE[1])[0]];
  await page.route(`**/speech/${clips[Speech.key(b)]}`, (r) => r.abort());
  await page.evaluate(async ([id, f]) => (await caches.open(`${id}-speech`)).delete(new URL(`speech/${f}`, location.href).href), [ID, clips[Speech.key(b)]]);
  assert.equal(await page.evaluate((t) => Kit.speech.say(t, { lang: 'es' }), `${a} ${b}`), 'device');
  assert.deepEqual(await page.evaluate(() => [window.__played.length, window.__said.at(-1).text]), [0, `${a} ${b}`]);
});
await browserTest('kit 1.8: hold (the phone is on its side) quiets a line without ending it, keeps the newest one, and says it afterwards', async (ctx) => {
  const page = await page_(ctx);
  await page.locator('.brand').click();
  const r = await page.evaluate(async () => {
    const S = Kit.speech, ends = [], wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), said = () => window.__said.map((x) => x.text).join(' ');
    await S.say('Uno.', { lang: 'es', onEnd: () => ends.push('uno') });
    S.hold(true);
    await wait(150);
    const quiet = [S.talking, ends.join(), said()];
    S.hold(false);
    await wait(150);
    const again = [ends.join(), said()];
    S.hold(true);
    const how = S.say('Dos.', { lang: 'es', onEnd: () => ends.push('dos') });
    const last = S.say('Tres.', { lang: 'es', onEnd: () => ends.push('tres') });
    await wait(100);
    const held = [ends.join(), said()];
    S.hold(false);
    const answers = [await how, await last];
    await wait(150);
    S.hold(true); S.say('No.', { lang: 'es', onEnd: () => ends.push('no') }); S.stop(); S.hold(false);
    await wait(100);
    return { quiet, again, held, answers, end: [ends.join(), said()] };
  });
  assert.deepEqual(r, { quiet: [false, '', 'Uno.'], again: ['uno', 'Uno. Uno.'], held: ['uno,dos', 'Uno. Uno.'], answers: ['none', 'device'], end: ['uno,dos,tres,no', 'Uno. Uno. Tres.'] });
});
await browserTest('mute silences recordings and the phone alike', async (ctx) => {
  const page = await page_(ctx);
  await page.locator('#muteBtn').click();
  assert.equal(await page.evaluate(() => Sound.muted), true);
  await page.locator('#heroMascot').click();
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => [window.__played.length, window.__said.length]), [0, 0]);
});
await browserTest('the picker lists the voices best first and remembers the choice', async (ctx) => {
  const page = await page_(ctx);
  await page.locator('.brand').click();
  await page.evaluate(() => { const el = Object.assign(document.createElement('div'), { id: 'pick' }); document.body.append(el); Kit.speech.section(el); });
  assert.deepEqual(await page.locator('#pick option').allTextContents().then((o) => o.slice(0, 3).map((s) => s.trim())), ['Automática: Mónica', 'Mónica', 'Paulina (es-MX)']);
  await page.locator('#pick select').selectOption({ label: 'Paulina (es-MX)' });
  assert.equal(await page.evaluate((id) => JSON.parse(localStorage.getItem(`${id}.voice.es`)), ID), 'com.apple.voice.compact.es-MX.Paulina');
  await page.locator('#pick .kit-sp-try').click();
  await page.waitForFunction(() => window.__said.length === 1);
  assert.equal(await page.evaluate(() => window.__said[0].voice), 'Paulina');
  assert.deepEqual(page.errors, []);
});

await browser.close();
await server.close();
console.log(`speech: ${passed} passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
