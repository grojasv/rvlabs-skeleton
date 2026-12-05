/* RV Labs kit: the mascot intro. Two halves in one file:
 *
 * 1. The decision, before the first paint. Load this file in <head>, before the stylesheet, as a plain (blocking) script:
 *      <script src="kit/intro.js" data-id="star-cards"></script>
 *    It plays once per app open (sessionStorage '<id>.intro'), on the hub only, never with prefers-reduced-motion (which wins
 *    over ?intro) or with the app's own calm setting, and ?intro in the URL forces it. When it plays, the <html> element gets
 *    the class `kit-intro` and kit/kit.css hides everything but the intro layer (`.kit-intro body > :not(.kit-intro-layer)`),
 *    so the app needs no CSS of its own for that. A safety timer removes the class whatever happens.
 *    Options, as data- attributes on the <script> tag:
 *      data-id        the app id (required): the key is '<id>.intro'
 *      data-class     the class on <html> (default "kit-intro"). Kit 1.0 and 1.1 used "intro"; an app that names another class
 *                     hides the app with its own CSS (`.<class> body > :not(.kit-intro-layer) { visibility: hidden }`)
 *      data-hub       a regular expression the hash must match to count as the hub (default ^(#\/?)?$ : no hash, or #/)
 *      data-calm-key  a localStorage key: when it holds true, the app's own calm setting is on and the intro never plays
 *      data-ms        the safety timer in ms (default 3500)
 *      data-inplace   present: the intro plays inside an element of the page (play({ into })), so the page is never hidden
 *    The session counts as played only when the intro is decided: a first open on a deep link or with reduced motion leaves
 *    the next open on the hub free to play it, and a play() that comes after the safety timer (the intro never showed) unmarks it.
 *
 * 2. Playing it, later (the app's effects file):
 *      Kit.intro.play({ html, ms: 2000, layerClass: 'intro-layer', hubClass: 'hub-in', into, onSkip, onEnd })
 *    Does nothing unless the decision said yes. Builds the layer (aria-hidden, id "intro", classes `kit-intro-layer` and
 *    `layerClass`) with the app's own `html`. A tap anywhere skips it (onSkip, e.g. a sound), and the tap ends there: the click
 *    it makes never reaches the page beneath, however long the finger stays down. It leaves by itself after `ms`, the <html>
 *    class goes, the body gets `hubClass` for 900 ms (the hub rises into place) and the layer is removed, so it can never block a tap.
 *      into     an element or a selector: play inside it (the layer covers only that box: kit-intro-inplace) instead of the
 *               whole screen; the rest of the page shows and works from the start
 *    Kit.intro.on → true while the intro is decided or playing.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const doc = root.document;
  const me = doc && doc.currentScript;
  const opt = (k, d) => (me && me.dataset && me.dataset[k] != null ? me.dataset[k] : d);
  const cls = opt('class', 'kit-intro');
  const inplace = opt('inplace') != null;
  const KEY = `${opt('id')}.intro`;
  let decided = false, played = false;

  // ---------- 1. the decision (runs as soon as this file loads in <head>) ----------
  if (me && opt('id')) {
    (function () {
      const forced = /[?&]intro\b/.test(location.search);
      let seen = true;
      try { seen = !!sessionStorage.getItem(KEY); } catch (e) { /* private mode: no intro */ }
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let ownCalm = false;
      try { const k = opt('calmKey'); ownCalm = !!k && JSON.parse(localStorage.getItem(k) || 'false') === true; } catch (e) { /* no setting */ }
      const hub = new RegExp(opt('hub', '^(#\\/?)?$')).test(location.hash);
      if (calm || ownCalm || !hub || (seen && !forced)) return;
      decided = true;
      try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ }
      doc.documentElement.classList.add(cls);
      if (inplace) doc.documentElement.classList.add('kit-intro-inplace');
      setTimeout(() => doc.documentElement.classList.remove(cls, 'kit-intro-inplace'), +opt('ms', 3500));
    })();
  }

  // A tap that skips the intro ends there: its click must not land on the page that shows up under the finger.
  function swallow(pointerId) {
    const eat = (e) => { e.preventDefault(); e.stopPropagation(); };
    const off = () => { doc.removeEventListener('click', eat, true); doc.removeEventListener('contextmenu', eat, true); };
    const up = (e) => {
      if (pointerId != null && e.pointerId !== pointerId) return;
      doc.removeEventListener('pointerup', up, true); doc.removeEventListener('pointercancel', up, true);
      setTimeout(off, 450); // the click comes right after the finger lifts (a phone may wait a little)
    };
    doc.addEventListener('click', eat, true);
    doc.addEventListener('contextmenu', eat, true);
    doc.addEventListener('pointerup', up, true);
    doc.addEventListener('pointercancel', up, true);
    setTimeout(off, 20000); // never for ever
  }

  // ---------- 2. playing it ----------
  Kit.intro = {
    get on() { return decided && doc.documentElement.classList.contains(cls); },
    play({ html = '', ms = 2000, layerClass = 'intro-layer', hubClass = 'hub-in', into, onSkip, onEnd } = {}) {
      const rootEl = doc.documentElement;
      if (!rootEl.classList.contains(cls)) {
        if (decided && !played) { try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ } } // too late: it never showed
        return null;
      }
      const host = into ? (typeof into === 'string' ? doc.querySelector(into) : into) : null;
      if (into && !host) { // nowhere to play: the page shows, and the next open may try again
        rootEl.classList.remove(cls, 'kit-intro-inplace');
        try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ }
        return null;
      }
      played = true;
      const el = Object.assign(doc.createElement('div'), { id: 'intro', className: `kit-intro-layer ${layerClass || ''}`.trim() });
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = html;
      let placed = null;
      if (host) {
        rootEl.classList.add('kit-intro-inplace'); // the page shows; only the host's box is covered
        el.classList.add('kit-intro-inplace');
        if (getComputedStyle(host).position === 'static') { placed = host.style.position; host.style.position = 'relative'; }
        host.append(el);
      } else doc.body.append(el);
      let gone = false;
      const leave = (fast) => {
        if (gone) return; gone = true;
        el.classList.add(fast ? 'skip' : 'out');
        rootEl.classList.remove(cls, 'kit-intro-inplace');
        if (hubClass && !host) doc.body.classList.add(hubClass);
        setTimeout(() => { el.remove(); if (placed != null) host.style.position = placed; }, fast ? 160 : 360);
        if (hubClass && !host) setTimeout(() => doc.body.classList.remove(hubClass), 900);
        onEnd?.(!!fast);
      };
      el.addEventListener('pointerdown', (e) => { if (gone) return; swallow(e.pointerId); onSkip?.(); leave(true); });
      setTimeout(() => leave(false), ms);
      return { el, leave };
    },
  };
})(typeof self !== 'undefined' ? self : this);
