/* RV Labs kit: languages. ES, CA and EN; the saved choice, else the phone's languages in order, else English.
 *   const L = Kit.i18n({ langs = ['es', 'ca', 'en'], store = Kit.store(), key = 'lang', strings = {} })
 *   L.lang                 the current language
 *   L.t('key', vars)       a string from `strings` (L.T); L.t({ es, ca, en }, vars) reads the object. {x} placeholders.
 *                          Missing in the current language: ES (the source language), then EN, then CA
 *   L.set(lang)            switch, remember (store key `lang`), set <html lang>, tell every onChange listener. L.set(L.lang) applies the current one
 *   L.onChange(fn)         fn(lang) after every set()
 *   L.switcher(el)         the language switch (1.5): the kit builds it inside el, replacing whatever is there. Always CA · ES · EN
 *                          (the app's langs only, whatever order `langs` has), each a button with data-lang, lang, an aria-label with the
 *                          language's own name and aria-pressed (and the class `active`). el gets the class `kit-langs`, role="group" and
 *                          an aria-label in the current language. kit/kit.css draws it; the app only sets the --kit-langs-* tokens (docs/KIT.md).
 *   L.T                    the strings table: Object.assign(L.T, { key: { es, ca, en } })
 *   Kit.i18n.pick(saved, phone, langs)   the pure rule, for tests
 *   Kit.i18n.ORDER, Kit.i18n.NAMES       ['ca', 'es', 'en'] and each language's own name
 * Creating it sets <html lang> and tells the kit the language (Kit.config({ lang })), so the kit's own strings follow the switch.
 * The first open (1.5): the phone's preferred languages are walked in order and the first that is Catalan, Spanish or English (any
 * region: es-MX and es-419 are Spanish) wins; when none is, English. The app's own default never decides it: `fallback`, which did
 * before 1.5, is ignored. app.json `lang` stays the language of <html lang> before the script runs.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const ORDER = ['ca', 'es', 'en'];
  const NAMES = { es: 'Español', ca: 'Català', en: 'English' };

  // The saved choice, else the first of the phone's languages the app has, else English, else the app's first language.
  function pick(saved, phone, langs) {
    if (langs.includes(saved)) return saved;
    for (const p of [].concat(phone || [])) {
      const c = String(p || '').split(/[-_]/)[0].toLowerCase();
      if (ORDER.includes(c) && langs.includes(c)) return c;
    }
    return langs.includes('en') ? 'en' : langs[0];
  }

  // The switch's own label, in the kit's strings (an app may override it with Kit.strings({ langsLabel: … })).
  if (Kit.strings) Kit.strings({ langsLabel: { es: 'Idioma', ca: 'Idioma', en: 'Language' } });
  // Kit.fill from core.js; the same few lines here, so the pure parts also run without it (the tests, in Node).
  const fill = (str, vars) => { if (Kit.fill) return Kit.fill(str, vars); if (vars) for (const [k, v] of Object.entries(vars)) str = str.split(`{${k}}`).join(v); return str; };
  const label = (lang) => (Kit.STR && Kit.STR.langsLabel && (Kit.STR.langsLabel[lang] || Kit.STR.langsLabel.es)) || 'Idioma';

  function i18n({ langs = ['es', 'ca', 'en'], store, key = 'lang', strings = {} } = {}) {
    const s = store || Kit.store();
    const T = strings;
    const phone = typeof navigator !== 'undefined' ? (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]) : [];
    let lang = pick(s.get(key), phone, langs);
    const listeners = [];
    const switches = [];
    const api = {
      langs,
      T,
      get lang() { return lang; },
      fill,
      t(o, vars) {
        const src = typeof o === 'string' ? T[o] : o;
        return fill((src && (src[lang] ?? src.es ?? src.en ?? src.ca)) || (typeof o === 'string' ? o : ''), vars);
      },
      set(next) {
        if (!langs.includes(next)) return;
        lang = next;
        s.set(key, next);
        if (typeof document !== 'undefined') document.documentElement.lang = next;
        switches.forEach(mark);
        listeners.forEach((fn) => fn(next));
      },
      onChange(fn) { listeners.push(fn); },
      switcher(el) {
        if (!el) return;
        el.classList.add('kit-langs');
        el.setAttribute('role', 'group');
        el.innerHTML = ORDER.filter((l) => langs.includes(l))
          .map((l) => `<button type="button" data-lang="${l}" lang="${l}" aria-label="${NAMES[l]}">${l.toUpperCase()}</button>`).join('');
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-lang]');
          if (b && el.contains(b)) api.set(b.dataset.lang);
        });
        switches.push(el);
        mark(el);
        shape(el);
        if (switches.length === 1 && typeof addEventListener === 'function') addEventListener('resize', () => switches.forEach(shape));
      },
    };
    function mark(el) {
      el.setAttribute('aria-label', label(lang));
      el.querySelectorAll('[data-lang]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.lang === lang ? 'true' : 'false');
        b.classList.toggle('active', b.dataset.lang === lang);
      });
    }
    // --kit-langs-gap 0 draws one joined pill, more than 0 separate buttons: kit.css needs to know which (class kit-langs-joined).
    function shape(el) {
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      el.classList.toggle('kit-langs-joined', gap < 0.5);
    }
    if (Kit.config) Kit.config({ lang: () => lang });
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
    return api;
  }
  i18n.pick = pick;
  i18n.ORDER = ORDER;
  i18n.NAMES = NAMES;
  Kit.i18n = i18n;
  if (typeof module === 'object' && module.exports) module.exports = i18n;
})(typeof self !== 'undefined' ? self : this);
