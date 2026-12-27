/* RV Labs kit: the app's sound identity. Short sounds synthesised with the Web Audio API (no files), one shared palette in the
 * app's own timbre, and the mascot's jingle: a 1 to 2 second motif that is part of the character, like its colours and its voice.
 * Works alone (it needs no other kit file) and with the kit (app.json, the voice).
 *   <script src="kit/sound.js"></script>
 *   Kit.sound.start({ muted, context, destination, volume = 0.6, vibrate = true, overSpeech = false, overlap = 'replace', onPlay,
 *                     jingle, timbre, transpose, transposeJingle })
 *       muted():      the app's mute (the app owns it). Checked on every play: nothing sounds or vibrates while it says true.
 *       context:      an AudioContext of the app's (or a function that returns one), to share it with the app's own sounds or music.
 *                     Default: the kit makes its own on the first tap.
 *       destination:  the AudioNode the kit's output joins (or a function that returns it): the app's effects bus. Default: the speakers.
 *       vibrate:      true: vibrate with the sound (never while muted); false: never; a function: the app's own vibration setting,
 *                     asked on every play, which then vibrates even while the sound is muted (the app asked for it separately).
 *       overSpeech:   false: a sound asked for while Kit.speech says a line is skipped (it never talks over the voice).
 *       overlap:      'replace' (1.3.1): a kit sound asked for while a different kit sound plays takes over, and the older one fades
 *                     out in 60 ms (an error, then a tap on the mascot: the jingle alone). 'mix': both sound at once, as in 1.3.0.
 *       onPlay(name, ms): a sound starts and lasts ms: the moment to duck the app's music.
 *       jingle, timbre, transpose, transposeJingle: override app.json "sound" (below).
 *   Kit.sound.play(name, { overSpeech, vibrate, again, gain, overlap }) → ms, how long it lasts (0 when nothing plays). Returns at
 *       once, never throws. A sound that is still playing is not started again on top of itself unless `again` (it returns the ms it has left).
 *   Kit.sound.lead(name, then, opts)   plays it, then calls then() when it is over (at once when nothing played): a jingle before a line.
 *   Kit.sound.left()                   ms until every kit sound now playing is over (0 when quiet): the voice waits that long.
 *   Kit.sound.vibrate(name | pattern)  only the vibration (navigator.vibrate; a no-op where there is none, like an iPhone)
 *   Kit.sound.stop()                   silence now (a mute switched on mid-sound)
 *   Kit.sound.unlocked                 true once a tap has started the sound
 *   Kit.sound.context, Kit.sound.output   the AudioContext and the kit's GainNode (lower it under the app's music, or the other way round)
 *
 * The palette (NAMES): success, error, win (a bigger fanfare that ends on the jingle), notice, pop, jingle. **Moments only**: the
 * kit never attaches a sound to anything by itself. The app plays the jingle when the mascot is tapped and on wins, success and
 * error where they happen, and leaves ordinary button taps silent.
 * Nothing sounds before the player's first tap (browsers require it, and the kit waits for it), nothing while the app is muted.
 * The iPhone's silent switch silences Web Audio as the browser decides; the kit never works around it.
 *
 * app.json "sound" (optional; kit/tools/app-json.mjs checks it):
 *   "sound": {
 *     "jingle": { "notes": "G4:0.5 C5:0.5 E5:0.5 G5 E5:0.5 C6:2", "tempo": 200, "wave": "triangle" },
 *     "timbre": "glass",               a name from TIMBRES, or { "base": "glass", "wave", "attack", "release", "partials", "filter", "gain" }
 *     "transpose": 0,                  semitones for the shared sounds (success, error, notice, pop and the fanfare that opens win),
 *                                      so they sit in the jingle's key. NOT the jingle: it plays as written, and so does the end of win.
 *     "transposeJingle": false         true (1.3.1): transpose moves the jingle too. Off by default: apps wrote their jingles in their
 *   }                                  own key around that (laboratorio-mellis's is in D, with transpose 2 for the rest).
 *   notes: a string (or a list) of tokens: a note with its octave (C5, F#4, Bb3), a chord (C5+E5+G5), or a rest (r), each with
 *   ":beats" when it is not one beat (":2", ":0.5", ":1/2"). tempo: beats per minute (40 to 400, default 180). wave: sine, triangle,
 *   square or sawtooth (default the timbre's). The whole motif lasts 0.3 to 2.5 seconds.
 *
 * Pure part, for tests and tools (no DOM): Kit.sound.note('A4') → 440, parse(jingle) → { events: [{ at, d, f: [hz] }], length },
 * check(sound) → problems, plan(name, sound) → { events, length }, pattern(name, sound) → a vibration pattern, timbre(t), TIMBRES, NAMES.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const NAMES = ['success', 'error', 'win', 'notice', 'pop', 'jingle'];
  const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

  // ---------- pure: notes and jingles ----------
  const SEMI = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  function note(n) {
    const m = /^([A-Ga-g])(#|b)?(-?\d)$/.exec(String(n || '').trim());
    if (!m) return null;
    const s = SEMI[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
    return +(440 * Math.pow(2, s / 12)).toFixed(3);
  }
  const beatsOf = (b) => {
    if (b == null || b === '') return 1;
    const m = /^(\d+(?:\.\d+)?|\.\d+)(?:\/(\d+(?:\.\d+)?))?$/.exec(String(b).trim());
    if (!m) return NaN;
    return m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1]);
  };
  // { notes, tempo } → { events: [{ at, d, f: [hz…] }], length, problems }. Rests take time and make no event.
  function parse(j) {
    const problems = [];
    j = j || {};
    const tempo = j.tempo == null ? 180 : Number(j.tempo);
    if (!(tempo >= 40 && tempo <= 400)) problems.push(`tempo ${j.tempo}: from 40 to 400 beats per minute`);
    const beat = 60 / (tempo >= 40 && tempo <= 400 ? tempo : 180);
    const tokens = Array.isArray(j.notes) ? j.notes.map(String) : String(j.notes || '').trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) problems.push('no notes');
    const events = [];
    let at = 0;
    for (const tok of tokens) {
      const [what, b] = tok.split(':');
      const beats = beatsOf(b);
      if (!(beats > 0 && beats <= 16)) { problems.push(`${tok}: the beats after ":" must be a number above 0`); continue; }
      const d = beats * beat;
      if (!/^(r|-)$/i.test(what)) {
        const f = what.split('+').map(note);
        if (f.some((x) => x == null)) problems.push(`${tok}: not a note (C5, F#4, Bb3, a chord C5+E5, or r for a rest)`);
        else events.push({ at: +at.toFixed(4), d: +d.toFixed(4), f });
      }
      at += d;
    }
    if (j.wave != null && !WAVES.includes(j.wave)) problems.push(`wave ${j.wave}: one of ${WAVES.join(', ')}`);
    return { events, length: +at.toFixed(4), problems };
  }

  // ---------- pure: timbres ----------
  // wave: the oscillator; partials: [[frequency × , gain ×]] on top of it; attack and release in seconds; filter: a low-pass in Hz.
  const TIMBRES = {
    soft: { wave: 'sine', attack: 0.012, release: 0.25, partials: [[2, 0.12]], gain: 1 },
    glass: { wave: 'sine', attack: 0.004, release: 0.55, partials: [[2, 0.32], [3.01, 0.1]], gain: 0.95 },
    bell: { wave: 'sine', attack: 0.003, release: 0.9, partials: [[2.76, 0.28], [5.4, 0.08]], gain: 0.9 },
    chime: { wave: 'triangle', attack: 0.003, release: 0.7, partials: [[2, 0.4], [4, 0.12]], gain: 0.8 },
    pluck: { wave: 'triangle', attack: 0.002, release: 0.3, partials: [[2, 0.2]], gain: 1 },
    wood: { wave: 'sine', attack: 0.002, release: 0.14, partials: [[3.9, 0.18]], gain: 1.1 },
    chip: { wave: 'square', attack: 0.003, release: 0.08, partials: [], gain: 0.35 },
    brass: { wave: 'sawtooth', attack: 0.035, release: 0.22, partials: [[2, 0.2]], filter: 2400, gain: 0.5 },
    organ: { wave: 'sine', attack: 0.02, release: 0.2, partials: [[2, 0.5], [3, 0.25], [4, 0.12]], gain: 0.7 },
  };
  function timbre(t) {
    if (typeof t === 'string') return TIMBRES[t] ? Object.assign({}, TIMBRES[t]) : null;
    if (t && typeof t === 'object') {
      const base = TIMBRES[t.base || 'soft'];
      if (!base) return null;
      return Object.assign({}, base, t);
    }
    return Object.assign({}, TIMBRES.soft);
  }
  // Problems with an app.json "sound" (empty when it is fine).
  function check(s) {
    if (s == null) return [];
    if (typeof s !== 'object' || Array.isArray(s)) return ['sound must be an object: { jingle, timbre, transpose }'];
    const out = [];
    for (const k of Object.keys(s)) if (!['jingle', 'timbre', 'transpose', 'transposeJingle', 'vibrate', '$comment'].includes(k)) out.push(`sound: unknown field ${k}`);
    if (s.timbre != null) {
      const t = timbre(s.timbre);
      if (!t) out.push(`sound.timbre: ${JSON.stringify(s.timbre)} is not one of ${Object.keys(TIMBRES).join(', ')} (or { base, … })`);
      else if (!WAVES.includes(t.wave)) out.push(`sound.timbre.wave: one of ${WAVES.join(', ')}`);
    }
    if (s.transpose != null && !(Number.isInteger(s.transpose) && Math.abs(s.transpose) <= 12)) out.push('sound.transpose: whole semitones, -12 to 12');
    if (s.vibrate != null && typeof s.vibrate !== 'boolean') out.push('sound.vibrate: true or false');
    if (s.transposeJingle != null && typeof s.transposeJingle !== 'boolean') out.push('sound.transposeJingle: true or false');
    if (s.jingle != null) {
      const p = parse(s.jingle);
      out.push(...p.problems.map((x) => `sound.jingle: ${x}`));
      if (!p.problems.length && (p.length < 0.3 || p.length > 2.5)) out.push(`sound.jingle: lasts ${p.length.toFixed(2)} s; a jingle is 0.3 to 2.5 s (1 to 2 is best)`);
    }
    return out;
  }

  // ---------- pure: what each sound plays ----------
  const DEFAULT_JINGLE = { notes: 'C5:0.5 E5:0.5 G5:0.5 C6:1.5', tempo: 180 };
  const shift = (f, semis) => f * Math.pow(2, (semis || 0) / 12);
  const n = (x) => note(x);
  // name + app.json sound → { events: [{ at, d, f: [hz], f2?, g?, wave?, plain? }], length } (seconds; plain: no timbre, a pure sweep)
  function plan(name, s) {
    s = s || {};
    const tr = s.transpose || 0;
    const evs = (list) => list.map((e) => Object.assign({}, e, { f: e.f.map((x) => shift(x, tr)), f2: e.f2 && shift(e.f2, tr) }));
    // The jingle is played as written: transpose moves the shared sounds only (apps wrote their jingles in their own key around
    // that), unless app.json says "transposeJingle": true (1.3.1), which moves the jingle, and so the end of win, too.
    const jingle = () => {
      const p = parse(s.jingle || DEFAULT_JINGLE), j = p.problems.length ? parse(DEFAULT_JINGLE) : p;
      return s.transposeJingle === true && tr ? Object.assign({}, j, { events: evs(j.events) }) : j;
    };
    let events;
    switch (name) {
      case 'success': events = evs([{ at: 0, d: 0.09, f: [n('G5')] }, { at: 0.09, d: 0.2, f: [n('C6')] }]); break;
      case 'error': events = evs([{ at: 0, d: 0.13, f: [n('E4')], g: 0.8 }, { at: 0.15, d: 0.26, f: [n('C4')], f2: n('B3'), g: 0.8 }]); break;
      case 'notice': events = evs([{ at: 0, d: 0.08, f: [n('E6')], g: 0.55 }, { at: 0.1, d: 0.16, f: [n('B5')], g: 0.55 }]); break;
      case 'pop': events = [{ at: 0, d: 0.07, f: [shift(300, tr)], f2: shift(620, tr), g: 0.7, plain: true }]; break;
      case 'win': {
        const fan = [['C5', 0.09], ['E5', 0.09], ['G5', 0.09], ['C6', 0.09]].map(([x, d], i) => ({ at: i * 0.09, d, f: [n(x)] }));
        fan.push({ at: 0.36, d: 0.34, f: [n('C5'), n('E5'), n('G5'), n('C6')], g: 0.6 });
        const j = jingle(), start = 0.82;
        events = evs(fan).concat(j.events.map((e) => Object.assign({}, e, { at: +(e.at + start).toFixed(4) })));
        break;
      }
      case 'jingle': events = jingle().events; break;
      default: return { events: [], length: 0 };
    }
    const t = timbre(s.timbre) || TIMBRES.soft;
    const length = events.reduce((m, e) => Math.max(m, e.at + e.d + (e.plain ? 0.03 : t.release)), 0);
    return { events, length: +length.toFixed(4) };
  }
  // A short vibration that follows the sound: a pulse per note, capped at two seconds.
  function pattern(name, s) {
    const fixed = { success: [25, 50, 35], error: [70, 60, 70], notice: [20], pop: [12] };
    if (fixed[name]) return fixed[name].slice();
    const ev = plan(name, s).events.filter((e) => !e.plain);
    const out = [];
    let t = 0;
    for (const e of ev) {
      const at = Math.round(e.at * 1000), on = Math.max(12, Math.min(60, Math.round(e.d * 450)));
      if (at < t) continue; // a chord or an overlap: one pulse
      if (out.length) out.push(at - t); // the gap before it
      out.push(on);
      t = at + on;
      if (t > 2000) break;
    }
    return out;
  }

  // ---------- the page ----------
  const o = { volume: 0.6, vibrate: true, overSpeech: false, overlap: 'replace' };
  let cfg = {}, ctx = null, out = null, gestured = false, started = false;
  const until = {}; // name → when it ends (context time), so a sound never starts on top of itself
  const buses = {}; // name → the GainNode its notes play through, so a newer sound can fade it out
  const fn = (x) => (typeof x === 'function' ? x() : x);
  const nav = () => root.navigator || {};
  const muted = () => { try { return !!(o.muted && o.muted()); } catch (e) { return false; } };
  const talking = () => !!(Kit.speech && Kit.speech.talking);
  const sound = () => Object.assign({}, cfg, ['jingle', 'timbre', 'transpose', 'transposeJingle'].reduce((a, k) => (o[k] != null ? Object.assign(a, { [k]: o[k] }) : a), {}));

  function audio() {
    if (ctx) return ctx;
    try {
      ctx = fn(o.context) || null;
      if (!ctx) { const A = root.AudioContext || root.webkitAudioContext; if (!A) return null; ctx = new A(); }
      out = ctx.createGain();
      out.gain.value = o.volume;
      out.connect(fn(o.destination) || ctx.destination);
    } catch (e) { ctx = null; out = null; }
    return ctx;
  }
  // The first tap: browsers let sound start only from a gesture. Touch screens count the lift (pointerup, touchend, click), not the press.
  const EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  function unlock() {
    gestured = true;
    if (muted()) return; // no context until the app allows sound; the next tap tries again
    const c = audio();
    try { if (c && c.state !== 'running' && c.resume) c.resume().catch(() => {}); } catch (e) { /* not allowed yet */ }
    if (c && c.state === 'running') for (const ev of EVENTS) root.removeEventListener(ev, unlock, true);
  }

  // One note: a main oscillator and its partials, an envelope, an optional low-pass.
  function voice(c, e, t, at, g, bus) {
    const s = c.currentTime + 0.02 + at;
    const amp = c.createGain();
    const peak = Math.max(0.0002, 0.16 * (t.gain || 1) * (e.g == null ? 1 : e.g) * g / Math.max(1, e.f.length * 0.75));
    const end = s + e.d + (e.plain ? 0.03 : t.release);
    amp.gain.setValueAtTime(0.0001, s);
    amp.gain.exponentialRampToValueAtTime(peak, s + (e.plain ? 0.008 : t.attack));
    if (!e.plain) amp.gain.setValueAtTime(peak, s + Math.max(t.attack, e.d * 0.6));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    let into = amp;
    if (t.filter && !e.plain) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = t.filter; lp.connect(amp); into = lp; }
    amp.connect(bus || out);
    const parts = e.plain ? [[1, 1]] : [[1, 1]].concat(t.partials || []);
    for (const f of e.f) {
      for (const [mul, pg] of parts) {
        const osc = c.createOscillator();
        osc.type = e.plain ? 'sine' : (mul === 1 ? t.wave : 'sine');
        osc.frequency.setValueAtTime(f * mul, s);
        if (e.f2) osc.frequency.exponentialRampToValueAtTime(e.f2 * mul, s + e.d);
        if (pg === 1) osc.connect(into);
        else { const pgain = c.createGain(); pgain.gain.value = pg; osc.connect(pgain); pgain.connect(into); }
        osc.start(s);
        osc.stop(end + 0.02);
      }
    }
  }

  function vibrate(what, s) {
    try {
      const v = nav().vibrate;
      if (typeof v !== 'function' || !gestured) return false;
      const p = Array.isArray(what) ? what : typeof what === 'number' ? [what] : pattern(what, s || sound());
      return p.length ? !!v.call(nav(), p) : false;
    } catch (e) { return false; }
  }
  // May it vibrate with this sound? true: with the sound only (never while muted); a function: the app's own setting.
  function mayVibrate(opts) {
    const v = opts.vibrate != null ? opts.vibrate : o.vibrate != null ? o.vibrate : cfg.vibrate;
    if (v === false) return false;
    if (typeof v === 'function') { try { return !!v(); } catch (e) { return false; } }
    return !muted();
  }

  function play(name, opts) {
    try {
      opts = opts || {};
      if (!gestured || (Kit.turn && Kit.turn.up)) return 0; // nothing sounds while the phone is on its side (kit/turn.js)
      const s = sound(), vib = mayVibrate(opts);
      if (muted()) { if (vib) vibrate(name, s); return 0; } // muted: only the app's own vibration setting can still say yes
      if (talking() && !(opts.overSpeech != null ? opts.overSpeech : o.overSpeech)) { if (vib) vibrate(name, s); return 0; } // never over the voice
      const c = audio();
      if (!c || !out) { if (vib) vibrate(name, s); return 0; } // no Web Audio: the vibration still marks the moment
      if (c.state !== 'running' && c.resume) c.resume().catch(() => {});
      if (!opts.again && until[name] && until[name] > c.currentTime) return Math.round((until[name] - c.currentTime) * 1000); // still playing: not on top of itself
      const p = plan(name, s);
      if (!p.events.length) return 0;
      const t = timbre(s.timbre) || TIMBRES.soft;
      const g = opts.gain == null ? 1 : Math.max(0, Number(opts.gain) || 0);
      // Two different kit sounds never pile up (1.3.1): by default the newer one takes over and the older fades out in 60 ms
      // (an error, then a tap on the mascot: the jingle, not both at once). overlap: 'mix' (start() or per play) lets them sound together.
      if ((opts.overlap || o.overlap) !== 'mix') {
        for (const k of Object.keys(until)) {
          if (k === name || !(until[k] > c.currentTime)) continue;
          try { const bg = buses[k].gain; bg.cancelScheduledValues(c.currentTime); bg.setValueAtTime(bg.value, c.currentTime); bg.linearRampToValueAtTime(0, c.currentTime + 0.06); } catch (e) { /* already gone */ }
          delete until[k]; delete buses[k];
        }
      }
      const bus = c.createGain();
      bus.connect(out);
      for (const e of p.events) voice(c, e, t, e.at, g, bus);
      until[name] = c.currentTime + 0.02 + p.length;
      buses[name] = bus;
      if (vib) vibrate(name, s);
      const ms = Math.round(p.length * 1000) + 20;
      if (o.onPlay) { try { o.onPlay(name, ms); } catch (e) { /* the app's own error */ } }
      return ms;
    } catch (e) { return 0; }
  }
  // ms until every kit sound now playing is over (0 when quiet): a line can wait for the jingle.
  function left() {
    try {
      if (!ctx) return 0;
      const end = Math.max(0, ...Object.values(until));
      return end > ctx.currentTime ? Math.round((end - ctx.currentTime) * 1000) : 0;
    } catch (e) { return 0; }
  }
  function lead(name, then, opts) {
    const ms = play(name, opts);
    if (typeof then === 'function') { if (ms) setTimeout(then, ms); else then(); }
    return ms;
  }
  function stop() {
    try {
      for (const k of Object.keys(until)) delete until[k];
      for (const k of Object.keys(buses)) delete buses[k];
      if (!ctx || !out) return;
      out.disconnect();
      out = ctx.createGain();
      out.gain.value = o.volume;
      out.connect(fn(o.destination) || ctx.destination);
    } catch (e) { /* nothing to stop */ }
  }

  function start(opts) {
    Object.assign(o, opts || {});
    if (out && opts && opts.volume != null) out.gain.value = o.volume;
    if (started || typeof root.addEventListener !== 'function') return Kit.sound;
    started = true;
    try { if (nav().userActivation && nav().userActivation.hasBeenActive) gestured = true; } catch (e) { /* older browser */ }
    for (const ev of EVENTS) root.addEventListener(ev, unlock, { capture: true, passive: true });
    if (Kit.app) Kit.app().then((j) => { cfg = (j && j.sound && typeof j.sound === 'object') ? j.sound : {}; }).catch(() => {});
    return Kit.sound;
  }

  Kit.sound = {
    start, play, lead, left, vibrate: (w) => (mayVibrate({}) ? vibrate(w) : false), stop,
    get unlocked() { return gestured && !!ctx && ctx.state === 'running'; },
    get context() { return ctx; },
    get output() { return out; },
    note, parse, check, plan, pattern, timbre, TIMBRES, NAMES, WAVES, DEFAULT_JINGLE,
  };
  if (typeof module === 'object' && module.exports) module.exports = Kit.sound;
})(typeof self !== 'undefined' ? self : this);
