/* RV Labs kit: the footer, and the small "More" sheet behind it.
 *   const F = Kit.footer.mount(el, { name, version, news, install = true, more = true, before = '', installClass })
 *       name, version   'Star Cards', '1.2.0' (default: Kit.ctx.name, Kit.ctx.version)
 *       news            a Kit.news controller (the link opens N.sheet()) or { href: '#/news', unseen: () => bool, open: fn }
 *       install         the install button with its help (Kit.install, needs kit/install.js); false to leave it out
 *       more            a "More" button that opens Kit.more (backup and whatever else registered there); false to leave it out
 *       before          HTML above it all (a disclaimer, say)
 *   F.render()          draw it again (after a language change, or when the news were seen)
 * It draws, in this order: `before`, the install button and its help, then one quiet line:
 *   <p class="ver kit-ver"><span class="kit-ver-name">Name v1.2.0</span> · <a>What's new •</a> · <button>More</button> · <a class="lab">RV Labs</a></p>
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

  function mount(el, { name, version, news, install = true, more = true, before = '', installClass } = {}) {
    const unseen = () => !!(news && news.unseen && news.unseen());
    function render() {
      const nm = name ?? Kit.ctx.name ?? '';
      const v = version ?? Kit.ctx.version ?? '';
      const newsLink = news
        ? `<a class="kit-news-link" href="${esc(news.href || '#/news')}">${esc(Kit.t('news'))}${unseen() ? '<i class="dot kit-dot" aria-hidden="true"></i>' : ''}</a> · `
        : '';
      const moreBtn = more && sections.length ? `<button type="button" class="kit-more-btn">${esc(Kit.t('more'))}</button> · ` : '';
      el.innerHTML = `${before}${install && Kit.install ? '<div class="kit-install-box"></div>' : ''}
        <p class="ver kit-ver"><span class="kit-ver-name">${esc(nm)} v${esc(v)}</span> · ${newsLink}${moreBtn}<a class="lab kit-lab" href="https://rvlabs.app/">RV Labs</a></p>`;
      const box = el.querySelector('.kit-install-box');
      if (box) Kit.install.button(box, installClass ? { className: installClass } : undefined);
      const link = el.querySelector('.kit-news-link');
      if (link && news && (news.sheet || news.open) && !news.href) {
        link.addEventListener('click', (e) => { e.preventDefault(); (news.open || news.sheet)({}); render(); });
      }
      el.querySelector('.kit-more-btn')?.addEventListener('click', () => Kit.more.open());
    }
    render();
    return { render, el };
  }

  Kit.footer = { mount };
})(typeof self !== 'undefined' ? self : this);
