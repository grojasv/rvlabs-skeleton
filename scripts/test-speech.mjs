// Tests for the voice (kit/speech.js and kit/tools/speech.mjs): node scripts/test-speech.mjs
// 1. The pure rules in Node: the key of a text, and which of a phone's voices is picked.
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
  await page.waitForFunction(async ([id, n]) => (await (await caches.open(`${id}-speech`)).keys()).length === n, [ID, Object.keys(clips).length], { timeout: 6000 }); // the rest arrive by themselves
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
