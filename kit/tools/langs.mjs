// The language rule (kit 1.5, docs/CONVENTIONS.md § 4): the kit builds the language switch (L.switcher: CA · ES · EN, its size and
// tap areas, kit/kit.css), the app sets only its look (--kit-langs-* tokens), and the first open follows the phone, never the app.
//   import { langProblems } from '../kit/tools/langs.mjs'
//   langProblems({ html, js, css }) → ['…', …]   html: the app's own pages, js: its own scripts, css: its own stylesheets (never kit/)
//   switchProblems({ html, js, css }), detectProblems({ js })   the two halves (the audit reports them apart)
// Used by scripts/validate.mjs (every app's npm test) and scripts/audit.mjs (the lang-switch and lang-detect checks).

// On the group itself the app may place it (margin, order, flex, align-self…), but its shape and look go through the tokens.
const GROUP_SHAPE = /^(?:display|overflow(?:-[xy])?|gap|column-gap|row-gap|padding(?:-[\w-]+)?|border(?:-[\w-]+)?|background(?:-[\w-]+)?|box-shadow|(?:min-|max-)?(?:width|height)|(?:inline|block)-size|grid-[\w-]+|flex-direction|flex-wrap)$/;
const GROUP = /(?:\.langs|\.lang-switch|\.kit-langs)(?![\w-])/;
const BUTTON = /\[data-lang\b|(?:\.langs|\.lang-switch|\.kit-langs)(?![\w-])[^,]*?(?:\s|>)\s*(?:button|\*|\[|\.|:)/;

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (css) => [...strip(css).matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1].trim().split(',').map((s) => s.trim()).filter(Boolean),
  props: [...m[2].matchAll(/(?:^|;)\s*([-\w]+)\s*:/g)].map((p) => p[1].toLowerCase()).filter((p) => !p.startsWith('--')),
}));

export function switchProblems({ html = '', js = '', css = '' } = {}) {
  const out = [];
  // 1. Buttons of its own: data-lang in the app's markup or in markup its scripts write.
  const own = (html.match(/<[^>]*\sdata-lang\s*=/g) || []).length + (js.match(/<[a-z][^<>]*\sdata-lang\s*=|dataset\.lang\s*=(?!=)|setAttribute\(\s*['"]data-lang['"]/gi) || []).length;
  if (own) out.push(`the app writes its own language buttons (${own}× data-lang): leave an empty container and call L.switcher(el), the kit builds them`);
  // 2. Styles of its own: anything on the buttons (size, padding, tap areas, colours), or the group's shape.
  const bad = new Set();
  for (const r of rules(css)) {
    for (const sel of r.selectors) {
      const isButton = BUTTON.test(sel);
      const isGroup = !isButton && GROUP.test(sel) && new RegExp(`${GROUP.source}(?:\\[[^\\]]*\\]|:[\\w-]+(?:\\([^)]*\\))?)*$`).test(sel);
      // The buttons (and their ::after tap areas): custom properties only. The group: placed by the app, shaped by the tokens.
      const props = isButton ? r.props : isGroup ? r.props.filter((p) => GROUP_SHAPE.test(p)) : [];
      if (props.length) bad.add(`${sel} { ${props.join(', ')} }`);
    }
  }
  if (bad.size) out.push(`the app styles the language switch itself (${[...bad].slice(0, 3).join('; ')}${bad.size > 3 ? '; …' : ''}): set only the --kit-langs-* tokens (docs/KIT.md, i18n.js)`);
  return out;
}

// 3. The first open: the phone decides, the app's own default never does.
export function detectProblems({ js = '' } = {}) {
  return /Kit\s*\??\.\s*i18n\(\s*\{[^}]*\bfallback\s*:/.test(js) ? ['Kit.i18n({ fallback }): the first open follows the phone, else English (kit 1.5); remove fallback'] : [];
}

export const langProblems = (o = {}) => [...switchProblems(o), ...detectProblems(o)];
