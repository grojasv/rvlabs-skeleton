/* RV Labs kit: "turn your phone". The apps are upright on phones; whoever turns the phone on its side gets one friendly screen (the
 * mascot, a phone that turns, one short sentence) until it is upright again, and then she is exactly where she was.
 *   <script src="kit/turn.js"></script>      after core.js, on every page. That is all: there is nothing to start (kit 1.8)
 *
 * Played sideways on purpose: the attribute data-sideways on <html>, and the screen never shows while it is there.
 *   a whole app or one page   <html lang="es" data-sideways>
 *   one moment                document.documentElement.toggleAttribute('data-sideways', true)   … and false when it is over
 *
 * While it is up the app rests, as if the phone had been put away:
 *   - document.hidden is true, visibilityState 'hidden', and one visibilitychange fires each way: what already rests on that rests here.
 *   - requestAnimationFrame gives no frames (a hidden page gets none); the ones asked for come when the phone is upright again.
 *   - Kit.speech holds its line and says it again afterwards (its onEnd comes only then); a jingle stops, and Kit.sound stays silent.
 *   - What goes on in a hidden page (a recording, a setTimeout clock) needs the plain signal, on document, fired at the same moments:
 *       document.addEventListener('kit-turn', (e) => { if (e.detail.up) recorder.stop(); })
 *   Kit.turn.up      true while it is up
 *
 * A phone on its side: a screen under 600 px on its short side, a touch screen, a window wider than it is tall, 500 px tall at most,
 * and wider than the phone's short side (an upright phone whose keyboard makes the window short is not). Never a tablet or a computer.
 * The mascot: Mascot.svg('idle') (mascot.js), or Kit.config({ mascot }) (an SVG string, or (pose) => one) for an app that draws its own.
 * With neither, the phone and the sentence fill the screen. It is dressed for today when kit/season.js is on.
 * The look is the app's --bg, --ink and --brand; --kit-turn-bg, --kit-turn-ink and --kit-turn-accent change only this screen.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const doc = root.document, html = doc.documentElement;
  Object.assign((Kit.STR = Kit.STR || {}), {
    turnPhone: { es: '¡Pon el teléfono de pie!', ca: 'Posa el telèfon dret!', en: 'Turn your phone upright!' },
  });

  const side = root.matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
  function turned() {
    const short = Math.min(root.screen.width, root.screen.height); // the same whichever way the phone is held
    return short < 600 && side.matches && html.clientWidth > short && !html.hasAttribute('data-sideways');
  }
  let up = false, el = null, focus = null;

  // ---------- resting: what the app sees is a page that is put away ----------
  const AWAY = { hidden: true, visibilityState: 'hidden' };
  let raf = null, caf = null, asked = new Map(), given = new Map(), lastId = 0;
  function holdFrames() {
    raf = root.requestAnimationFrame;
    root.requestAnimationFrame = (f) => { asked.set(--lastId, f); return lastId; }; // below 0: never one of the browser's own
    if (caf) return;
    caf = root.cancelAnimationFrame;
    root.cancelAnimationFrame = (id) => { asked.delete(id); caf.call(root, id < 0 ? given.get(id) : id); };
  }
  function giveFrames() {
    root.requestAnimationFrame = raf;
    given = new Map([...asked].map(([id, f]) => [id, raf.call(root, f)]));
    asked.clear();
  }
  function tell() {
    const e = new Event('visibilitychange', { bubbles: true });
    e.kitTurn = true; // Kit.update looks for a new version when the app comes back, not when the phone turns
    doc.dispatchEvent(e);
    doc.dispatchEvent(new CustomEvent('kit-turn', { detail: { up } }));
  }

  // ---------- where everything was scrolled to: on its side the page is shorter, and the browser moves it ----------
  const places = new Map();
  function remember(e) {
    if (up || turned()) return;
    const box = e.target === doc ? doc.scrollingElement : e.target;
    if (!places.has(box)) for (const old of places.keys()) if (!old.isConnected) places.delete(old);
    places.set(box, [box.scrollLeft, box.scrollTop]);
  }
  function putBack() {
    for (const [box, [left, top]] of places) if (box.scrollTop !== top || box.scrollLeft !== left) box.scrollTo({ left, top, behavior: 'instant' });
  }

  // ---------- the screen: a modal <dialog>, so it is over every other one and nothing under it can be reached ----------
  const ART = `<svg class="kit-turn-art" viewBox="-100 -84 200 168" aria-hidden="true">
    <rect class="kit-turn-was" x="-60" y="-33" width="120" height="66" rx="14"/>
    <g class="kit-turn-arrows"><path d="M-80 24A82 82 0 0 1-32-72M-54-76-31-73-37-50"/><path d="M80-24A82 82 0 0 1 32 72M54 76 31 73 37 50"/></g>
    <g class="kit-turn-phone"><rect x="-33" y="-60" width="66" height="120" rx="14"/><path d="M-7-49H7M-14-10v3M14-10v3M-14 9Q0 24 14 9"/></g></svg>`;
  function mascot() {
    const m = (Kit.ctx && Kit.ctx.mascot) || (root.Mascot && root.Mascot.svg);
    try { return (typeof m === 'function' ? m('idle') : m) || ''; } catch (e) { return ''; }
  }
  function draw() {
    const me = (el = doc.createElement('dialog')), pic = mascot();
    // The way back: a phone turned to the right has its top on the right, and turns to the left (the drawing is mirrored).
    const angle = root.screen.orientation ? root.screen.orientation.angle : root.orientation;
    me.className = `kit-turn${angle === 270 || angle === -90 ? ' kit-turn-left' : ''}`;
    me.setAttribute('aria-labelledby', 'kitTurnText');
    me.innerHTML = `${pic ? `<div class="kit-turn-mascot" aria-hidden="true">${pic}</div>` : ''}<div class="kit-turn-ask">${ART}<p id="kitTurnText">${Kit.esc(Kit.t('turnPhone'))}</p></div>`;
    me.addEventListener('cancel', (e) => e.preventDefault());
    me.addEventListener('close', () => { if (up && el === me) me.showModal(); }); // the phone's back button closes a dialog all the same
    for (const type of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend', 'keydown']) me.addEventListener(type, (e) => e.stopPropagation()); // a tap here is not a tap on the app
    doc.body.append(me);
    me.showModal();
    const dress = () => { const svg = me.querySelector('.kit-turn-mascot svg'); if (svg && Kit.season) Kit.season.dress(svg); };
    dress();
    if (Kit.app) Kit.app().then(dress); // opened on its side: the costume is known once app.json is here
  }

  function check() {
    if (turned() === up) return;
    up = !up;
    if (up) {
      focus = doc.activeElement;
      for (const k of Object.keys(AWAY)) Object.defineProperty(doc, k, { configurable: true, get: () => AWAY[k] });
      holdFrames();
      if (Kit.speech) Kit.speech.hold(true);
      if (root.speechSynthesis) root.speechSynthesis.cancel(); // an app that speaks without Kit.speech
      if (Kit.sound) Kit.sound.stop();
      tell();
      draw(); // last: over whatever the app opened to say it is paused
    } else {
      for (const k of Object.keys(AWAY)) delete doc[k]; // the browser's own again
      el.close();
      el.remove();
      el = null;
      if (focus && focus.isConnected) focus.focus({ preventScroll: true }); // the dialog gives it back too, but not after the back button closed it
      putBack();
      giveFrames();
      if (Kit.speech) Kit.speech.hold(false);
      tell();
      raf.call(root, putBack); // after what the app drew again for its new size
    }
  }

  function start() {
    root.addEventListener('resize', check);
    if (side.addEventListener) side.addEventListener('change', check);
    new MutationObserver(check).observe(html, { attributes: true, attributeFilter: ['data-sideways'] });
    doc.addEventListener('scroll', remember, { capture: true, passive: true });
    // Put away and taken out again while it is up: no news for the app, which rests already.
    root.addEventListener('visibilitychange', (e) => { if (up && !e.kitTurn) e.stopImmediatePropagation(); }, true);
    check();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true }); else start();

  Kit.turn = { get up() { return up; } };
})(typeof self !== 'undefined' ? self : this);
