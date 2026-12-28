/* RV Labs kit: the core. Every other kit file needs it, so it loads first:
 *   <script src="kit/core.js"></script>          (a page in games/quiz/ writes ../../kit/core.js)
 * Plain script, no build, no dependencies. Everything hangs on one global, `Kit`.
 *
 *   Kit.VERSION                  the kit's version (kit/VERSION says the same; kit/tools/check.mjs checks)
 *   Kit.base                     the app's root URL, worked out from this file's own address, so it is right at any folder depth.
 *                                Never throws: '' on about:blank or a data: page
 *   Kit.url(path)                a path of the app's as a full URL from Kit.base (the path itself when there is no base). Never throws
 *   Kit.config({ id, name, version, prefix, lang, say, toast, mascot })   the app's specifics, read by every module as defaults
 *   Kit.ctx                      what Kit.config set (plus app.json once Kit.app() has loaded it)
 *   Kit.app()                    a Promise of the app's app.json (fetched once; {} when it cannot load)
 *   Kit.store(prefix)            localStorage under one prefix: get(k, d), set(k, v), del(k), keys(). JSON values; a legacy raw string reads as itself
 *   Kit.t(key | { es, ca, en }, vars)   the kit's own strings in the app's language, with {x} placeholders
 *   Kit.strings({ key: { es, ca, en } })   override or add kit strings (an app's own wording)
 *   Kit.esc(s), Kit.calm()       HTML escape; true with prefers-reduced-motion
 *   Kit.copy(text)               copies a text → Promise<true when it could>
 *   Kit.toast(text)              the app's toast when it gave one (Kit.config({ toast })), else the kit's own
 *   Kit.sheet.open({ title, body, className, onClose })   a bottom sheet (<dialog>) → { el, body, close }
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Kit.VERSION = '1.9.0';

  // ---------- where the app lives: this file is <base>kit/core.js ----------
  // Never throws: on about:blank or a data: page (an icon script that loads the kit inline) there is no folder to work
  // from, and Kit.base is the page's base when it has one, else '' (Kit.url then gives paths back as they are).
  const me = typeof document !== 'undefined' && document.currentScript;
  Kit.base = (() => {
    const tries = [
      () => me && me.src && new URL('../', me.src).href,
      () => typeof location !== 'undefined' && new URL('./', location.href).href,
      () => typeof document !== 'undefined' && new URL('./', document.baseURI).href,
    ];
    for (const f of tries) { try { const v = f(); if (v) return v; } catch (e) { /* not a folder: try the next */ } }
    return '';
  })();
  // A path of the app's (app.json, data/lines.json) as a full URL. Never throws: with no usable base it returns the path.
  Kit.url = (path) => { try { return new URL(path, Kit.base).href; } catch (e) { return path; } };

  // ---------- the app's specifics ----------
  const ctx = (Kit.ctx = Kit.ctx || {});
  Kit.config = (o) => Object.assign(ctx, o || {});
  const LOCALE = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };
  Kit.locale = (l) => LOCALE[l || Kit.lang()] || 'es-ES';
  // The app's current language: what Kit.config({ lang }) says (a function or a string), else <html lang>.
  Kit.lang = () => {
    const l = typeof ctx.lang === 'function' ? ctx.lang() : ctx.lang;
    return l || (typeof document !== 'undefined' && document.documentElement.lang) || 'es';
  };

  // ---------- app.json, once ----------
  let appJson = null;
  Kit.app = () => {
    if (!appJson) {
      appJson = Promise.resolve()
        .then(() => (typeof fetch === 'function' ? fetch(Kit.url('app.json'), { cache: 'no-cache' }) : { ok: false }))
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))
        .then((j) => {
          for (const k of ['id', 'name', 'prefix']) if (ctx[k] == null && j[k] != null) ctx[k] = j[k];
          if (ctx.prefix == null && j.id) ctx.prefix = j.id;
          ctx.json = j;
          return j;
        });
    }
    return appJson;
  };

  // ---------- storage: every key under one prefix ----------
  Kit.store = (prefix) => {
    const p = prefix || ctx.prefix || ctx.id;
    const full = (k) => `${p}.${k}`;
    return {
      prefix: p,
      key: full,
      get(k, d) {
        let v = null;
        try { v = localStorage.getItem(full(k)); } catch (e) { return d; }
        if (v == null) return d;
        try { return JSON.parse(v); } catch (e) { return v; } // an older app saved a plain string: it reads as itself
      },
      set(k, v) { try { localStorage.setItem(full(k), JSON.stringify(v)); return true; } catch (e) { return false; } },
      del(k) { try { localStorage.removeItem(full(k)); } catch (e) { /* private mode */ } },
      keys() {
        const out = [];
        try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(`${p}.`)) out.push(k.slice(p.length + 1)); } } catch (e) { /* private mode */ }
        return out;
      },
    };
  };

  // ---------- the kit's own strings (ES is the source; CA and EN are translations) ----------
  const STR = (Kit.STR = Kit.STR || {});
  Object.assign(STR, {
    close: { es: 'Cerrar', ca: 'Tanca', en: 'Close' },
    cancel: { es: 'Cancelar', ca: 'Cancel·la', en: 'Cancel' },
  });
  Kit.strings = (o) => {
    for (const [k, v] of Object.entries(o || {})) STR[k] = Object.assign({}, STR[k], v);
    return STR;
  };
  const fill = (s, vars) => { if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v); return s; };
  Kit.fill = fill;
  Kit.t = (o, vars) => {
    const src = typeof o === 'string' ? STR[o] : o;
    const l = Kit.lang();
    return fill((src && (src[l] ?? src.es ?? src.en)) || (typeof o === 'string' ? o : ''), vars);
  };
  Kit.esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  Kit.calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- copy a text ----------
  Kit.copy = async (text) => {
    try { if (root.navigator.clipboard && root.navigator.clipboard.writeText) { await root.navigator.clipboard.writeText(text); return true; } } catch (e) { /* not allowed: the old way */ }
    try {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.append(ta); ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  };

  // ---------- a short message: the app's toast, else a plain one ----------
  let toastTimer = 0;
  Kit.toast = (text, opts) => {
    if (typeof ctx.toast === 'function') return ctx.toast(text, opts);
    let el = document.querySelector('.kit-toast');
    if (!el) { el = Object.assign(document.createElement('div'), { className: 'kit-toast' }); el.setAttribute('role', 'status'); document.body.append(el); }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, (opts && opts.ms) || 3500);
    return el;
  };

  // ---------- a bottom sheet: one <dialog>, any content ----------
  Kit.sheet = {
    open({ title = '', body = '', className = '', onClose } = {}) {
      document.querySelector('dialog.kit-sheet')?.close();
      const el = Object.assign(document.createElement('dialog'), { className: `kit-sheet ${className}`.trim() });
      el.innerHTML = `<div class="kit-sheet-head"><h2>${Kit.esc(title)}</h2>
        <button type="button" class="kit-sheet-x" aria-label="${Kit.esc(Kit.t('close'))}">✕</button></div><div class="kit-sheet-body"></div>`;
      const box = el.querySelector('.kit-sheet-body');
      if (typeof body === 'string') box.innerHTML = body; else if (body) box.append(body);
      const close = () => { if (el.open) el.close(); };
      el.querySelector('.kit-sheet-x').addEventListener('click', close);
      el.addEventListener('click', (e) => { if (e.target === el) close(); }); // a tap on the backdrop
      el.addEventListener('close', () => { el.remove(); onClose?.(); });
      document.body.append(el);
      el.showModal();
      return { el, body: box, close };
    },
  };
})(typeof self !== 'undefined' ? self : this);
