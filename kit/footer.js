/* RV Labs kit: the footer, and the small "More" sheet behind it.
 *   const F = Kit.footer.mount(el, { name, version, news, install = true, more = true, before = '', installClass, links, versionOnly, lang = true })
 *       name, version   'Star Cards', '1.2.0' (default: Kit.ctx.name, Kit.ctx.version)
 *       news            a Kit.news controller (the link opens N.sheet()) or { href: '#/news', unseen: () => bool, open: fn }
 *       install         the install button with its help (Kit.install, needs kit/install.js); false to leave it out
 *       more            a "More" button that opens Kit.more (backup and whatever else registered there); false to leave it out
 *       before          HTML above it all (a disclaimer, say), or a function that returns it (called on every draw)
 *       links           extra links on the line, before RV Labs: [{ label | key, href | onClick }]. label: text or { es, ca, en };
 *                       key: a kit string (Kit.strings). href: an <a class="kit-link">; onClick alone: a <button class="kit-link">
 *       versionOnly     true: `before` and the version, nothing else (a game page inside a hub, say)
 *       lang            it redraws by itself when the language changes (<html lang>, which Kit.i18n sets); false turns that off
 *   F.render()          draw it again (when the news were seen, or anything else `before` shows changed)
 *   F.stop()            stop watching the language
 * It draws, in this order: `before`, the install button and its help, then one quiet line:
 *   <p class="ver kit-ver"><span class="kit-ver-name">Name v1.2.0</span> · <a>What's new •</a> · <button>More</button> · links · <a class="lab">RV Labs</a></p>
 * The version is plain text (no link), so a long press on it can start the party (kit/secrets.js).
 *
 *   Kit.more.add({ id, order, title, render(box, sheet) })   a section in the More sheet (kit/backup.js adds "Your data")
 *   Kit.more.open()                                          opens the sheet with every section
 * Strings: news, more.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    news: { es: 'Novedades', ca: 'Novetats', en: 'What’s new' },
    more: { es: 'Más', ca: 'Més', en: 'More' },
  });
  const esc = (s) => Kit.esc(s);

  // ---------- the More sheet: sections registered by the modules and the app ----------
  const sections = [];
  Kit.more = {
    add(sec) {
      const i = sections.findIndex((s) => s.id === sec.id);
      if (i >= 0) sections[i] = sec; else sections.push(sec);
      sections.sort((a, b) => (a.order || 50) - (b.order || 50));
    },
    get sections() { return sections.slice(); },
    open() {
      const sh = Kit.sheet.open({ title: Kit.t('more'), className: 'kit-more' });
      for (const sec of sections) {
        const box = Object.assign(document.createElement('section'), { className: `kit-more-sec kit-more-${sec.id}` });
        if (sec.title) box.innerHTML = `<h3>${esc(typeof sec.title === 'function' ? sec.title() : Kit.t(sec.title))}</h3>`;
        const inner = document.createElement('div');
        box.append(inner);
        sh.body.append(box);
        sec.render(inner, sh);
      }
      return sh;
    },
  };

  // A link's text: a kit string key, or a label (plain text, or { es, ca, en }).
  const labelOf = (l) => (l.key ? Kit.t(l.key) : typeof l.label === 'function' ? l.label() : typeof l.label === 'string' ? l.label : Kit.t(l.label || {}));

  function mount(el, { name, version, news, install = true, more = true, before = '', installClass, links = [], versionOnly = false, lang = true } = {}) {
    const unseen = () => !!(news && news.unseen && news.unseen());
    let last = null; // the language it was last drawn in
    function render() {
      last = Kit.lang();
      const nm = name ?? Kit.ctx.name ?? '';
      const v = version ?? Kit.ctx.version ?? '';
      const top = typeof before === 'function' ? before() || '' : before;
      const ver = `<span class="kit-ver-name">${esc(nm)} v${esc(v)}</span>`;
      if (versionOnly) { el.innerHTML = `${top}<p class="ver kit-ver">${ver}</p>`; return; }
      const newsLink = news
        ? `<a class="kit-news-link" href="${esc(news.href || '#/news')}">${esc(Kit.t('news'))}${unseen() ? '<i class="dot kit-dot" aria-hidden="true"></i>' : ''}</a> · `
        : '';
      const moreBtn = more && sections.length ? `<button type="button" class="kit-more-btn">${esc(Kit.t('more'))}</button> · ` : '';
      const extra = [].concat(links || []).filter(Boolean).map((l, i) => (l.href
        ? `<a class="kit-link" data-kit-link="${i}" href="${esc(l.href)}"${/^https?:/.test(l.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(labelOf(l))}</a> · `
        : `<button type="button" class="kit-link kit-link-btn" data-kit-link="${i}">${esc(labelOf(l))}</button> · `)).join('');
      el.innerHTML = `${top}${install && Kit.install ? '<div class="kit-install-box"></div>' : ''}
        <p class="ver kit-ver">${ver} · ${newsLink}${moreBtn}${extra}<a class="lab kit-lab" href="https://rvlabs.app/">RV Labs</a></p>`;
      const box = el.querySelector('.kit-install-box');
      if (box) Kit.install.button(box, installClass ? { className: installClass } : undefined);
      const link = el.querySelector('.kit-news-link');
      if (link && news && (news.sheet || news.open) && !news.href) {
        link.addEventListener('click', (e) => { e.preventDefault(); (news.open || news.sheet)({}); render(); });
      }
      el.querySelector('.kit-more-btn')?.addEventListener('click', () => Kit.more.open());
      el.querySelectorAll('[data-kit-link]').forEach((a) => {
        const l = [].concat(links).filter(Boolean)[+a.dataset.kitLink];
        if (l && l.onClick) a.addEventListener('click', (e) => { if (!l.href) e.preventDefault(); l.onClick(e); });
      });
    }
    render();
    // A language change redraws it: Kit.i18n and any app that sets <html lang> on a switch. lang: false turns this off.
    let watch = null;
    if (lang !== false && typeof MutationObserver === 'function' && typeof document !== 'undefined') {
      watch = new MutationObserver(() => { if (Kit.lang() !== last) render(); });
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    return { render, el, stop: () => watch && watch.disconnect() };
  }

  Kit.footer = { mount };
})(typeof self !== 'undefined' ? self : this);
