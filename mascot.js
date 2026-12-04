/* Pip: the RV Labs house mascot, a round lab flask with a face, drawn as inline SVG.
 * Browser: <script src="mascot.js"></script> then Mascot.svg('cheer').
 * Node:    const Mascot = require('./mascot.js')   (scripts/make-icons.mjs, scripts/og.mjs).
 * No external assets and no text. The app animates the parts by class:
 *   .mascot-body (bob), .mascot-eyes (blink), .mascot-pupils (look), .mascot-mouth (talk),
 *   .mascot-bubbles (fizz), .mascot-cork (pop), .mascot-arm (wave), .mascot-spark (twinkle).
 * The global is always `Mascot`, whatever the mascot is called, so the app code never changes with it. */
(function (root) {
  'use strict';

  const NAME = 'Pip';
  const C = {
    ink: '#14124a',
    glass: '#f2fdff',
    glassShade: '#cdeff8',
    liquid: '#54fefe',
    liquidDeep: '#1fc4e4',
    liquidHi: '#c8ffff',
    cork: '#0000a8',
    corkHi: '#4a4af2',
    spark: '#fefe54',
    cheek: '#ff9ec4',
    mouth: '#5a1035',
    tongue: '#ff7aa8',
    white: '#ffffff',
  };
  const POSES = ['idle', 'cheer', 'think', 'oops'];
  const SW = 4; // outline width
  let uid = 0; // clip path ids must be unique when several flasks share a page

  // The flask: a round bulb (centre 100,142, r 60) under a straight neck.
  const BULB = { cx: 100, cy: 142, r: 60 };
  const NECK = { l: 84, r: 116, top: 56 };
  const neckY = BULB.cy - Math.sqrt(BULB.r ** 2 - (BULB.cx - NECK.l) ** 2); // where the neck meets the bulb
  const SHAPE = `M${NECK.l},${NECK.top} L${NECK.l},${neckY.toFixed(1)} A${BULB.r},${BULB.r} 0 1 0 ${NECK.r},${neckY.toFixed(1)} L${NECK.r},${NECK.top} Z`;

  function star(cx, cy, r, cls = 'mascot-spark') {
    const p = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r;
      p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
    }
    return `<polygon class="${cls}" points="${p.join(' ')}" fill="${C.spark}" stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
  }

  // An arm is a curved line from the shoulder that ends in a round mitten.
  function arm(side, d, hand) {
    return `<g class="mascot-arm mascot-arm-${side}">
      <path d="${d}" fill="none" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="${hand[0]}" cy="${hand[1]}" r="8.5" fill="${C.white}" stroke="${C.ink}" stroke-width="3.5"/></g>`;
  }
  function arms(pose) {
    if (pose === 'cheer') return arm('l', 'M44,150 Q26,132 24,104', [24, 102]) + arm('r', 'M156,150 Q174,132 176,104', [176, 102]);
    if (pose === 'think') return arm('l', 'M44,156 Q26,172 36,184', [37, 185]) + arm('r', 'M156,154 Q180,150 168,128', [167, 126]);
    if (pose === 'oops') return arm('l', 'M44,148 Q22,140 18,118', [18, 116]) + arm('r', 'M156,148 Q178,140 182,118', [182, 116]);
    return arm('l', 'M44,156 Q28,170 24,182', [23, 184]) + arm('r', 'M156,156 Q172,170 176,182', [177, 184]);
  }

  function eyes(pose) {
    const shut = pose === 'cheer'; // happy closed eyes: ^ ^
    if (shut) {
      return `<g class="mascot-eyes"><path d="M66,122 Q78,106 90,122 M110,122 Q122,106 134,122" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/></g>`;
    }
    const look = pose === 'think' ? 'translate(3,-4)' : pose === 'oops' ? 'translate(0,1)' : '';
    const brows = pose === 'oops' ? `<path d="M64,98 Q74,92 86,98 M114,98 Q126,92 136,98" fill="none" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>`
      : pose === 'think' ? `<path d="M66,100 L86,98 M114,96 Q126,90 136,98" fill="none" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>` : '';
    return `${brows}<g class="mascot-eyes">
      <ellipse cx="78" cy="118" rx="13" ry="15.5" fill="${C.white}" stroke="${C.ink}" stroke-width="${SW}"/>
      <ellipse cx="122" cy="118" rx="13" ry="15.5" fill="${C.white}" stroke="${C.ink}" stroke-width="${SW}"/>
      <g class="mascot-pupils" transform="${look}">
        <circle cx="80" cy="121" r="7.5" fill="${C.ink}"/><circle cx="124" cy="121" r="7.5" fill="${C.ink}"/>
        <circle cx="83" cy="117" r="2.8" fill="${C.white}"/><circle cx="127" cy="117" r="2.8" fill="${C.white}"/>
      </g></g>`;
  }

  function mouth(pose) {
    if (pose === 'cheer') {
      return `<g class="mascot-mouth"><path d="M84,136 Q100,162 116,136 Z" fill="${C.mouth}" stroke="${C.ink}" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M92,148 Q100,142 108,148 Q100,156 92,148 Z" fill="${C.tongue}"/></g>`;
    }
    if (pose === 'oops') return `<g class="mascot-mouth"><ellipse cx="100" cy="142" rx="6" ry="7" fill="${C.mouth}" stroke="${C.ink}" stroke-width="3.5"/></g>`;
    if (pose === 'think') return `<g class="mascot-mouth"><path d="M90,142 Q98,138 104,142 T114,140" fill="none" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/></g>`;
    return `<g class="mascot-mouth"><path d="M88,136 Q100,152 112,136 Q100,140 88,136 Z" fill="${C.mouth}" stroke="${C.ink}" stroke-width="3.5" stroke-linejoin="round"/></g>`;
  }

  function extras(pose) {
    if (pose === 'cheer') return star(26, 70, 11) + star(176, 64, 9) + star(170, 196, 7);
    if (pose === 'oops') return `<path class="mascot-drop" d="M150,84 Q158,96 154,102 Q148,106 145,99 Q144,93 150,84 Z" fill="${C.liquid}" stroke="${C.ink}" stroke-width="2.5"/>`;
    if (pose === 'think') return `<g class="mascot-dots" fill="${C.ink}"><circle cx="160" cy="70" r="3.5"/><circle cx="170" cy="56" r="5"/><circle cx="184" cy="38" r="7"/></g>`;
    return '';
  }

  // The whole flask. withArms is off for the head (icons, toasts).
  function flask(pose, withArms) {
    const id = `mclip${uid++}`;
    const cheer = pose === 'cheer';
    const level = pose === 'oops' ? 166 : 156; // the liquid's surface
    const cork = cheer ? 'translate(0,-10) rotate(-8 100 40)' : '';
    return `<ellipse class="mascot-shadow" cx="100" cy="212" rx="48" ry="6" fill="${C.ink}" opacity="0.16"/>
    <g class="mascot-body">
      <ellipse cx="80" cy="203" rx="13" ry="7" fill="${C.cork}" stroke="${C.ink}" stroke-width="3.5"/>
      <ellipse cx="120" cy="203" rx="13" ry="7" fill="${C.cork}" stroke="${C.ink}" stroke-width="3.5"/>
      ${withArms ? arms(pose) : ''}
      <clipPath id="${id}"><path d="${SHAPE}"/></clipPath>
      <path d="${SHAPE}" fill="${C.glass}"/>
      <g clip-path="url(#${id})">
        <path d="M30,${level} q14,-7 28,0 t28,0 t28,0 t28,0 t28,0 V214 H30 Z" fill="${C.liquid}"/>
        <path d="M30,${level + 24} q20,-6 40,0 t40,0 t40,0 t40,0 V214 H30 Z" fill="${C.liquidDeep}" opacity="0.55"/>
        <path d="M44,${level + 4} q10,-5 20,0" fill="none" stroke="${C.liquidHi}" stroke-width="4" stroke-linecap="round"/>
        <g class="mascot-bubbles" fill="${C.white}" stroke="${C.ink}" stroke-width="2">
          <circle cx="76" cy="${level + 22}" r="4.5"/><circle cx="118" cy="${level + 30}" r="3.5"/><circle cx="98" cy="${level + 14}" r="2.5"/>
        </g>
        <path d="M150,96 A56,56 0 0 1 154,170" fill="none" stroke="${C.glassShade}" stroke-width="8" stroke-linecap="round"/>
      </g>
      <path d="${SHAPE}" fill="none" stroke="${C.ink}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M60,118 A44,44 0 0 1 74,94" fill="none" stroke="${C.white}" stroke-width="7" stroke-linecap="round"/>
      <path d="M92,62 L92,78" stroke="${C.white}" stroke-width="5" stroke-linecap="round"/>
      <rect x="77" y="50" width="46" height="12" rx="6" fill="${C.glass}" stroke="${C.ink}" stroke-width="${SW}"/>
      <g class="mascot-cork" transform="${cork}">
        <path d="M82,26 L118,26 L114,52 L86,52 Z" fill="${C.cork}" stroke="${C.ink}" stroke-width="${SW}" stroke-linejoin="round"/>
        <path d="M89,31 L87,46" stroke="${C.corkHi}" stroke-width="4" stroke-linecap="round"/>
      </g>
      ${cheer ? `<path class="mascot-puff" d="M84,18 L78,10 M100,14 L100,4 M116,18 L122,10" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>` : ''}
      <ellipse cx="62" cy="140" rx="9" ry="5.5" fill="${C.cheek}" opacity="0.85"/>
      <ellipse cx="138" cy="140" rx="9" ry="5.5" fill="${C.cheek}" opacity="0.85"/>
      ${eyes(pose)}
      ${mouth(pose)}
    </g>
    ${withArms ? extras(pose) : ''}`;
  }

  const check = (pose) => (POSES.includes(pose) ? pose : 'idle');
  const size = (s, ratio) => (s ? ` width="${s}" height="${Math.round(s * ratio)}"` : '');

  const Mascot = {
    NAME,
    POSES,
    COLORS: C,
    /** The whole mascot, 200 × 220. */
    svg(pose = 'idle', opts = {}) {
      pose = check(pose);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220"${size(opts.size, 1.1)} class="mascot-svg pose-${pose}" role="img" aria-label="${NAME}">${flask(pose, true)}</svg>`;
    },
    /** The flask without arms, on a square viewBox (favicon, app icons, toasts). */
    head(pose = 'idle', opts = {}) {
      pose = check(pose);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="3 20 194 194"${size(opts.size, 1)} class="mascot-svg mascot-head pose-${pose}" role="img" aria-label="${NAME}">${flask(pose, false)}</svg>`;
    },
  };

  if (typeof module === 'object' && module.exports) module.exports = Mascot;
  else root.Mascot = Mascot;
})(typeof self !== 'undefined' ? self : this);
