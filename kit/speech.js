/* RV Labs kit: the app's voice. A recorded clip when the line has one, else the best voice the phone has.
 * Works alone (it needs no other kit file) and with the kit (language, strings and the More sheet come from it).
 *   <script src="kit/speech.js"></script>
 *   Kit.speech.start({ id, prefix = id, dir = 'speech/', rate = 1, pitch = 1, volume = 1, recorded = true, preload = true, more = true, onStart, onEnd })
 *       id: the app's id, names the clip cache `<id>-speech`. prefix: the storage prefix, for the chosen voice (`<prefix>.voice.es`).
 *       onStart(), onEnd(): the voice begins and stops (the mascot moves its mouth). rate, pitch: for the phone's voice only.
 *   Kit.speech.say(text, { lang, rate, pitch, device, onEnd })   stops what was being said and says this. A Promise, once it starts, of
 *       how: 'clip' (recordings), 'device' (the phone's voice) or 'none'. device: true skips the recordings. onEnd(): this line is over
 *       (ended, failed or cut by another line), called once. The app checks its own mute first.
 *   Kit.speech.stop()                    silence, now
 *   Kit.speech.hold(on)                  kit/turn.js, while the phone is on its side: true makes the line quiet without ending it (no onEnd)
 *       and keeps the newest one asked for meanwhile; false says it, from its start
 *   Kit.speech.has(text, lang)           true when every sentence of the line has a recording (false until the manifest has loaded)
 *   Kit.speech.preload(lang)             downloads the language's clips for offline use → how many it fetched. start() does it by itself
 *   Kit.speech.voices(lang)              the phone's voices for a language, best first
 *   Kit.speech.voice(lang)               the one in use: the player's choice when it still exists, else the best
 *   Kit.speech.choose(lang, voiceURI)    remember a choice ('' goes back to automatic)
 *   Kit.speech.section(el)               draws the voice picker into an element (start() adds it to the More sheet when there is one)
 *   Kit.speech.talking                   true while something is being said
 *
 * Recordings (made by kit/tools/speech.mjs, see docs/SPEECH.md): speech/manifest.json is { clips: { <lang>: { <key>: '<lang>/<key>-<tag>.mp3' } } }.
 * Clips are per sentence, keyed by a hash of its exact text, so the app calls say(text) and never names a file. A line whose
 * sentences all have clips plays them in a row (a score: 'Juegos tres dos. Quince cero.'); any other line is read by the phone.
 * File names never change meaning (the tag is the recording voice), so clips are kept across releases in their own cache.
 * A clip plays through one <audio> element, as a blob: it works offline, it ignores the iPhone's silent switch like the phone's voice
 * does, and one silent play on the first tap lets later lines start by themselves (a timer, a score).
 *
 * Pure part, for tests and for the recording tool (no DOM):
 *   Kit.speech.norm(text)                the text as it is keyed: NFC, single spaces, trimmed
 *   Kit.speech.sentences(text)           the sentences a line is said in, each keyed on its own
 *   Kit.speech.key(text)                 11 characters, the same in the browser and in Node
 *   Kit.speech.score(voice, lang)        a number, higher is better; null when the voice cannot read the language
 *   Kit.speech.rank(voices, lang)        the voices that can, best first
 * The ranking: the exact locale (es-ES) over another region (es-MX); premium, natural and enhanced voices over compact ones;
 * Apple's robotic Eloquence voices (Eddy, Flo, Grandma…) and the novelty ones last, since they sort first by name and a
 * "first voice that matches" picks them. With no Catalan voice, a Spanish one reads Catalan.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const LOCALE = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };
  Object.assign((Kit.STR = Kit.STR || {}), {
    spVoice: { es: 'Voz', ca: 'Veu', en: 'Voice' },
    spHint: { es: 'Las frases grabadas suenan siempre igual. El resto las lee la voz de tu teléfono: elige la que más te guste.', ca: 'Les frases gravades sonen sempre igual. La resta les llegeix la veu del teu telèfon: tria la que més t’agradi.', en: 'Recorded lines always sound the same. Your phone’s voice reads the rest: pick the one you like best.' },
    spAuto: { es: 'Automática: {name}', ca: 'Automàtica: {name}', en: 'Automatic: {name}' },
    spTry: { es: 'Probar', ca: 'Prova', en: 'Try it' },
    spSample: { es: 'Hola, así sueno yo.', ca: 'Hola, així sono jo.', en: 'Hello, this is how I sound.' },
    spNone: { es: 'Este teléfono no tiene voces para este idioma.', ca: 'Aquest telèfon no té veus per a aquest idioma.', en: 'This phone has no voices for this language.' },
  });

  // ---------- pure: the key of a text ----------
  const norm = (s) => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
  // The sentences of a line, each with its own punctuation: '¡Hola! Soy Pip.' → ['¡Hola!', 'Soy Pip.']. A piece with no letter is dropped.
  const sentences = (text) => (norm(text).match(/[^.!?…]+[.!?…]*/g) || []).map((x) => x.trim()).filter((x) => /[\p{L}\d]/u.test(x));
  // cyrb53: 53 bits from two 32-bit multiplicative hashes. Synchronous and identical everywhere, which SubtleCrypto is not.
  function key(text) {
    const s = norm(text);
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
  }

  // ---------- pure: which of the phone's voices is best ----------
  const ROBOT = ['eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley']; // Apple's Eloquence voices
  const NOVELTY = ['albert', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'jester', 'organ', 'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox', 'junior', 'ralph', 'fred', 'kathy'];
  const KNOWN = { // voices known to sound right, a small push among equals
    es: ['mónica', 'monica', 'marisol', 'jorge', 'elvira', 'álvaro', 'alvaro', 'helena', 'laura', 'pablo'],
    ca: ['montse', 'jordi', 'joana', 'enric', 'herena'],
    en: ['daniel', 'kate', 'serena', 'oliver', 'arthur', 'martha', 'sonia', 'ryan', 'libby', 'hazel', 'george', 'susan'],
  };
  function score(v, lang) {
    const code = String((v && v.lang) || '').replace('_', '-').toLowerCase();
    const want = (LOCALE[lang] || lang || '').toLowerCase();
    let s;
    if (code === want) s = 1000;
    else if (code.slice(0, 2) === lang) s = 800;
    else if (lang === 'ca' && code.slice(0, 2) === 'es') s = code === 'es-es' ? 300 : 200; // no Catalan voice: Spanish reads it
    else return null;
    const id = `${v.voiceURI || ''} ${v.name || ''}`.toLowerCase();
    const words = new Set(id.split(/[^\p{L}\d]+/u));
    const any = (list) => list.some((w) => words.has(w));
    if (id.includes('premium')) s += 90;
    else if (id.includes('natural') || id.includes('neural')) s += 80;
    else if (id.includes('enhanced')) s += 70;
    else if (id.includes('siri')) s += 60;
    else if (id.includes('google')) s += 40;
    if (id.includes('eloquence') || any(ROBOT)) s -= 400; // below a good voice from another region
    if (any(NOVELTY) || id.includes('bad news') || id.includes('good news')) s -= 500;
    if (any(KNOWN[lang] || [])) s += 20;
    if (v.localService) s += 10; // it also speaks offline
    if (v.default) s += 5;
    return s;
  }
  function rank(voices, lang) {
    return Array.from(voices || [])
      .map((v, i) => ({ v, i, s: score(v, lang) }))
      .filter((x) => x.s != null)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.v);
  }

  // ---------- the app's specifics ----------
  const o = { dir: 'speech/', rate: 1, pitch: 1, volume: 1, recorded: true, preload: true, more: true };
  const doc = typeof document !== 'undefined' ? document : null;
  const me = doc && doc.currentScript;
  const selfBase = (() => { try { return me && me.src ? new URL('../', me.src).href : ''; } catch (e) { return ''; } })();
  const base = () => Kit.base || selfBase || (root.location && root.location.href) || '';
  const lang = () => (Kit.lang ? Kit.lang() : (doc && doc.documentElement.lang) || 'es');
  const appId = () => o.id || (Kit.ctx && Kit.ctx.id) || 'app';
  const prefix = () => o.prefix || (Kit.ctx && Kit.ctx.prefix) || appId();
  const fill = (s, vars) => { if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v); return s; };
  const t = (k, vars) => (Kit.t ? Kit.t(k, vars) : fill((Kit.STR[k] && (Kit.STR[k][lang()] || Kit.STR[k].es)) || k, vars));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const saved = (l) => { try { return JSON.parse(root.localStorage.getItem(`${prefix()}.voice.${l}`)) || ''; } catch (e) { return ''; } };

  // ---------- the phone's voices ----------
  const synth = () => root.speechSynthesis || null;
  const all = () => { try { return (synth() && synth().getVoices()) || []; } catch (e) { return []; } };
  const voices = (l) => rank(all(), l || lang());
  function voice(l) {
    const list = voices(l), uri = saved(l || lang());
    return (uri && list.find((v) => v.voiceURI === uri)) || list[0] || null;
  }
  function choose(l, uri) {
    try {
      if (uri) root.localStorage.setItem(`${prefix()}.voice.${l}`, JSON.stringify(uri));
      else root.localStorage.removeItem(`${prefix()}.voice.${l}`);
    } catch (e) { /* private mode: the choice lasts until the page closes */ }
  }

  // ---------- the recordings ----------
  const TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' };
  let manifest = null, manifestP = null, cacheP = null;
  const urls = new Map(); // clip file → blob URL, for this page's life
  const href = (file) => { try { return new URL(o.dir + file, base()).href; } catch (e) { return o.dir + file; } }; // never throws (about:blank, data:)
  function load() {
    if (!manifestP) {
      manifestP = (typeof root.fetch === 'function' ? root.fetch(href('manifest.json'), { cache: 'no-cache' }) : Promise.reject(new Error('no fetch')))
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((m) => (manifest = m && m.clips ? m : { clips: {} }));
    }
    return manifestP;
  }
  const fileOf = (text, l) => (manifest && manifest.clips[l] && manifest.clips[l][key(text)]) || null;
  const has = (text, l) => { const p = sentences(text); return !!p.length && p.every((x) => fileOf(x, l || lang())); };
  const cache = () => cacheP || (cacheP = root.caches ? root.caches.open(`${appId()}-speech`).catch(() => null) : Promise.resolve(null));
  // The clip from its cache, else from the network (and into the cache). Throws when it cannot be had.
  async function fetchClip(file) {
    const c = await cache(), u = href(file);
    let res = c && (await c.match(u));
    if (!res) {
      res = await root.fetch(u);
      if (!res.ok) throw new Error(`${file}: ${res.status}`);
      if (c) await c.put(u, res.clone()).catch(() => {});
    }
    return res;
  }
  async function clip(file) {
    if (!urls.has(file)) {
      const buf = await (await fetchClip(file)).arrayBuffer();
      urls.set(file, URL.createObjectURL(new Blob([buf], { type: TYPES[file.split('.').pop()] || 'audio/mpeg' })));
    }
    return urls.get(file);
  }
  // Every clip of a language into the cache, four at a time; clips no manifest names any more are dropped.
  async function preload(l) {
    const m = await load();
    const list = Object.values(m.clips[l || lang()] || {});
    if (!Object.keys(m.clips).length) return 0; // an app with no recordings never makes the cache
    const c = await cache();
    if (!c) return 0;
    const wanted = new Set(Object.values(m.clips).flatMap((x) => Object.values(x)).map(href));
    for (const req of await c.keys()) if (!wanted.has(req.url)) c.delete(req);
    if (root.navigator && root.navigator.connection && root.navigator.connection.saveData) return 0;
    let next = 0, fetched = 0, failed = false;
    async function worker() {
      while (next < list.length && !failed) {
        const file = list[next++];
        try { if (!(await c.match(href(file)))) { await fetchClip(file); fetched++; } } catch (e) { failed = true; } // offline: try again next time
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    return fetched;
  }

  // ---------- saying it ----------
  let audio = null, turn = 0, talking = false, endTimer = 0, unlocked = false, lastUtterance = null;
  function silence() { // a short silent WAV, to unlock the <audio> element on the first tap
    const n = 400, b = new Uint8Array(44 + n).fill(128, 44), dv = new DataView(b.buffer);
    const str = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); str(36, 'data'); dv.setUint32(40, n, true);
    return `data:audio/wav;base64,${btoa(String.fromCharCode.apply(null, b))}`;
  }
  let SILENCE = '';
  const player = () => audio || (audio = new root.Audio());
  let cur = null; // the line being said: { id, text, opts, onEnd }; go: the answer to a say() that waits for hold(false)
  let held = false;
  function begin() { if (!talking) { talking = true; if (o.onStart) o.onStart(); } }
  // The line `id` is over (it ended, failed or was cut): tell the app once, and the caller's onEnd once.
  function finish(id) {
    if (!cur || cur.id !== id) return;
    const { onEnd: cb, go } = cur;
    cur = null;
    clearTimeout(endTimer);
    if (talking) { talking = false; if (o.onEnd) o.onEnd(); }
    if (go) go('none');
    if (cb) try { cb(); } catch (e) { /* the app's own error */ }
  }
  function halt() {
    clearTimeout(endTimer);
    try { if (audio) { audio.onended = audio.onerror = null; audio.pause(); } } catch (e) { /* nothing was playing */ }
    try { if (synth()) synth().cancel(); } catch (e) { /* no speech */ }
    if (cur) finish(cur.id);
  }
  // The first tap: browsers only let sound start from a gesture, so one silent play makes the later ones allowed.
  function unlock() {
    if (unlocked || !doc) return;
    unlocked = true;
    try {
      const a = player();
      SILENCE = SILENCE || silence();
      a.src = SILENCE;
      const p = a.play();
      if (p) p.catch(() => {});
    } catch (e) { /* no audio */ }
    try {
      const s = synth();
      if (s && !s.speaking && typeof root.SpeechSynthesisUtterance === 'function') { const u = new root.SpeechSynthesisUtterance(' '); u.volume = 0; s.speak(u); }
    } catch (e) { /* no speech */ }
  }
  // One clip; then() runs when it has played to the end. Rejects when it cannot start.
  function playClip(url, id, then) {
    const a = player();
    a.onended = () => { if (id === turn) then(); };
    a.onerror = () => finish(id);
    a.src = url;
    a.volume = o.volume;
    begin();
    return Promise.resolve(a.play()).catch((e) => { a.onended = a.onerror = null; throw e; });
  }
  function device(text, l, opts, id, localOnly) {
    const s = synth();
    if (!s || typeof root.SpeechSynthesisUtterance !== 'function') { finish(id); return false; }
    try {
      const u = new root.SpeechSynthesisUtterance(text);
      const v = localOnly ? voices(l).find((x) => x.localService) : voice(l);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = LOCALE[l] || 'es-ES';
      u.rate = opts.rate || o.rate; u.pitch = opts.pitch || o.pitch; u.volume = o.volume;
      u.onend = () => finish(id);
      u.onerror = (e) => {
        const cut = e && (e.error === 'interrupted' || e.error === 'canceled');
        if (!cut && !localOnly && id === turn && v && !v.localService) device(text, l, opts, id, true); // a network voice with no network
        else finish(id);
      };
      lastUtterance = u; // Chrome drops the events of an utterance nothing holds on to
      begin();
      clearTimeout(endTimer);
      endTimer = setTimeout(() => finish(id), 1500 + text.length * 90); // onend is unreliable on some phones
      s.speak(u);
      return true;
    } catch (e) { finish(id); return false; }
  }
  // A line is said sentence by sentence: when every sentence has a clip, and every clip is here, the clips play one after another;
  // otherwise the phone reads the whole line, so one line never mixes two voices.
  async function say(text, opts) {
    opts = opts || {};
    text = norm(text);
    halt();
    const id = ++turn;
    cur = { id, text, opts, onEnd: opts.onEnd };
    if (!text) { finish(id); return 'none'; }
    if (held) return new Promise((go) => { cur.go = go; });
    const l = opts.lang || lang();
    if (o.recorded && !opts.device) {
      if (!manifest) await Promise.race([load(), new Promise((r) => setTimeout(r, 500))]); // never hold a line for a slow network
      if (id !== turn) return 'none';
      const parts = sentences(text), files = parts.map((p) => fileOf(p, l));
      if (parts.length && files.every(Boolean)) {
        try {
          const ready = await Promise.all(files.map(clip)); // all of them first: a line never starts recorded and ends with the phone
          if (id !== turn) return 'none';
          const from = (i) => playClip(ready[i], id, () => (ready[i + 1] ? from(i + 1).catch(() => finish(id)) : finish(id)));
          await from(0);
          return id === turn ? 'clip' : 'none';
        } catch (e) { if (id !== turn) return 'none'; } // offline and not cached, or not allowed to play: the phone reads it
      }
    }
    return device(text, l, opts, id) ? 'device' : 'none';
  }
  function stop() { turn++; halt(); }
  function hold(on) {
    if (held === !!on) return;
    held = !!on;
    const line = cur;
    cur = null; // so nothing below counts as its end
    if (!held) { if (line) say(line.text, line.opts).then(line.go); return; }
    stop();
    if (talking) { talking = false; if (o.onEnd) o.onEnd(); } // the mascot closes its mouth
    if (line) cur = Object.assign(line, { id: turn });
  }

  // ---------- the picker ----------
  function section(el) {
    const l = lang(), list = voices(l);
    if (!list.length) {
      el.innerHTML = `<p class="kit-sp-hint">${esc(t('spNone'))}</p>`;
      const s = synth();
      if (s && s.addEventListener) s.addEventListener('voiceschanged', () => { if (el.isConnected) section(el); }, { once: true }); // they arrive late in Chrome
      return el;
    }
    const mine = saved(l), label = (v) => `${v.name}${String(v.lang).replace('_', '-').toLowerCase() === LOCALE[l].toLowerCase() ? '' : ` (${v.lang})`}`;
    el.innerHTML = `<p class="kit-sp-hint">${esc(t('spHint'))}</p>
      <div class="kit-row"><select class="kit-sp-pick" aria-label="${esc(t('spVoice'))}">
        <option value="">${esc(t('spAuto', { name: list[0].name }))}</option>
        ${list.map((v) => `<option value="${esc(v.voiceURI)}"${v.voiceURI === mine ? ' selected' : ''}>${esc(label(v))}</option>`).join('')}
      </select>
      <button type="button" class="btn small kit-btn kit-sp-try">🔈 ${esc(t('spTry'))}</button></div>`;
    el.querySelector('.kit-sp-pick').addEventListener('change', (e) => choose(l, e.target.value));
    el.querySelector('.kit-sp-try').addEventListener('click', () => say(t('spSample'), { lang: l, device: true }));
    return el;
  }

  let started = false;
  function start(opts) {
    Object.assign(o, opts || {});
    if (started || !doc) return Kit.speech;
    started = true;
    for (const ev of ['pointerdown', 'keydown']) doc.addEventListener(ev, unlock, { capture: true, once: true, passive: true });
    all(); // asks the browser for its voices, so they are there by the first line
    load().then(() => { if (o.preload) setTimeout(() => preload().catch(() => {}), 2500); });
    if (o.more && Kit.more) Kit.more.add({ id: 'speech', order: 20, title: 'spVoice', render: (box) => section(box) });
    return Kit.speech;
  }

  Kit.speech = {
    start, say, stop, hold, has, preload, voices, voice, choose, section, load,
    get talking() { return talking; },
    norm, sentences, key, score, rank, LOCALE,
  };
  if (typeof module === 'object' && module.exports) module.exports = Kit.speech;
})(typeof self !== 'undefined' ? self : this);
