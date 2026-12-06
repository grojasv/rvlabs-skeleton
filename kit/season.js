/* RV Labs kit: seasonal costumes. The kit draws a small accessory (no external assets) and puts it inside the mascot's own SVG,
 * in the group the app names, so it moves with every animation of that group.
 *
 *   Kit.season.start({ costume, birthday, seasons, targets, now })
 *       Defaults from app.json: costume, birthday ("MM-DD"), seasons (false turns costumes off; { skip: [...] } leaves some out).
 *       targets: the CSS selector of the mascot SVGs to dress (default costume.targets, else ".mascot svg, .intro-mascot svg").
 *       It dresses every target on the page now and every one the app draws later (a MutationObserver), so an app that
 *       redraws its mascot with innerHTML needs nothing more.
 *   Kit.season.current        today's season name, or null
 *   Kit.season.dress(svgEl)   dress one SVG element by hand (returns true when it put something on)
 *   Kit.season.room(svg)      the room the costume on that mascot needs above its box, as a share of the mascot's height
 *                             (0 when bare). An SVG element or a selector (default: the first target on the page).
 *   Every dressed mascot's holder (the SVG's parent element) gets two CSS variables, kept up to date on a resize:
 *     --kit-hat-room       that share (0.18)            --kit-hat-room-px   the same in pixels at the mascot's current size
 *   so the app can reserve the room where a hat would hide something: .hero .mascot { padding-top: var(--kit-hat-room-px, 0px) }
 *   ?season=<name> in the URL forces one (testing, screenshots); ?season=none forces none.
 *
 * The seasons, by the phone's date (the first that matches wins):
 *   birthday   the app's birthday (app.json "birthday": "MM-DD")      party hat, or a balloon in the hand
 *   newyear    1 January                                              gold party hat, or a balloon
 *   santjordi  23 April (Sant Jordi)                                  a rose (with a senyera ribbon), or a rose in the hand
 *   halloween  24 to 31 October                                       witch hat, or a pumpkin in the hand
 *   christmas  1 December to 6 January                                Santa hat, or a present in the hand
 *   summer     July and August                                        sunglasses on the eyes, or an ice lolly in the hand
 *
 * The costume (app.json "costume"; one object, or a list for an app with several heads, like the twins). Units are the mascot's own
 * SVG units, inside the `into` group's coordinate system (mind a transform on that group):
 *   {
 *     "into": ".mascot-body",                      the group the accessories join (default: the <svg> itself)
 *     "head": { "x": 100, "y": 34, "w": 54, "tilt": 0, "into": ".mascot-cork" },   the top centre of the head, its width, tilt in degrees
 *     "eyes": { "x": 100, "y": 118, "w": 74 },     the middle between the eyes and the width across both (for sunglasses)
 *     "hand": { "x": 177, "y": 184, "w": 44 },     where a held prop goes, and its size
 *     "mode": "on",                                "on": hats on the head | "top": the same, the head anchor sits on top of the mascot's
 *                                                  own hat | "replace": hide the `hide` parts, then the hat goes on | "beside": never touch
 *                                                  the head, hold a prop in the `hand` instead (sunglasses still go on the eyes, if given)
 *     "hide": ".mascot-hat",                       with "replace": the parts of the mascot to hide while the costume is on
 *     "ink": "#14124a", "stroke": 3.5,             the outline colour and width, to match the mascot's own
 *     "poses": { "cheer": { "head": { "y": 24, "tilt": -8 } } },   per pose, anything above (merged over the defaults)
 *     "seasons": { "summer": { "mode": "beside" } },              per season, the same
 *       One pose in one season (1.3.2): "poses": { "cheer": { "seasons": { "christmas": { "head": { … } } } } }, or the same as
 *       "seasons": { "christmas": { "poses": { "cheer": { … } } } }. The order, each over the one before: the costume, the pose,
 *       the season, poses.<pose>.seasons.<season>, seasons.<season>.poses.<pose> (the last wins when both say the same thing).
 *     "room": 0.2,                                 the room above the box, as a share of the mascot's height, instead of measuring it.
 *                                                  A number, or per season: { "christmas": 0.25, "summer": 0 } (a season left out is
 *                                                  measured). In poses and seasons too, so it can differ per pose and per season.
 *     "pose": "pose-(\\w+)",                       how to read the pose from the SVG's class (default pose-<name>)
 *     "targets": ".mascot svg, .intro-mascot svg"
 *   }
 * Pure part, for tests and for kit/tools/costumes.mjs: Kit.season.pick(date, { birthday, skip }), Kit.season.art(season, kind, ink),
 * Kit.season.place(season, costume, pose) → { parts: [{ into, svg }], hide: [selectors], room: number | null }, Kit.season.NAMES.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const NAMES = ['birthday', 'newyear', 'santjordi', 'halloween', 'christmas', 'summer'];

  // ---------- which season, by date ----------
  function pick(date, { birthday, skip = [] } = {}) {
    const m = date.getMonth() + 1, d = date.getDate();
    const md = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const hits = [];
    const bd = typeof birthday === 'string' ? birthday.slice(-5) : null;
    if (bd && bd === md) hits.push('birthday');
    if (m === 1 && d === 1) hits.push('newyear');
    if (m === 4 && d === 23) hits.push('santjordi');
    if (m === 10 && d >= 24) hits.push('halloween');
    if (m === 12 || (m === 1 && d <= 6)) hits.push('christmas');
    if (m === 7 || m === 8) hits.push('summer');
    return hits.find((s) => !skip.includes(s)) || null;
  }

  // ---------- the accessories, drawn on a box 100 units wide ----------
  // Head things sit on (0,0), the top centre of the head, and rise into negative y. Eye things are centred on (0,0).
  // Hand things are held at (0,0) and rise above it. `k` is the outline width in these units.
  const C = {
    red: '#e5383b', redDark: '#b5212e', white: '#ffffff', snow: '#e9eef5', gold: '#ffcf3a', goldDark: '#e0a400', pink: '#ff5d8f',
    blue: '#4cc9f0', mint: '#2ec4b6', purple: '#6a3fa0', purpleDark: '#4b2a78', orange: '#ff8a2a', orangeDark: '#e0661a',
    green: '#3fa34d', greenDark: '#2b7a37', lens: '#1d1b33', frame: '#ff4f79', lolly1: '#ff7aa8', lolly2: '#ffd23f', lolly3: '#7be0c3', stick: '#e8c48a',
  };
  const s = (ink, k) => `stroke="${ink}" stroke-width="${k}" stroke-linejoin="round" stroke-linecap="round"`;
  const ART = {
    santa: (ink, k) => `<path d="M-44,-10 C-40,-50 -12,-84 28,-90 C40,-92 48,-84 42,-74 C30,-58 34,-36 44,-10 Z" fill="${C.red}" ${s(ink, k)}/>
      <path d="M-20,-20 C-14,-46 2,-66 20,-78" fill="none" stroke="${C.redDark}" stroke-width="${k * 1.6}" stroke-linecap="round" opacity="0.45"/>
      <rect x="-53" y="-22" width="106" height="26" rx="13" fill="${C.white}" ${s(ink, k)}/>
      <path d="M-38,-12 h8 M-14,-8 h8 M10,-13 h8 M32,-9 h6" stroke="${C.snow}" stroke-width="${k * 1.4}" stroke-linecap="round"/>
      <circle cx="42" cy="-76" r="12" fill="${C.white}" ${s(ink, k)}/>`,
    party: (ink, k, gold) => {
      const [cone, a, b, top] = gold ? [C.gold, C.lens, C.pink, C.white] : [C.pink, C.gold, C.blue, C.gold];
      return `<g transform="translate(8 0) rotate(10)">
      <path d="M-30,-4 L0,-86 L30,-4 Q0,6 -30,-4 Z" fill="${cone}" ${s(ink, k)}/>
      <circle cx="-11" cy="-20" r="5.5" fill="${a}"/><circle cx="12" cy="-28" r="4.5" fill="${b}"/><circle cx="-3" cy="-48" r="4.5" fill="${a}"/>
      <circle cx="6" cy="-66" r="3.2" fill="${b}"/><circle cx="17" cy="-10" r="3.5" fill="${a}"/>
      <path d="M-30,-4 Q0,6 30,-4" fill="none" stroke="${C.white}" stroke-width="${k * 1.8}" stroke-linecap="round"/>
      <path d="M-30,-4 Q0,6 30,-4" fill="none" ${s(ink, k)}/>
      <path d="M0,-86 l-8,-9 M0,-86 l0,-12 M0,-86 l8,-9 M0,-86 l-11,-2 M0,-86 l11,-2" stroke="${top}" stroke-width="${k * 1.5}" stroke-linecap="round"/>
      <circle cx="0" cy="-87" r="5" fill="${top}" ${s(ink, k * 0.8)}/></g>`;
    },
    witch: (ink, k) => `<ellipse cx="0" cy="-6" rx="60" ry="12" fill="${C.purpleDark}" ${s(ink, k)}/>
      <path d="M-30,-12 C-24,-42 -10,-72 4,-94 C10,-102 28,-98 36,-86 C24,-88 16,-80 14,-70 C18,-48 26,-28 30,-12 Q0,-4 -30,-12 Z" fill="${C.purple}" ${s(ink, k)}/>
      <path d="M-29,-14 Q0,-6 29,-14 L27,-27 Q0,-20 -27,-27 Z" fill="${C.orange}" ${s(ink, k * 0.8)}/>
      <rect x="-7" y="-26" width="14" height="13" rx="2" fill="${C.gold}" ${s(ink, k * 0.7)}/>
      <path d="M-16,-40 l3,-6 3,6 -6,-3 6,0 Z M14,-56 l2,-4 2,4 -4,-2 4,0 Z" fill="${C.gold}"/>`,
    rose: (ink, k) => `<g transform="translate(30 -8) rotate(22) scale(1.4)">
      <path d="M-4,4 C-22,8 -30,-2 -30,-10 C-18,-14 -8,-8 -4,4 Z" fill="${C.green}" ${s(ink, k * 0.8)}/>
      <path d="M4,4 C22,8 30,-2 30,-10 C18,-14 8,-8 4,4 Z" fill="${C.green}" ${s(ink, k * 0.8)}/>
      <path d="M-6,6 l-10,16 6,0 4,-8 4,8 6,0 -10,-16" fill="${C.gold}" ${s(ink, k * 0.6)}/>
      <path d="M-12.5,17 l3,-5 M-9.5,19 l2,-4" stroke="${C.red}" stroke-width="${k * 0.7}"/>
      <path d="M0,4 C-20,4 -22,-18 -14,-28 C-8,-36 8,-36 14,-28 C22,-18 20,4 0,4 Z" fill="${C.red}" ${s(ink, k)}/>
      <path d="M-14,-28 C-6,-22 6,-22 14,-28 M-8,-14 C-2,-22 8,-20 8,-12 C8,-6 -2,-6 -2,-12" fill="none" stroke="${C.redDark}" stroke-width="${k * 0.9}"/></g>`,
    shades: (ink, k) => `<path d="M-48,-8 L-58,-14 M48,-8 L58,-14" ${s(ink, k)}/>
      <path d="M-6,-6 Q0,-12 6,-6" fill="none" stroke="${C.frame}" stroke-width="${k * 1.6}" stroke-linecap="round"/>
      <path d="M-6,-6 Q0,-12 6,-6" fill="none" ${s(ink, k * 0.6)}/>
      <path d="M-50,-14 H-6 V2 Q-6,18 -26,18 Q-48,18 -50,2 Z" fill="${C.lens}" stroke="${C.frame}" stroke-width="${k * 1.6}" stroke-linejoin="round"/>
      <path d="M50,-14 H6 V2 Q6,18 26,18 Q48,18 50,2 Z" fill="${C.lens}" stroke="${C.frame}" stroke-width="${k * 1.6}" stroke-linejoin="round"/>
      <path d="M-50,-14 H-6 V2 Q-6,18 -26,18 Q-48,18 -50,2 Z M50,-14 H6 V2 Q6,18 26,18 Q48,18 50,2 Z" fill="none" ${s(ink, k * 0.6)}/>
      <path d="M-40,-6 L-30,-6 M30,-6 L40,-6" stroke="${C.white}" stroke-width="${k * 1.3}" stroke-linecap="round" opacity="0.7"/>
      <path d="M-42,4 L-36,-4 M18,6 L26,-4" stroke="${C.white}" stroke-width="${k}" stroke-linecap="round" opacity="0.45"/>`,
    gift: (ink, k) => `<rect x="-30" y="-52" width="60" height="50" rx="6" fill="${C.red}" ${s(ink, k)}/>
      <path d="M-6,-52 h12 v50 h-12 Z" fill="${C.gold}" ${s(ink, k * 0.6)}/>
      <path d="M0,-52 C-6,-70 -26,-70 -22,-58 C-20,-52 -8,-52 0,-52 C8,-52 20,-52 22,-58 C26,-70 6,-70 0,-52 Z" fill="${C.gold}" ${s(ink, k)}/>`,
    balloon: (ink, k, gold) => `<path d="M0,0 C8,-14 -8,-30 4,-48" fill="none" stroke="${ink}" stroke-width="${k * 0.7}" stroke-linecap="round"/>
      <path d="M4,-48 l-5,-6 h10 Z" fill="${gold ? C.goldDark : C.redDark}" ${s(ink, k * 0.6)}/>
      <ellipse cx="4" cy="-82" rx="24" ry="30" fill="${gold ? C.gold : C.pink}" ${s(ink, k)}/>
      <path d="M-8,-96 C-10,-88 -10,-80 -6,-74" fill="none" stroke="${C.white}" stroke-width="${k * 1.4}" stroke-linecap="round" opacity="0.7"/>`,
    pumpkin: (ink, k) => `<path d="M2,-54 C2,-62 6,-66 12,-68" fill="none" stroke="${C.greenDark}" stroke-width="${k * 2}" stroke-linecap="round"/>
      <ellipse cx="0" cy="-28" rx="36" ry="28" fill="${C.orange}" ${s(ink, k)}/>
      <path d="M-12,-54 C-22,-40 -22,-14 -12,-2 M12,-54 C22,-40 22,-14 12,-2" fill="none" stroke="${C.orangeDark}" stroke-width="${k}"/>
      <path d="M-18,-34 l7,-8 7,8 Z M4,-34 l7,-8 7,8 Z M-16,-20 Q0,-8 16,-20 l-5,5 -4,-4 -4,4 -4,-4 -4,4 Z" fill="${ink}"/>`,
    lolly: (ink, k) => `<rect x="-5" y="-30" width="10" height="34" rx="5" fill="${C.stick}" ${s(ink, k * 0.8)}/>
      <path d="M-20,-28 V-74 Q-20,-96 0,-96 Q20,-96 20,-74 V-28 Z" fill="${C.lolly3}" ${s(ink, k)}/>
      <path d="M-20,-60 H20 V-74 Q20,-96 0,-96 Q-20,-96 -20,-74 Z" fill="${C.lolly2}"/>
      <path d="M-20,-78 Q-20,-96 0,-96 Q20,-96 20,-78 Z" fill="${C.lolly1}"/>
      <path d="M-20,-28 V-74 Q-20,-96 0,-96 Q20,-96 20,-74 V-28 Z" fill="none" ${s(ink, k)}/>
      <path d="M-11,-84 V-40" stroke="${C.white}" stroke-width="${k * 1.3}" stroke-linecap="round" opacity="0.6"/>`,
    roseStem: (ink, k) => `<path d="M0,6 C-4,-20 4,-44 0,-64" fill="none" stroke="${C.greenDark}" stroke-width="${k * 1.6}" stroke-linecap="round"/>
      <path d="M0,-30 C12,-40 22,-36 26,-30 C16,-24 8,-26 0,-30 Z" fill="${C.green}" ${s(ink, k * 0.8)}/>
      <path d="M-6,-8 h12 v8 h-12 Z" fill="${C.gold}" ${s(ink, k * 0.6)}/><path d="M-3,-8 v8 M2,-8 v8" stroke="${C.red}" stroke-width="${k * 0.7}"/>
      <path d="M0,-56 C-20,-56 -22,-78 -14,-88 C-8,-96 8,-96 14,-88 C22,-78 20,-56 0,-56 Z" fill="${C.red}" ${s(ink, k)}/>
      <path d="M-14,-88 C-6,-82 6,-82 14,-88 M-8,-74 C-2,-82 8,-80 8,-72 C8,-66 -2,-66 -2,-72" fill="none" stroke="${C.redDark}" stroke-width="${k * 0.9}"/>`,
  };
  // What each season wears: on the head, on the eyes, or in the hand.
  const WEAR = {
    christmas: { head: 'santa', hand: 'gift' },
    birthday: { head: 'party', hand: 'balloon' },
    newyear: { head: 'partyGold', hand: 'balloonGold' },
    halloween: { head: 'witch', hand: 'pumpkin' },
    santjordi: { head: 'rose', hand: 'roseStem' },
    summer: { eyes: 'shades', hand: 'lolly' },
  };
  function art(name, ink = '#1f1a2e', k = 4) {
    if (name === 'partyGold') return ART.party(ink, k, true);
    if (name === 'balloonGold') return ART.balloon(ink, k, true);
    return ART[name] ? ART[name](ink, k) : '';
  }

  // ---------- where it goes ----------
  const merge = (a, b) => {
    const out = Object.assign({}, a);
    for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' ? Object.assign({}, out[k], v) : v;
    return out;
  };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  // The room a costume says it needs: a number, or { season: number }. null: measure it.
  const roomOf = (r, season) => (typeof r === 'number' && isFinite(r) ? r : r && typeof r === 'object' && typeof r[season] === 'number' ? r[season] : null);
  function place(season, costume, pose) {
    const parts = [], hide = [];
    let room = null;
    const wear = WEAR[season];
    if (!wear) return { parts, hide, room };
    const at = (o, k) => (o && typeof o === 'object' && o[k] && typeof o[k] === 'object' ? o[k] : null);
    for (const base of [].concat(costume || [])) {
      if (!base) continue;
      // Each layer over the one before (1.3.2 added the last two): the costume, then the pose, then the season, then one pose in
      // one season, written either way (seasons.<season>.poses.<pose> goes last, so it wins over poses.<pose>.seasons.<season>).
      const P = at(base.poses, pose), S = at(base.seasons, season);
      let c = merge(base, P);
      c = merge(c, S);
      c = merge(c, at(at(P, 'seasons'), season));
      c = merge(c, at(at(S, 'poses'), pose));
      if (c.off) continue;
      const r = roomOf(c.room, season);
      if (r != null) room = Math.max(room ?? 0, r);
      const mode = c.mode || 'on', ink = c.ink || '#1f1a2e', stroke = num(c.stroke, 3.5);
      const put = (a, what) => {
        if (!a || !what) return;
        const w = num(a.w, 50), scale = w / 100;
        const g = `<g class="kit-costume kit-costume-${season}" transform="translate(${num(a.x, 0)} ${num(a.y, 0)}) rotate(${num(a.tilt, 0)}) scale(${+scale.toFixed(4)})" aria-hidden="true">${art(what, ink, +(stroke / scale).toFixed(2))}</g>`;
        parts.push({ into: a.into || c.into || null, svg: g });
      };
      const handAnchor = c.hand || (c.head ? { x: num(c.head.x, 0) + num(c.head.w, 50) * 0.8, y: num(c.head.y, 0) + num(c.head.w, 50) * 1.6, w: num(c.head.w, 50) * 0.7, into: c.head.into } : null);
      const eyes = !!(wear.eyes && c.eyes);
      if (eyes) put(c.eyes, wear.eyes); // sunglasses go on the eyes in every mode
      if (mode === 'beside' || !wear.head || !c.head) {
        if (!eyes) put(handAnchor, wear.hand); // a prop in the hand: never touches the head
      } else {
        put(c.head, wear.head);
        if (mode === 'replace' && c.hide) hide.push(c.hide);
      }
    }
    return { parts, hide, room };
  }

  // ---------- the page ----------
  let current = null, cfg = null, observer = null;
  function poseOf(svg, re) {
    const m = String(svg.getAttribute('class') || '').match(new RegExp(re || '(?:^|\\s)pose-([\\w-]+)'));
    return m ? m[1] : 'idle';
  }
  function dress(svg) {
    if (!current || !cfg || !svg || svg.dataset.kitCostume === current) return false;
    const costume = cfg.costume;
    const c0 = [].concat(costume)[0] || {};
    const { parts, hide, room: said } = place(current, costume, poseOf(svg, c0.pose));
    if (!parts.length) return false;
    svg.dataset.kitCostume = current;
    for (const p of parts) {
      const into = (p.into && svg.querySelector(p.into)) || svg;
      into.insertAdjacentHTML('beforeend', p.svg);
    }
    for (const sel of hide) svg.querySelectorAll(sel).forEach((el) => el.setAttribute('visibility', 'hidden'));
    if (said != null) svg.dataset.kitRoom = String(said); else delete svg.dataset.kitRoom;
    reserve(svg);
    return true;
  }

  // ---------- the room a hat needs above the mascot's box ----------
  // Measured on the page: how far the costume rises above the top of the SVG's viewBox, as a share of its height. It follows the
  // transform attributes from the accessory up to the <svg> and ignores CSS animations (a bob, a wiggle), so it is the same every time.
  function measure(svg) {
    const vb = svg.viewBox && svg.viewBox.baseVal;
    if (!vb || !vb.height) { // no viewBox: the box on the screen, as it is now
      const box = svg.getBoundingClientRect();
      if (!box.height) return 0;
      let top = box.top;
      svg.querySelectorAll('.kit-costume').forEach((g) => { const r = g.getBoundingClientRect(); if (r.height) top = Math.min(top, r.top); });
      return Math.max(0, (box.top - top) / box.height);
    }
    let top = vb.y;
    svg.querySelectorAll('.kit-costume').forEach((g) => {
      let b;
      try { b = g.getBBox(); } catch (e) { return; }
      if (!b.width && !b.height) return;
      let m = new DOMMatrix();
      for (let el = g; el && el !== svg; el = el.parentNode) {
        const t = el.transform && el.transform.baseVal && el.transform.baseVal.consolidate();
        if (t) m = DOMMatrix.fromMatrix(t.matrix).multiply(m);
      }
      for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) top = Math.min(top, m.transformPoint(new DOMPoint(x, y)).y);
    });
    return Math.max(0, (vb.y - top) / vb.height);
  }
  function room(target) {
    const svg = typeof target === 'string' || target == null ? document.querySelector(target || (cfg && cfg.targets) || 'svg[data-kit-costume]') : target;
    if (!svg || !svg.dataset || !svg.dataset.kitCostume) return 0;
    if (svg.dataset.kitRoom != null && svg.dataset.kitRoom !== '') return +svg.dataset.kitRoom || 0;
    return +measure(svg).toFixed(3);
  }
  function reserve(svg) {
    const holder = svg.parentElement;
    if (!holder || !holder.style) return;
    const share = room(svg), h = svg.getBoundingClientRect().height;
    holder.style.setProperty('--kit-hat-room', String(share));
    holder.style.setProperty('--kit-hat-room-px', `${Math.round(share * h)}px`);
  }
  const scan = () => { if (current && cfg) document.querySelectorAll(cfg.targets).forEach(dress); };
  const remeasure = () => { if (current && cfg) document.querySelectorAll(cfg.targets).forEach((svg) => { if (svg.dataset.kitCostume) reserve(svg); }); };

  function start(o = {}) {
    return (Kit.app ? Kit.app() : Promise.resolve({})).then((j) => {
      const seasons = o.seasons ?? j.seasons;
      const costume = o.costume || j.costume;
      if (seasons === false || !costume) return null;
      const forced = (location.search.match(/[?&]season=([\w-]+)/) || [])[1];
      const skip = (seasons && seasons.skip) || [];
      current = forced ? (NAMES.includes(forced) ? forced : null) : pick(o.now || new Date(), { birthday: o.birthday || j.birthday, skip });
      const first = [].concat(costume)[0] || {};
      cfg = { costume, targets: o.targets || first.targets || '.mascot svg, .intro-mascot svg' };
      if (!current) return null;
      document.documentElement.dataset.season = current;
      scan();
      if (!observer && typeof MutationObserver === 'function') {
        let queued = false;
        observer = new MutationObserver(() => { if (!queued) { queued = true; Promise.resolve().then(() => { queued = false; scan(); }); } });
        observer.observe(document.body, { childList: true, subtree: true });
        let frame = 0;
        addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(remeasure); });
        // Fonts and the first layout can change the mascot's size after it was dressed.
        if (document.readyState !== 'complete') addEventListener('load', remeasure, { once: true });
      }
      return current;
    });
  }

  Kit.season = { start, dress, room, pick, art, place, NAMES, WEAR, get current() { return current; } };
  if (typeof module === 'object' && module.exports) module.exports = Kit.season;
})(typeof self !== 'undefined' ? self : this);
