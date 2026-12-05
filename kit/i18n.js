/* RV Labs kit: languages. ES, CA and EN; the saved choice, else the phone's language, else the app's default.
 *   const L = Kit.i18n({ langs = ['es', 'ca', 'en'], fallback = langs[0], store = Kit.store(), key = 'lang', strings = {} })
 *   L.lang                 the current language
 *   L.t('key', vars)       a string from `strings` (L.T); L.t({ es, ca, en }, vars) reads the object. {x} placeholders. Missing: the fallback language, then ES
 *   L.set(lang)            switch, remember (store key `lang`), set <html lang>, tell every onChange listener. L.set(L.lang) applies the current one
 *   L.onChange(fn)         fn(lang) after every set()
 *   L.switcher(el)         wires a language switch: buttons with data-lang inside el (made in `langs` order when el is empty);
 *                          the current one gets aria-pressed="true" and the class `active`. A tap calls set().
 *   L.T                    the strings table: Object.assign(L.T, { key: { es, ca, en } })
 *   Kit.i18n.pick(saved, phone, langs, fallback)   the pure rule, for tests
 * Creating it also tells the kit the language (Kit.config({ lang })), so the kit's own strings follow the switch.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});

  // The saved choice, else the phone's language (any of its preferred ones), else the fallback.
  function pick(saved, phone, langs, fallback) {
    if (langs.includes(saved)) return saved;
    for (const p of [].concat(phone || [])) { const c = String(p).slice(0, 2).toLowerCase(); if (langs.includes(c)) return c; }
    return langs.includes(fallback) ? fallback : langs[0];
  }

  function i18n({ langs = ['es', 'ca', 'en'], fallback, store, key = 'lang', strings = {} } = {}) {
    const s = store || Kit.store();
    const T = strings;
    const phone = typeof navigator !== 'undefined' ? (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]) : [];
    const fb = fallback || langs[0];
    let lang = pick(s.get(key), phone, langs, fb);
    const listeners = [];
    const switches = [];
    const api = {
      langs,
      T,
      get lang() { return lang; },
      fill: Kit.fill,
      t(o, vars) {
        const src = typeof o === 'string' ? T[o] : o;
        return Kit.fill((src && (src[lang] ?? src[fb] ?? src.es ?? src.en)) || (typeof o === 'string' ? o : ''), vars);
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
        if (!el.querySelector('[data-lang]')) el.innerHTML = langs.map((l) => `<button type="button" data-lang="${l}">${l.toUpperCase()}</button>`).join('');
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-lang]');
          if (b) api.set(b.dataset.lang);
        });
        switches.push(el);
        mark(el);
      },
    };
    function mark(el) {
      el.querySelectorAll('[data-lang]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.lang === lang ? 'true' : 'false');
        b.classList.toggle('active', b.dataset.lang === lang);
      });
    }
    if (Kit.config) Kit.config({ lang: () => lang });
    return api;
  }
  i18n.pick = pick;
  Kit.i18n = i18n;
  if (typeof module === 'object' && module.exports) module.exports = i18n;
})(typeof self !== 'undefined' ? self : this);
