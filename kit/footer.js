/* RV Labs kit: the footer, and the small "More" sheet behind it.
 *   const F = Kit.footer.mount(el, { name, version, news, install = true, share = true, more = true, before = '', installClass, links, versionOnly, lang = true })
 *       name, version   'Star Cards', '1.2.0' (default: Kit.ctx.name, Kit.ctx.version)
 *       news            a Kit.news controller (the link opens N.sheet()) or { href: '#/news', unseen: () => bool, open: fn }
 *       install         the install button with its help (Kit.install, needs kit/install.js); false to leave it out
 *       share           the "Share" button beside the install button (Kit.shareApp, 1.9.0), in every app; false only where the app
 *                       has its own beside the footer; { name, text, url } to change what it sends
 *       more            a "More" button that opens Kit.more (backup and whatever else registered there); false to leave it out
 *       before          HTML above it all (a disclaimer, say), or a function that returns it (called on every draw)
 *       links           extra links on the line, before RV Labs: [{ label | key, href | onClick }]. label: text or { es, ca, en };
 *                       key: a kit string (Kit.strings). href: an <a class="kit-link">; onClick alone: a <button class="kit-link">
 *       versionOnly     true: `before` and the version, nothing else (a game page inside a hub, say)
 *       lang            it redraws by itself when the language changes (<html lang>, which Kit.i18n sets); false turns that off
 *   F.render()          draw it again (when the news were seen, or anything else `before` shows changed)
 *   F.stop()            stop watching the language
 * It draws, in this order: `before`, the share and install buttons (and the install help), then one quiet line:
 *   <p class="ver kit-ver"><span class="kit-ver-name">Name v1.2.0</span> · <a>What's new •</a> · <button>More</button> · links · <a class="lab">RV Labs</a></p>
 * The version is plain text (no link), so a long press on it can start the party (kit/secrets.js).
 * Each "·" is <span class="kit-sep" aria-hidden="true">·</span> between two plain spaces (1.3.2): the line breaks where it always did,
 * and a separator the line breaks at is hidden (.kit-sep-cut, visibility only: nothing moves), so no line starts or ends on one.
 * Tap areas (1.3.2): every link and button of the footer, and the install button, takes a tap about 44 px tall and wide where there
 * is room, without moving or resizing anything: an invisible ::after, sized by the kit (--kit-hit-t/r/b/l) so it never reaches
 * another link, the version, or anything outside the footer's own free space. F.tidy() measures again (the kit does it on a resize).
 *   Kit.footer.reach(box, region, others, size = 44)   the pure part: how far a box's tap area may grow → { t, r, b, l }
 *                       (others: [{ left, top, right, bottom, want? }], want = Kit.footer.desire(…) of that box: what it wants of each side)
 *
 *   Kit.more.add({ id, order, title, render(box, sheet) })   a section in the More sheet (kit/backup.js adds "Your data")
 *   Kit.more.open()                                          opens the sheet with every section
 *   Kit.shareApp({ name, text, url })   from a tap: sends the app to somebody. The phone's own share sheet with its name and address; where
 *                       there is none, both are copied and a toast says so. → 'shared' | 'copied' | 'cancelled' | 'failed'
 *                       It sends the app's front page (Kit.base) and nothing of the player's: never the screen they are on.
 * Strings: news, more, saShort (the button), saShare (what a screen reader says), saText ({name}), saCopied.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    news: { es: 'Novedades', ca: 'Novetats', en: 'What’s new' },
    more: { es: 'Más', ca: 'Més', en: 'More' },
    saShort: { es: 'Comparte', ca: 'Comparteix', en: 'Share' },
    saShare: { es: 'Comparte la app', ca: 'Comparteix l’app', en: 'Share the app' },
    saText: { es: 'Mira esta app: {name}', ca: 'Mira aquesta app: {name}', en: 'Have a look at this app: {name}' },
    saCopied: { es: 'Enlace copiado: ya lo puedes pegar.', ca: 'Enllaç copiat: ja el pots aferrar.', en: 'Link copied: you can paste it now.' },
  });
  const esc = (s) => Kit.esc(s);

  // ---------- send the app to somebody ----------
  Kit.shareApp = async ({ name, text, url } = {}) => {
    const title = name || Kit.ctx.name || document.title;
    const link = url || Kit.base || location.origin;
    const words = typeof text === 'string' ? Kit.fill(text, { name: title }) : Kit.t(text || 'saText', { name: title });
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title, text: words, url: link }); return 'shared'; } catch (e) {
        if (e && (e.name === 'AbortError' || e.name === 'InvalidStateError')) return 'cancelled'; // closed, or already open
      }
    }
    const ok = await Kit.copy(`${words} ${link}`);
    Kit.toast(ok ? Kit.t('saCopied') : link); // it could not even be copied: the address, to read
    return ok ? 'copied' : 'failed';
  };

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

  function mount(el, { name, version, news, install = true, share = true, more = true, before = '', installClass, links = [], versionOnly = false, lang = true } = {}) {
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
        ? `<a class="kit-news-link" href="${esc(news.href || '#/news')}">${esc(Kit.t('news'))}${unseen() ? '<i class="kit-dot" aria-hidden="true"></i>' : ''}</a>`
        : '';
      const moreBtn = more && sections.length ? `<button type="button" class="kit-more-btn">${esc(Kit.t('more'))}</button>` : '';
      const extra = [].concat(links || []).filter(Boolean).map((l, i) => (l.href
        ? `<a class="kit-link" data-kit-link="${i}" href="${esc(l.href)}"${/^https?:/.test(l.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(labelOf(l))}</a>`
        : `<button type="button" class="kit-link kit-link-btn" data-kit-link="${i}">${esc(labelOf(l))}</button>`));
      const line = [ver, newsLink, moreBtn, ...extra, '<a class="lab kit-lab" href="https://rvlabs.app/">RV Labs</a>'].filter(Boolean).join(SEP);
      const buttons = `${share ? `<button type="button" class="${esc(installClass || 'btn small ghost')} kit-share-app" aria-label="${esc(Kit.t('saShare'))}">💌 ${esc(Kit.t('saShort'))}</button>` : ''}${install && Kit.install ? '<div class="kit-install-box"></div>' : ''}`;
      el.innerHTML = `${top}${buttons ? `<div class="kit-foot-btns">${buttons}</div>` : ''}
        <p class="ver kit-ver">${line}</p>`;
      const box = el.querySelector('.kit-install-box');
      if (box) Kit.install.button(box, installClass ? { className: installClass } : undefined);
      el.querySelector('.kit-share-app')?.addEventListener('click', () => Kit.shareApp({ name: nm, ...(typeof share === 'object' ? share : {}) }));
      const link = el.querySelector('.kit-news-link');
      if (link && news && (news.sheet || news.open) && !news.href) {
        link.addEventListener('click', (e) => { e.preventDefault(); (news.open || news.sheet)({}); render(); });
      }
      el.querySelector('.kit-more-btn')?.addEventListener('click', () => Kit.more.open());
      el.querySelectorAll('[data-kit-link]').forEach((a) => {
        const l = [].concat(links).filter(Boolean)[+a.dataset.kitLink];
        if (l && l.onClick) a.addEventListener('click', (e) => { if (!l.href) e.preventDefault(); l.onClick(e); });
      });
      tidy();
    }
    const tidy = () => layout(el);
    render();
    // The line wraps differently when the footer's width, the text size or the font changes: measure again then.
    let sized = null;
    if (typeof ResizeObserver === 'function') { sized = new ResizeObserver(tidy); sized.observe(el); }
    // A web font that arrives later can rewrap the line without changing its height: measure again when one has loaded.
    const fonts = typeof document !== 'undefined' && document.fonts;
    if (fonts && fonts.ready) fonts.ready.then(tidy, () => {});
    if (fonts && fonts.addEventListener) fonts.addEventListener('loadingdone', tidy);
    if (typeof window !== 'undefined' && document.readyState !== 'complete') window.addEventListener('load', tidy, { once: true });
    // A language change redraws it: Kit.i18n and any app that sets <html lang> on a switch. lang: false turns this off.
    let watch = null;
    if (lang !== false && typeof MutationObserver === 'function' && typeof document !== 'undefined') {
      watch = new MutationObserver(() => { if (Kit.lang() !== last) render(); });
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    return { render, el, tidy, stop: () => { if (watch) watch.disconnect(); if (sized) sized.disconnect(); if (fonts && fonts.removeEventListener) fonts.removeEventListener('loadingdone', tidy); } };
  }

  // ---------- 1.3.2: separators that never start or end a line, and finger-sized tap areas ----------
  // The same " · " as before, the dot in a span: the line breaks exactly where it did, and a dot left at the end or the start of
  // a line is hidden there (visibility only, so it keeps its place and nothing moves).
  const SEP = ' <span class="kit-sep" aria-hidden="true">·</span> ';
  const HIT = 44; // the owner's rule: about 44 px to tap
  // How far a box's tap area may grow on each side ({ left, top, right, bottom } in page pixels): towards `size` across, never
  // past `region` (the free space it may use), and never into another box of `others`. A gap between two boxes is shared by what
  // each wants of it (`want`: { t, r, b, l }, as desire() works it out: a box with room on its other side wants little of a shared
  // gap), half and half when both want more than half; a box with no `want` takes half. A box that cannot grow on one side grows
  // more on the other. So no tap area ever covers another one, nor the text of another link, and each gets as near 44 px as fits.
  const need = (r, size) => ({ x: Math.max(0, size - (r.right - r.left)), y: Math.max(0, size - (r.bottom - r.top)) });
  const sameRow = (r, o) => Math.min(o.bottom, r.bottom) - Math.max(o.top, r.top) > 0.5 * Math.min(o.bottom - o.top, r.bottom - r.top);
  // The room on each side: the region, then every other box in the way (`split(gap, o, side)` says how much of that gap is ours).
  // Above and below, a box is in the way when it is under the part of the line this box's tap area covers (`reachX`: how far it
  // grows across; without it, up to the room on each side).
  function limits(r, region, others, split, reachX) {
    let l = r.left - region.left, rt = region.right - r.right, t = r.top - region.top, b = region.bottom - r.bottom;
    for (const o of others) {
      if (!sameRow(r, o)) continue;
      if (o.right <= r.left + 0.5) l = Math.min(l, split(r.left - o.right, o, 'r'));
      else if (o.left >= r.right - 0.5) rt = Math.min(rt, split(o.left - r.right, o, 'l'));
      else { l = 0; rt = 0; }
    }
    const x = reachX == null ? { l, rt } : reachX;
    for (const o of others) {
      if (sameRow(r, o) || o.right <= r.left - Math.min(x.l, 22) || o.left >= r.right + Math.min(x.rt, 22)) continue;
      if (o.top + o.bottom < r.top + r.bottom) t = Math.min(t, split(r.top - o.bottom, o, 'b'));
      else b = Math.min(b, split(o.top - r.bottom, o, 't'));
    }
    return { t: Math.max(0, t), r: Math.max(0, rt), b: Math.max(0, b), l: Math.max(0, l) };
  }
  // What a box wants of each side: what its other side cannot give (that side counted at half of every shared gap).
  // N shared between two sides with room a and b: half each, and what one cannot take goes to the other.
  const fill = (N, a, b) => { let x = Math.min(a, N / 2), y = Math.min(b, N / 2); const rest = N - x - y; x += Math.min(a - x, rest); y += Math.min(b - y, N - x - y); return [x, y]; };
  function desire(r, region, others = [], size = HIT) {
    const half = (gap, o) => (o.want && !o.want.t && !o.want.b && !o.want.l && !o.want.r ? gap : gap / 2);
    const n = need(r, size), X = limits(r, region, others, half), [l, rt] = fill(n.x, X.l, X.r), L = limits(r, region, others, half, { l, rt });
    return { t: Math.max(0, n.y - L.b), b: Math.max(0, n.y - L.t), l: Math.max(0, n.x - X.r), r: Math.max(0, n.x - X.l) };
  }
  function reach(r, region, others = [], size = HIT) {
    const n = need(r, size), mine = r.want || desire(r, region, others, size);
    const opp = { t: 'b', b: 't', l: 'r', r: 'l' };
    // My part of a gap (the other box works out its part the same way, so the two never overlap): when both wants fit, each
    // gets its want and half of what is left; else the one that wants less than half gets it, the other the rest; else half each.
    const split = (gap, o, side) => {
      const m = mine[opp[side]], th = o.want ? o.want[side] : gap / 2;
      if (m + th <= gap) return m + (gap - m - th) / 2;
      if (m <= gap / 2) return m;
      return th <= gap / 2 ? gap - th : gap / 2;
    };
    const X = limits(r, region, others, split);
    let [l, rt] = fill(n.x, X.l, X.r);
    const C = limits(r, region, others, split, { l, rt }); // above and below: only what is under the part it grows over
    let [t, b] = fill(n.y, C.t, C.b);
    // The grown box is a rectangle, corners too: a box beside it on a slant (a link on the next line, half a line along) may
    // still be in it. Give up the least that clears each such box.
    for (let pass = 0; pass < 12; pass++) {
      const g = { left: r.left - l, right: r.right + rt, top: r.top - t, bottom: r.bottom + b };
      const o = others.find((x) => x.left < g.right - 0.01 && g.left < x.right - 0.01 && x.top < g.bottom - 0.01 && g.top < x.bottom - 0.01);
      if (!o) break;
      const cuts = [
        o.right <= r.left + 0.01 && ['l', l - Math.max(0, r.left - o.right)],
        o.left >= r.right - 0.01 && ['r', rt - Math.max(0, o.left - r.right)],
        o.bottom <= r.top + 0.01 && ['t', t - Math.max(0, r.top - o.bottom)],
        o.top >= r.bottom - 0.01 && ['b', b - Math.max(0, o.top - r.bottom)],
      ].filter(Boolean).sort((p, q) => p[1] - q[1]);
      if (!cuts.length) break; // it overlaps the box itself: nothing to give up that would help
      const [side] = cuts[0];
      if (side === 'l') l = Math.max(0, r.left - o.right); else if (side === 'r') rt = Math.max(0, o.left - r.right);
      else if (side === 't') t = Math.max(0, r.top - o.bottom); else b = Math.max(0, o.top - r.bottom);
    }
    const f = (v) => Math.max(0, Math.floor(v * 2) / 2);
    return { t: f(t), r: f(rt), b: f(b), l: f(l) };
  }
  // The free room above (dir -1) or below (dir 1) an element: up to the next box in the page, never past the page's end.
  function room(el, dir) {
    const r = el.getBoundingClientRect();
    for (let n = el; n && n.parentElement && n !== document.body; n = n.parentElement) {
      for (let s = dir < 0 ? n.previousElementSibling : n.nextElementSibling; s; s = dir < 0 ? s.previousElementSibling : s.nextElementSibling) {
        const cs = getComputedStyle(s);
        if (cs.display === 'none' || cs.position === 'fixed' || cs.position === 'absolute' || cs.visibility === 'hidden') continue;
        const b = s.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        return Math.max(0, dir < 0 ? r.top - b.bottom : b.top - r.bottom);
      }
    }
    const end = document.documentElement.scrollHeight - (window.scrollY || 0);
    return Math.max(0, dir < 0 ? r.top + (window.scrollY || 0) : end - r.bottom);
  }
  const TAPPABLE = 'a[href], button, input, select, textarea, summary, label, [tabindex], [role="button"], [role="link"]';
  function layout(el) {
    if (!el || !el.isConnected || typeof getComputedStyle !== 'function') return;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return; // hidden: measured again when it shows (the ResizeObserver)
    // Separators: hidden where the line breaks next to them (the item before or after it is on another line).
    const apart = (me, o) => { const m = (me.top + me.bottom) / 2; return !!o && (m < o.top || m > o.bottom); };
    el.querySelectorAll('.kit-ver .kit-sep').forEach((s) => {
      const a = s.previousElementSibling ? [...s.previousElementSibling.getClientRects()].pop() : null;
      const b = s.nextElementSibling ? s.nextElementSibling.getClientRects()[0] : null;
      const me = s.getBoundingClientRect();
      s.classList.toggle('kit-sep-cut', apart(me, a) || apart(me, b));
    });
    // Tap areas.
    const targets = [...el.querySelectorAll('.kit-ver a, .kit-ver button, .kit-install, .kit-share-app')];
    const others = [...el.querySelectorAll(`${TAPPABLE}, .kit-ver-name`)];
    // Each box with what it wants of a gap: the kit's own targets want to reach 44 px, the version wants nothing (its long press
    // is on its text), and anything else in the footer (a link in `before`) gets half of every gap. A link broken over two lines is
    // one box per line (its bounding box would cover the links beside it) and wants nothing: it keeps its own box.
    const zero = { t: 0, r: 0, b: 0, l: 0 };
    const rect = (r, want) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, want });
    const split = (e) => e.getClientRects().length > 1;
    const boxes = new Map(others.concat(targets).map((e) => [e, rect(e.getBoundingClientRect(), e.classList.contains('kit-ver-name') || split(e) ? zero : null)]));
    const parts = new Map(others.map((e) => [e, split(e) ? [...e.getClientRects()].map((r) => rect(r, zero)) : [boxes.get(e)]]));
    const region = { left: box.left, right: box.right, top: box.top - room(el, -1), bottom: box.bottom + room(el, 1) };
    const around = (t) => others.filter((o) => o !== t && !o.contains(t) && !t.contains(o)).flatMap((o) => parts.get(o)).filter((o) => o.width && o.height);
    const wish = new Map(targets.map((t) => [t, split(t) ? zero : desire(boxes.get(t), region, around(t))]));
    for (const t of targets) boxes.get(t).want = wish.get(t); // what each wants of a gap, worked out before any is shared
    for (const t of targets) {
      const r = boxes.get(t), cs = t.style;
      const one = t.getClientRects().length === 1 && r.width && r.height; // a link broken over two lines keeps its own box
      const g = one ? reach(r, region, around(t)) : zero;
      // The ::after is placed from the padding box: add the border back.
      const bt = t.clientTop || 0, bl = t.clientLeft || 0, br = one ? Math.max(0, r.width - t.clientWidth - bl) : 0, bb = one ? Math.max(0, r.height - t.clientHeight - bt) : 0;
      const inline = getComputedStyle(t).display === 'inline'; // an inline box has no clientTop: its ::after is placed from its content box
      cs.setProperty('--kit-hit-t', `${g.t + (inline ? 0 : bt)}px`);
      cs.setProperty('--kit-hit-r', `${g.r + (inline ? 0 : br)}px`);
      cs.setProperty('--kit-hit-b', `${g.b + (inline ? 0 : bb)}px`);
      cs.setProperty('--kit-hit-l', `${g.l + (inline ? 0 : bl)}px`);
    }
  }

  Kit.footer = { mount, reach, desire, HIT };
  if (typeof module === 'object' && module.exports) module.exports = Kit.footer;
})(typeof self !== 'undefined' ? self : this);
