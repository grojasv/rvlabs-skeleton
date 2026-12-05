/* RV Labs Skeleton sounds: the kit's sound identity (kit/sound.js: Pip's jingle and the shared palette in his glassy timbre, from
 * app.json "sound") and the mascot's voice (kit/speech.js: recorded lines, and the phone's voice for the rest). One mute silences
 * both, and the vibration that comes with the sounds. Moments only: the jingle when Pip is tapped and on wins, success and error
 * where they happen; ordinary button taps stay silent.
 * Sound.play('jingle'), Sound.speak(text, lang), Sound.muted, Sound.setMuted(true). */
(function () {
  'use strict';
  const KEY = 'rvlabs-skeleton.mute'; // the app's storage prefix (App.ID), written out: this file loads first
  let muted = false;
  try { muted = localStorage.getItem(KEY) === 'true'; } catch { /* private mode */ }

  // The kit's palette. The kit modules ask for the names apps used before the palette (secrets: tada, chime; backup: oops, pop).
  const Kit = window.Kit;
  Kit?.sound?.start({ muted: () => muted });
  const ALIAS = { tada: 'success', chime: 'notice', oops: 'error' };

  // The voice is the kit's (kit/speech.js): a recorded clip when the line has one, else the phone's best voice.
  const Speech = Kit?.speech;
  const talk = (on) => document.body.classList.toggle('talking', on);
  Speech?.start({ id: KEY.slice(0, -'.mute'.length), onStart: () => talk(true), onEnd: () => talk(false) });
  let pending = 0;
  // A line waits for a sound that is still playing (the jingle), so the voice never talks over it.
  function speak(text, lang) {
    if (muted || !text) return;
    clearTimeout(pending);
    const go = () => Speech?.say(text, { lang }).catch(() => talk(false));
    const wait = Kit?.sound?.left?.() || 0;
    if (wait) pending = setTimeout(go, wait); else go();
  }

  window.Sound = {
    speak,
    get muted() { return muted; },
    setMuted(v) {
      muted = !!v;
      try { localStorage.setItem(KEY, JSON.stringify(muted)); } catch { /* private mode */ }
      if (muted) { clearTimeout(pending); Speech?.stop(); Kit?.sound?.stop(); }
    },
    // → how long the sound lasts, in ms (0 when nothing plays)
    play(name, opts) { try { return Kit?.sound?.play(ALIAS[name] || name, opts) || 0; } catch { return 0; } },
  };
})();
