/* RV Labs Skeleton sounds: soft synthesised effects (Web Audio, no files) and the mascot's voice (kit/speech.js:
 * recorded lines, and the phone's voice for the rest). One mute silences both. The AudioContext is created on the first tap, as browsers require.
 * Sound.play('pop'), Sound.speak(text, lang), Sound.muted, Sound.setMuted(true). */
(function () {
  'use strict';
  const KEY = 'rvlabs-skeleton.mute'; // the app's storage prefix (App.ID), written out: this file loads first
  let muted = false;
  try { muted = localStorage.getItem(KEY) === 'true'; } catch { /* private mode */ }
  let ctx = null, master = null;

  function ac() {
    if (muted) return null;
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
      master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // One soft note: f → f2 over d seconds, starting t seconds from now.
  function tone({ f = 440, f2, type = 'sine', t = 0, d = 0.15, g = 0.12 }) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), a = c.createGain(), s = c.currentTime + t;
    o.type = type;
    o.frequency.setValueAtTime(f, s);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + d);
    a.gain.setValueAtTime(0.0001, s);
    a.gain.exponentialRampToValueAtTime(g, s + 0.015);
    a.gain.exponentialRampToValueAtTime(0.0001, s + d);
    o.connect(a); a.connect(master);
    o.start(s); o.stop(s + d + 0.03);
  }
  const bells = (notes, gap, d = 0.5, g = 0.09) => notes.forEach((f, i) => {
    tone({ f, t: i * gap, d, g });
    tone({ f: f * 2, t: i * gap, d: d * 0.6, g: g * 0.3 });
  });

  const Sfx = {
    tap() { tone({ f: 520, f2: 640, d: 0.06, g: 0.05 }); },
    pop() { tone({ f: 260, f2: 520, d: 0.08, g: 0.08 }); },
    blip() { tone({ f: 700, f2: 900, d: 0.07, g: 0.06, type: 'triangle' }); },
    fizz() { for (let i = 0; i < 6; i++) tone({ f: 900 + i * 140, f2: 1500 + i * 120, t: i * 0.07, d: 0.06, g: 0.035 }); },
    chime() { bells([783.99, 987.77, 1174.66, 1567.98], 0.13, 0.8, 0.09); },
    tada() { bells([523.25, 659.25, 783.99, 1046.5], 0.09, 0.6, 0.1); },
    oops() { tone({ f: 330, f2: 220, d: 0.18, g: 0.07, type: 'triangle' }); },
  };

  // The voice is the kit's (kit/speech.js): a recorded clip when the line has one, else the phone's best voice.
  const Speech = window.Kit?.speech;
  const talk = (on) => document.body.classList.toggle('talking', on);
  Speech?.start({ id: KEY.slice(0, -'.mute'.length), onStart: () => talk(true), onEnd: () => talk(false) });
  function speak(text, lang) {
    if (muted || !text) return;
    Speech?.say(text, { lang }).catch(() => talk(false));
  }

  window.Sound = {
    speak,
    get muted() { return muted; },
    setMuted(v) {
      muted = !!v;
      try { localStorage.setItem(KEY, JSON.stringify(muted)); } catch { /* private mode */ }
      if (muted) Speech?.stop();
    },
    play(name) { try { Sfx[name]?.(); } catch { /* sound is optional */ } },
  };
})();
