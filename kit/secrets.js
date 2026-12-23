/* RV Labs kit: secrets. Small surprises that never get in the way.
 *   Kit.secrets.start({ mascot, taps = 5, within = 2000, moves, line, say, party = true, trigger, art, isBusy, sound, onSecret, onParty })
 *     mascot    CSS selector of the mascot the player taps (default '#heroMascot, [data-kit-mascot]')
 *     taps      quick taps that make the secret: `taps` taps, each within `within` ms of the first. The app's own reaction
 *               to a tap (speaking, wiggling) still happens on every tap: the kit only listens, it never stops a click.
 *               It listens in the capture phase, so a tap counts even when the app redraws the mascot in its own click handler.
 *     moves     the silly moves the kit picks from: ['spin', 'jump', 'confetti'] (any subset), or a function(el) of the app's
 *     line      () => the secret line. Default: pool "secret" of data/lines.json (in the current language), else the kit's own
 *     say       (text) => show and speak it. Default: Kit.ctx.say, else Kit.toast
 *     party     the mascots rain down after the Konami code (↑ ↑ ↓ ↓ ← → ← → B A) on a keyboard, or a long press (0.7 s) on
 *               `trigger` (default '.kit-ver-name': the version in the kit's footer) on a phone. false turns it off.
 *     art       () => an SVG string (or several, an array) of what rains. Default: the mascot's SVG on the page
 *     isBusy    () => true while the app is in the middle of something: no secret, no party then.
 *               Default: Kit.update.isBusy (kit/update.js), else never busy
 *     sound     (name) => void, played with 'tada' (secret) and 'chime' (party). Default: window.Sound.play when there is one
 *   Kit.secrets.party()    the party, by code (also from the console)
 *   Kit.secrets.react(el)  the secret reaction on one element, by code
 * With prefers-reduced-motion nothing moves: the secret line is said and the mascot glows; the party is a still row of mascots
 * for a few seconds. Nothing here takes taps (pointer-events: none) and everything is removed when it is over.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    party: { es: '¡Fiesta!', ca: 'Festa!', en: 'Party!' },
  });
  // The kit's own secret lines (spoken: short, no digits or symbols). An app's data/lines.json pool "secret" wins.
  const LINES = [
    { es: '¡Me has encontrado el botón secreto!', ca: 'Has trobat el meu botó secret!', en: 'You found my secret button!' },
    { es: '¡Cosquillas no, que me da la risa!', ca: 'Pessigolles no, que em fa riure!', en: 'No tickling, it makes me laugh!' },
    { es: 'Shhh, esto queda entre tú y yo.', ca: 'Xit, això queda entre tu i jo.', en: 'Shhh, this stays between you and me.' },
  ];
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let o = null, started = false, partying = false, pool = null, lastLine = -1;

  const busy = () => !!(o && (o.isBusy ? o.isBusy() : Kit.update ? Kit.update.isBusy() : false));
  const sound = (n) => { try { (o && o.sound ? o.sound : (x) => root.Sound?.play?.(x))(n); } catch (e) { /* sound is optional */ } };
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  function loadPool() {
    if (!pool) {
      pool = fetch(Kit.url('data/lines.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
        .then((j) => (j && j.secret) || null);
    }
    return pool;
  }
  async function secretLine() {
    if (o.line) return o.line();
    const p = await loadPool();
    const lang = Kit.lang();
    const list = p ? (p[lang] || p.es || []) : LINES.map((l) => Kit.t(l));
    if (!list.length) return '';
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastLine) i = (i + 1) % list.length;
    lastLine = i;
    return list[i];
  }

  function confetti(el) {
    const box = el.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height * 0.4;
    const colors = ['#ff5d8f', '#ffd23f', '#4cc9f0', '#2ec4b6', '#9b5de5'];
    for (let i = 0; i < 18; i++) {
      const d = Object.assign(document.createElement('i'), { className: 'kit-confetti' });
      d.style.left = `${x}px`; d.style.top = `${y}px`; d.style.background = colors[i % colors.length];
      document.body.append(d);
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3, r = 70 + Math.random() * 60;
      const anim = d.animate([
        { transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * r + 40).toFixed(0)}px)) rotate(${Math.round(Math.random() * 540)}deg)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.4,1)' });
      anim.onfinish = () => d.remove();
    }
  }

  async function react(el) {
    if (!el) return;
    o = o || {};
    if (Kit.calm()) {
      // The glow goes on top of the mascot's own filter (a halo, say), which would otherwise win over the kit's class.
      const own = el.classList.contains('kit-glow') ? null : getComputedStyle(el).filter;
      if (own && own !== 'none') el.style.setProperty('--kit-glow-base', own);
      el.classList.add('kit-glow');
      setTimeout(() => { el.classList.remove('kit-glow'); el.style.removeProperty('--kit-glow-base'); }, 1600);
    }
    else if (typeof o.moves === 'function') o.moves(el);
    else {
      const moves = o.moves || ['spin', 'jump', 'confetti'];
      const m = moves[Math.floor(Math.random() * moves.length)];
      if (m === 'confetti') { confetti(el); restart(el, 'kit-jump'); } else restart(el, `kit-${m}`);
    }
    sound('tada');
    const text = await secretLine();
    if (text) (o.say || Kit.ctx.say || Kit.toast)(text);
    o.onSecret?.(el);
  }
  const clear = (e) => { if (e.animationName === 'kit-spin' || e.animationName === 'kit-jump') e.target.classList.remove(e.animationName); };

  // What rains: the mascot's own SVG, as images (no shared ids, no page styles, nothing to tap).
  function artUrls() {
    let list = o.art ? [].concat(o.art()) : [];
    if (!list.length) {
      const svg = document.querySelector(`${o.mascot} svg`) || document.querySelector('.mascot svg, [data-host] svg');
      if (svg) list = [svg.outerHTML];
    }
    return list.filter(Boolean).map((s) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(/xmlns=/.test(s) ? s : s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}`);
  }
  function party() {
    o = o || {};
    if (partying || busy()) return false;
    const urls = artUrls();
    if (!urls.length) return false;
    partying = true;
    sound('chime');
    const layer = Object.assign(document.createElement('div'), { className: 'kit-party' });
    layer.setAttribute('aria-hidden', 'true');
    if (Kit.calm()) {
      layer.classList.add('kit-party-calm');
      layer.innerHTML = `<div class="kit-party-row">${Array.from({ length: 5 }, (_, i) => `<img src="${urls[i % urls.length]}" alt="">`).join('')}</div><p>${Kit.esc(Kit.t('party'))}</p>`;
      document.body.append(layer);
      setTimeout(() => { layer.remove(); partying = false; }, 3000);
    } else {
      for (let i = 0; i < 26; i++) {
        const img = Object.assign(document.createElement('img'), { src: urls[i % urls.length], alt: '' });
        img.style.left = `${(Math.random() * 92).toFixed(1)}vw`;
        img.style.setProperty('--kit-spin', `${Math.round((Math.random() - 0.5) * 720)}deg`);
        img.style.animationDuration = `${(2.2 + Math.random() * 2.2).toFixed(2)}s`;
        img.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
        img.addEventListener('animationend', () => img.remove());
        layer.append(img);
      }
      document.body.append(layer);
      setTimeout(() => { layer.remove(); partying = false; }, 6500);
    }
    o.onParty?.();
    return true;
  }

  function start(opts = {}) {
    o = Object.assign({ mascot: '#heroMascot, [data-kit-mascot]', taps: 5, within: 2000, party: true, trigger: '.kit-ver-name' }, opts);
    if (started) return;
    started = true;
    // Quick taps on the mascot. Only listens: the app's own reaction to each tap goes on as before.
    // It listens in the capture phase and reads the tap's path, so a tap still counts when the app redraws the mascot
    // inside its own click handler (the tapped node is gone from the page by the time a bubbling listener would look).
    let times = [];
    const hit = (e) => {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      for (const n of path.length ? path : [e.target]) if (n && n.nodeType === 1 && n.matches && n.matches(o.mascot)) return n;
      return (e.target && e.target.closest && e.target.closest(o.mascot)) || null;
    };
    document.addEventListener('click', (e) => {
      const el = hit(e);
      if (!el) return;
      const now = Date.now();
      times = times.filter((x) => now - x < o.within);
      times.push(now);
      if (times.length < o.taps) return;
      times = [];
      // After the app's own handlers: if they drew a new mascot, the reaction goes on the new one.
      setTimeout(() => { if (!busy()) react(el.isConnected ? el : document.querySelector(o.mascot) || el); }, 0);
    }, true);
    document.addEventListener('animationend', clear);
    if (o.party === false) return;
    // The Konami code on a keyboard.
    let k = 0;
    document.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]'))) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      k = key === KONAMI[k] ? k + 1 : key === KONAMI[0] ? 1 : 0;
      if (k === KONAMI.length) { k = 0; party(); }
    });
    // A long press on the version, for phones.
    let timer = 0, x0 = 0, y0 = 0;
    const stop = () => clearTimeout(timer);
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest && e.target.closest(o.trigger);
      if (!el) return;
      x0 = e.clientX; y0 = e.clientY;
      stop();
      timer = setTimeout(party, 700);
    });
    document.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 12) stop(); });
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
    document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest(o.trigger)) e.preventDefault(); });
  }

  Kit.secrets = { start, party, react, KONAMI, LINES };
})(typeof self !== 'undefined' ? self : this);
