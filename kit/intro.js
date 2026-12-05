/* RV Labs kit: the mascot intro. Two halves in one file:
 *
 * 1. The decision, before the first paint. Load this file in <head>, before the stylesheet, as a plain (blocking) script:
 *      <script src="kit/intro.js" data-id="star-cards"></script>
 *    It plays once per app open (sessionStorage '<id>.intro'), on the hub only, never with prefers-reduced-motion (which wins
 *    over ?intro) or with the app's own calm setting, and ?intro in the URL forces it. When it plays, the <html> element gets
 *    the class `intro` and the app's CSS hides everything but the intro layer (`.intro body > :not(.intro-layer) { visibility: hidden }`).
 *    A safety timer removes the class whatever happens. Options, as data- attributes on the <script> tag:
 *      data-id        the app id (required): the key is '<id>.intro'
 *      data-class     the class on <html> (default "intro")
 *      data-hub       a regular expression the hash must match to count as the hub (default ^(#\/?)?$ : no hash, or #/)
 *      data-calm-key  a localStorage key: when it holds true, the app's own calm setting is on and the intro never plays
 *      data-ms        the safety timer in ms (default 3500)
 *
 * 2. Playing it, later (the app's effects file):
 *      Kit.intro.play({ html, ms: 2000, layerClass: 'intro-layer', hubClass: 'hub-in', onSkip, onEnd })
 *    Does nothing unless the decision said yes. Builds the layer (aria-hidden, id "intro") with the app's own `html`,
 *    a tap anywhere skips it (onSkip, e.g. a sound), it leaves by itself after `ms`, the <html> class goes, the body gets
 *    `hubClass` for 900 ms (the hub rises into place) and the layer is removed, so it can never block a tap.
 *    Kit.intro.on → true while the intro is decided or playing.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const doc = root.document;
  const me = doc && doc.currentScript;
  const opt = (k, d) => (me && me.dataset && me.dataset[k] != null ? me.dataset[k] : d);
  const cls = opt('class', 'intro');
  let decided = false;

  // ---------- 1. the decision (runs as soon as this file loads in <head>) ----------
  if (me && opt('id')) {
    (function () {
      const KEY = `${opt('id')}.intro`;
      const forced = /[?&]intro\b/.test(location.search);
      let seen = true;
      try { seen = !!sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, '1'); } catch (e) { /* private mode: no intro */ }
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let ownCalm = false;
      try { const k = opt('calmKey'); ownCalm = !!k && JSON.parse(localStorage.getItem(k) || 'false') === true; } catch (e) { /* no setting */ }
      const hub = new RegExp(opt('hub', '^(#\\/?)?$')).test(location.hash);
      if (calm || ownCalm || !hub || (seen && !forced)) return;
      decided = true;
      doc.documentElement.classList.add(cls);
      setTimeout(() => doc.documentElement.classList.remove(cls), +opt('ms', 3500));
    })();
  }

  // ---------- 2. playing it ----------
  Kit.intro = {
    get on() { return decided && doc.documentElement.classList.contains(cls); },
    play({ html = '', ms = 2000, layerClass = 'intro-layer', hubClass = 'hub-in', onSkip, onEnd } = {}) {
      const rootEl = doc.documentElement;
      if (!rootEl.classList.contains(cls)) return null;
      const el = Object.assign(doc.createElement('div'), { id: 'intro', className: layerClass });
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = html;
      doc.body.append(el);
      let gone = false;
      const leave = (fast) => {
        if (gone) return; gone = true;
        el.classList.add(fast ? 'skip' : 'out');
        rootEl.classList.remove(cls);
        if (hubClass) doc.body.classList.add(hubClass);
        setTimeout(() => el.remove(), fast ? 160 : 360);
        if (hubClass) setTimeout(() => doc.body.classList.remove(hubClass), 900);
        onEnd?.(!!fast);
      };
      el.addEventListener('pointerdown', () => { onSkip?.(); leave(true); });
      setTimeout(() => leave(false), ms);
      return { el, leave };
    },
  };
})(typeof self !== 'undefined' ? self : this);
