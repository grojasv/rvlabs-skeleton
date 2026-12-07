// The bubble rule (kit 1.5, docs/CONVENTIONS.md § 4): one speech bubble, the kit's (.kit-bubble with data-tail, kit/kit.css). It draws
// the outline, the tail and where the tail sits; the app sets only its look (--kit-bubble-* tokens, --kit-tail-at) and places it.
//   import { bubbleProblems } from '../kit/tools/bubble.mjs'
//   bubbleProblems({ html, js, css }) → ['…', …]   html: the app's own pages, js: its own scripts, css: its own stylesheets (never kit/)
//   bubbleClasses({ html, js }) → the app's own classes that sit on a .kit-bubble (bubble, say…)
// Used by scripts/validate.mjs (every app's npm test, when it adds the two lines) and scripts/audit.mjs (the bubble check).

// A speech bubble's class: bubble, m-bubble, bubble-text, say, speech… but not the decoration that only shares the word.
const BUBBLE = /\.(?:[\w-]*bubble(?:-[\w-]+)?|say|speech(?:-[\w-]+)?)(?![\w-])/;
const NOT_SPEECH = /\.(?:intro-bubble|fx-bubble|bubbles|[\w-]*-bubbles|mascot-bubbles)(?![\w-])/;
// The tail's geometry: what a ::before/::after needs to draw one.
const TAIL = /^(?:content|position|border(?:-[\w-]+)?|transform|rotate|translate|clip-path|width|height|inset|top|right|bottom|left|background(?:-[\w-]+)?|mask(?:-[\w-]+)?)$/;
// What the kit owns on the bubble itself: the app sets these through the tokens.
const OWNED = /^(?:border(?:-(?:width|style|color|top|right|bottom|left|block|inline)(?:-[\w-]+)?)?|border-radius|background(?:-[\w-]+)?|box-shadow|filter|padding(?:-[\w-]+)?|overflow(?:-[xy])?|clip-path|isolation)$/;

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (css) => [...strip(css).matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1].trim().split(',').map((s) => s.trim()).filter(Boolean),
  props: [...m[2].matchAll(/(?:^|;)\s*([-\w]+)\s*:/g)].map((p) => p[1].toLowerCase()).filter((p) => !p.startsWith('--')),
}));
const last = (sel) => sel.split(/\s*[\s>+~]\s*/).pop(); // the compound the rule applies to

// Every class written next to kit-bubble, in markup or in markup the scripts write.
export function bubbleClasses({ html = '', js = '' } = {}) {
  const out = new Set();
  for (const m of `${html}\n${js}`.matchAll(/class(?:Name)?\s*=\s*["'`]([^"'`]*\bkit-bubble\b[^"'`]*)["'`]/g)) {
    for (const c of m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)) if (c && c !== 'kit-bubble' && /^[\w-]+$/.test(c) && c !== 'pop') out.add(c);
  }
  return [...out];
}

export function bubbleProblems({ html = '', js = '', css = '' } = {}) {
  const out = [];
  const own = bubbleClasses({ html, js });
  const onBubble = new RegExp(`\\.(?:kit-bubble${own.length ? `|${own.map((c) => c.replace(/-/g, '\\-')).join('|')}` : ''})(?![\\w-])`);
  const tails = new Set(), restyled = new Set();
  for (const r of rules(css)) {
    for (const sel of r.selectors) {
      const subject = last(sel);
      const pseudo = /::?(?:before|after)\b/.test(subject);
      // 1. A tail of its own: a ::before or ::after with geometry on a speech bubble (or on the kit's).
      if (pseudo && (BUBBLE.test(subject) || onBubble.test(subject)) && !NOT_SPEECH.test(subject)) {
        const props = r.props.filter((p) => TAIL.test(p));
        if (props.length) tails.add(`${sel} { ${props.join(', ')} }`);
      } else if (!pseudo && onBubble.test(subject)) {
        // 2. The kit's bubble reshaped: its outline, fill, corners, shadow, padding or overflow written by hand.
        const props = r.props.filter((p) => OWNED.test(p));
        if (props.length) restyled.add(`${sel} { ${props.join(', ')} }`);
      }
    }
  }
  const list = (s) => `${[...s].slice(0, 3).join('; ')}${s.size > 3 ? '; …' : ''}`;
  if (tails.size) out.push(`the app draws its own bubble tail (${list(tails)}): use <… class="kit-bubble" data-tail="left|right|top|bottom|none"> and --kit-tail-at (docs/KIT.md)`);
  if (restyled.size) out.push(`the app reshapes the kit's bubble (${list(restyled)}): set the --kit-bubble-* tokens instead (edge, edge-width, bg, ink, radius, shadow, pad-y, pad-x, font)`);
  return out;
}
