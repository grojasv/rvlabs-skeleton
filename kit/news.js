/* RV Labs kit: What's new (for players) and the technical changelog, inside the app.
 *   const N = Kit.news.create({ items, url, store = Kit.store(), key = 'newsSeen', returning = false, itemClass = '' })
 *       items: [{ id, version, date: 'YYYY-MM-DD', emoji, text: { es, ca, en } }], newest first (data/news.json, or an array in a script).
 *       url: load them instead (relative to the app root); N.ready resolves once they are in.
 *       A first visit counts everything as seen (nothing is new to a new player); a returning player from before What's new
 *       existed (returning: true or a function) gets the newest entry as news. With no entries yet nothing is saved, so a
 *       placeholder made before the data loads is harmless.
 *       itemClass: more classes on every entry. Each is <li class="kit-news-item"> (kit.css draws it as a card); kit 1.0 and 1.1
 *       used <li class="${esc(`kit-news-item ${itemClass || ''}`.trim())}">, which an app's own .card rules and scripts also caught: pass itemClass: 'card' to keep that look.
 *   N.items, N.latest(), N.unseen() → bool, N.fresh() → the newest entry while unseen, else null, N.markSeen()
 *   N.list()                         the entries as <ul class="news kit-news"> HTML, in the current language
 *   N.page(el, { back = '#/', changelog = '#/changelog', title, subtitle })   What's new as a page (marks it seen)
 *   N.sheet({ changelog, title, subtitle })   What's new in a bottom sheet (marks it seen). changelog: a hash route, or a URL
 *       subtitle: a line under the title (text or { es, ca, en }), <p class="kit-news-sub">
 *   Kit.news.changelog(el, { url = 'CHANGELOG.md', back = '#/news' })   CHANGELOG.md, rendered (works offline: the worker caches it)
 *   Kit.news.md(text)                the small Markdown subset it uses: headings, bullets, bold, code, links (as text). Pure.
 *   Kit.news.firstSeen(items, saved, returning)   the pure rule for the first visit, for tests
 * Strings: news, newsFresh, changelog, back, loadError.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    news: { es: 'Novedades', ca: 'Novetats', en: 'What’s new' },
    newsFresh: { es: 'Novedad', ca: 'Novetat', en: 'New' },
    changelog: { es: 'Registro técnico de cambios', ca: 'Registre tècnic de canvis', en: 'Technical changelog' },
    back: { es: '‹ Volver', ca: '‹ Torna', en: '‹ Back' },
    loadError: { es: 'No se ha podido cargar.', ca: 'No s’ha pogut carregar.', en: 'Couldn’t load it.' },
  });
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const latestOf = (items) => (items || []).reduce((m, n) => Math.max(m, n.id || 0), 0);

  // The saved "seen" id after a first visit: everything for a new player, all but the newest for a returning one.
  function firstSeen(items, saved, returning) {
    if (saved != null) return saved;
    const latest = latestOf(items);
    return returning ? Math.max(0, latest - 1) : latest;
  }

  // A very small Markdown subset: headings, bullets, bold, code, links (as text).
  function md(src) {
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '$1');
    let html = '', inList = false;
    for (const l of String(src).split('\n')) {
      const li = l.match(/^\s*- (.*)/);
      if (li) { html += `${inList ? '' : '<ul>'}<li>${inline(li[1])}</li>`; inList = true; continue; }
      if (inList) { html += '</ul>'; inList = false; }
      const h = l.match(/^(#{1,3}) (.*)/);
      if (h) html += `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    return html + (inList ? '</ul>' : '');
  }

  function create({ items, url, store, key = 'newsSeen', returning = false, itemClass = '' } = {}) {
    const s = store || Kit.store();
    const N = { items: items || [] };
    const init = () => {
      const saved = s.get(key);
      if (saved == null && N.items.length) s.set(key, firstSeen(N.items, null, typeof returning === 'function' ? returning() : returning));
    };
    N.ready = url
      ? fetch(Kit.url(url), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((list) => { N.items = Array.isArray(list) ? list : []; init(); return N; })
      : Promise.resolve(N);
    if (!url) init();
    N.latest = () => latestOf(N.items);
    N.unseen = () => N.latest() > (+s.get(key, 0) || 0);
    N.fresh = () => (N.unseen() ? N.items.find((n) => n.id === N.latest()) || null : null);
    N.markSeen = () => s.set(key, N.latest());
    const date = (iso) => { try { return new Intl.DateTimeFormat(Kit.locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00`)); } catch (e) { return iso; } };
    N.list = () => `<ul class="news kit-news">${N.items.map((n) => `<li class="${esc(`kit-news-item ${itemClass || ''}`.trim())}"><span class="news-emoji" aria-hidden="true">${esc(n.emoji)}</span>
      <div><small>v${esc(n.version)} · ${esc(date(n.date))}</small><p>${esc(Kit.t(n.text))}</p></div></li>`).join('')}</ul>`;
    const sub = (subtitle) => (subtitle ? `<p class="kit-news-sub">${esc(Kit.t(subtitle))}</p>` : '');
    const clogLink = (changelog) => (changelog ? `<p class="center kit-clog-link"><a href="${esc(changelog)}"${/^https?:/.test(changelog) ? ' target="_blank" rel="noopener"' : ''}>${esc(Kit.t('changelog'))}</a></p>` : '');
    N.page = (el, { back = '#/', changelog = '#/changelog', title, subtitle } = {}) => {
      N.markSeen();
      el.innerHTML = `${back ? `<a class="back" href="${esc(back)}">${esc(Kit.t('back'))}</a>` : ''}
        <h1 class="title">${esc(title || Kit.t('news'))}</h1>${sub(subtitle)}${N.list()}${clogLink(changelog)}`;
    };
    N.sheet = ({ changelog, title, subtitle } = {}) => {
      N.markSeen();
      const sh = Kit.sheet.open({ title: title || Kit.t('news'), body: sub(subtitle) + N.list() + clogLink(changelog), className: 'kit-news-sheet' });
      sh.body.querySelector('.kit-clog-link a[href^="#"]')?.addEventListener('click', () => sh.close());
      return sh;
    };
    return N;
  }

  function changelog(el, { url = 'CHANGELOG.md', back = '#/news' } = {}) {
    el.innerHTML = `${back ? `<a class="back" href="${esc(back)}">${esc(Kit.t('back'))}</a>` : ''}<article class="card prose kit-clog" id="clog"><p class="muted">…</p></article>`;
    const box = el.querySelector('.kit-clog');
    return fetch(Kit.url(url), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(url); return r.text(); })
      .then((text) => { box.innerHTML = md(text); })
      .catch(() => { box.innerHTML = `<p>${esc(Kit.t('loadError'))}</p>`; });
  }

  Kit.news = { create, changelog, md, firstSeen };
  if (typeof module === 'object' && module.exports) module.exports = Kit.news;
})(typeof self !== 'undefined' ? self : this);
