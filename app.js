// RV Labs Skeleton: the core (storage, languages, data, router, mascot lines, shell) and the hub.
// No build step. Feature screens live in their own files and register themselves on window.App:
//   App.routes[name] = { render(arg), tab }   a screen at #/name or #/name/arg
//   App.acts[name] = (el, event) => …         a tap on any element with data-act="name"
//   App.tabs.push({ id, hash, icon, label })  a button in the bottom nav (shown from 2 tabs)
//   App.homeCards.push(() => html)            a card on the hub, under the mascot
//   App.need('file', fallback)                a data/file.json to load before the first render
//   Object.assign(App.T, { key: { es, ca, en } })  strings
window.App = (() => {
  const VERSION = '0.1.0'; // keep in sync with CHANGELOG.md and CACHE in sw.js (scripts/validate.mjs checks)
  const ID = 'rvlabs-skeleton'; // the repo name: intro key, cache name, URL
  const STORE = 'rvlabs-skeleton'; // the storage prefix: the repo name too, unless an older app keeps its own
  const NAME = 'RV Labs Skeleton';
  const LANGS = ['es', 'ca', 'en'];
  const LOCALE = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };

  const T = {
    tabHome: { es: 'Inicio', ca: 'Inici', en: 'Home' },
    back: { es: '‹ Volver', ca: '‹ Torna', en: '‹ Back' },
    loadError: { es: 'No se ha podido cargar.', ca: 'No s’ha pogut carregar.', en: 'Couldn’t load it.' },
    install: { es: 'Instala la app', ca: 'Instal·la l’app', en: 'Install the app' },
    installOther: { es: 'Abre el menú del navegador (⋮) y elige «Instalar aplicación».', ca: 'Obre el menú del navegador (⋮) i tria «Instal·la l’aplicació».', en: 'Open the browser menu (⋮) and choose “Install app”.' },
    installIOS: { es: 'En iPhone: Compartir y luego «Añadir a pantalla de inicio».', ca: 'A l’iPhone: Comparteix i després «Afegeix a la pantalla d’inici».', en: 'On iPhone: Share, then “Add to Home Screen”.' },
    news: { es: 'Novedades', ca: 'Novetats', en: 'What’s new' },
    newsFresh: { es: 'Novedad', ca: 'Novetat', en: 'New' },
    changelog: { es: 'Registro técnico de cambios', ca: 'Registre tècnic de canvis', en: 'Technical changelog' },
    mute: { es: 'Sonido', ca: 'So', en: 'Sound' },
    mascotLabel: { es: 'Pip, el matraz', ca: 'Pip, el matràs', en: 'Pip, the flask' },
    hello: { es: '¡Hola! Soy Pip. Bienvenido al laboratorio.', ca: 'Hola! Sóc en Pip. Benvingut al laboratori.', en: 'Hi! I am Pip. Welcome to the lab.' },
    updated: { es: '¡Nueva versión {v}! Mira las novedades.', ca: 'Versió nova {v}! Mira les novetats.', en: 'New version {v}! Have a look at what’s new.' },
  };

  // ---------- storage: every key under one prefix, the repo name ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(`${STORE}.${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(`${STORE}.${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { localStorage.removeItem(`${STORE}.${k}`); } catch { /* private mode */ } },
  };

  // ---------- language ----------
  const guess = (navigator.language || '').slice(0, 2);
  let lang = LANGS.includes(store.get('lang')) ? store.get('lang') : LANGS.includes(guess) ? guess : 'es';
  // {x} placeholders are filled from vars.
  const fill = (s, vars) => { if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v); return s; };
  // t('key') reads T; t({ es, ca, en }) reads the object.
  function t(o, vars) {
    const src = typeof o === 'string' ? T[o] : o;
    return fill((src && (src[lang] ?? src.es)) || (typeof o === 'string' ? o : ''), vars);
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (id) => document.getElementById(id);
  const view = $('view'), foot = $('foot'), nav = $('nav'), toastEl = $('toast');
  const dateFmt = (iso) => new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00`));
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- data: data/<name>.json, loaded once before the first render ----------
  const data = {};
  const wanted = { lines: {}, news: [] };
  const need = (name, fallback) => { wanted[name] = fallback; };

  // ---------- the mascot: lines, bubble, toast, voice ----------
  const mascot = (pose) => (window.Mascot ? window.Mascot.svg(pose) : '');
  const lastLine = {};
  // A random line from data/lines.json, never the same one twice in a row. Falls back to T[key].
  function line(key, vars) {
    const pool = data.lines?.[key]?.[lang] || data.lines?.[key]?.es;
    if (!pool?.length) return t(key, vars);
    let i = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && i === lastLine[key]) i = (i + 1) % pool.length;
    lastLine[key] = i;
    return fill(pool[i], vars);
  }
  let toastTimer = 0;
  function toast(text, { pose = 'cheer', ms = 4200 } = {}) {
    toastEl.innerHTML = `<span class="toast-head">${window.Mascot ? window.Mascot.head(pose) : ''}</span><span>${esc(text)}</span>`;
    toastEl.hidden = false;
    toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
  }
  // The mascot says a line: in the hub's bubble when it is on screen, else in a toast. Spoken unless quiet.
  function say(key, vars, { quiet = false, pose } = {}) {
    const text = line(key, vars), bubble = $('bubble');
    if (bubble) {
      bubble.textContent = text;
      bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
      if (pose && $('heroMascot')) $('heroMascot').innerHTML = mascot(pose);
    } else toast(text, { pose });
    if (!quiet) window.Sound?.speak(text, lang);
    return text;
  }

  // ---------- routes, actions, tabs ----------
  const routes = {}, acts = {}, homeCards = [];
  const tabs = [{ id: 'home', hash: '#/', icon: '🏠', label: 'tabHome' }];
  const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

  // News the player has not seen yet. A first visit counts everything as seen: nothing is new to a new player.
  const latestNews = () => (data.news || []).reduce((m, n) => Math.max(m, n.id), 0);
  const unseenNews = () => latestNews() > store.get('newsSeen', 0);

  function renderHome() {
    const fresh = unseenNews() ? data.news.find((n) => n.id === latestNews()) : null;
    view.innerHTML = `
      <section class="hero">
        <button type="button" class="mascot" id="heroMascot" data-act="mascot" aria-label="${esc(t('mascotLabel'))}">${mascot('idle')}</button>
        <p class="bubble" id="bubble">${esc(line('hello'))}</p>
      </section>
      ${fresh ? `<a class="card news-card" href="#/news"><span class="pill">${esc(t('newsFresh'))}</span> <span aria-hidden="true">${esc(fresh.emoji)}</span> ${esc(t(fresh.text))}</a>` : ''}
      ${homeCards.map((f) => f()).join('')}`;
  }
  routes.home = { render: renderHome, tab: 'home' };

  acts.mascot = (el) => {
    el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle');
    window.Sound?.play('pop');
    say('poke');
  };
  acts.mute = () => {
    window.Sound?.setMuted(!window.Sound.muted);
    renderMute();
    window.Sound?.play('chime');
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el && acts[el.dataset.act]) acts[el.dataset.act](el, e);
  });

  let current = '';
  function route() {
    if (!loaded) return;
    const [, name = 'home', arg] = location.hash.match(/^#\/([\w-]+)(?:\/(.+))?$/) || [];
    const r = routes[name] || routes.home;
    current = routes[name] ? name : 'home';
    document.body.dataset.route = current;
    toastEl.hidden = true;
    if (reloadPending && !busy) { location.reload(); return; } // a new version arrived while the app was busy
    r.render(arg ? decodeURIComponent(arg) : undefined);
    renderNav(r.tab);
    window.scrollTo(0, 0);
  }
  function renderNav(active) {
    nav.hidden = tabs.length < 2;
    nav.innerHTML = tabs.map((x) => `<a href="${x.hash}" class="${x.id === active ? 'active' : ''}"${x.id === active ? ' aria-current="page"' : ''}><span aria-hidden="true">${x.icon}</span>${esc(t(x.label))}</a>`).join('');
  }

  // ---------- What's new (data/news.json, for players) and the changelog (CHANGELOG.md, technical) ----------
  routes.news = {
    tab: 'home',
    render() {
      store.set('newsSeen', latestNews());
      renderFoot();
      view.innerHTML = `<a class="back" href="#/">${esc(t('back'))}</a>
        <h1 class="title">${esc(t('news'))}</h1>
        <ul class="news">${(data.news || []).map((n) => `<li class="card"><span class="news-emoji" aria-hidden="true">${esc(n.emoji)}</span>
          <div><small>v${esc(n.version)} · ${esc(dateFmt(n.date))}</small><p>${esc(t(n.text))}</p></div></li>`).join('')}</ul>
        <p class="center"><a href="#/changelog">${esc(t('changelog'))}</a></p>`;
    },
  };
  // A very small Markdown subset: headings, bullets, bold, code, links (as text).
  function md(src) {
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '$1');
    let html = '', inList = false;
    for (const l of src.split('\n')) {
      const li = l.match(/^\s*- (.*)/);
      if (li) { html += `${inList ? '' : '<ul>'}<li>${inline(li[1])}</li>`; inList = true; continue; }
      if (inList) { html += '</ul>'; inList = false; }
      const h = l.match(/^(#{1,3}) (.*)/);
      if (h) html += `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    return html + (inList ? '</ul>' : '');
  }
  routes.changelog = {
    tab: 'home',
    render() {
      view.innerHTML = `<a class="back" href="#/news">${esc(t('back'))}</a><article class="card prose" id="clog"><p class="muted">…</p></article>`;
      fetch('CHANGELOG.md', { cache: 'no-cache' }).then((r) => r.text())
        .then((text) => { if ($('clog')) $('clog').innerHTML = md(text); })
        .catch(() => { if ($('clog')) $('clog').innerHTML = `<p>${esc(t('loadError'))}</p>`; });
    },
  };

  // ---------- shell: footer, install, mute, language ----------
  let installEvent = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function renderFoot() {
    foot.innerHTML = `${standalone() ? '' : `<button class="btn small ghost" id="installBtn" type="button">📲 ${esc(t('install'))}</button>
      <p class="install-help" id="installHelp" hidden>${esc(t(isIOS() ? 'installIOS' : 'installOther'))}</p>`}
      <p class="ver"><a href="#/news">${esc(NAME)} v${VERSION} · ${esc(t('news'))}${unseenNews() ? '<i class="dot" aria-hidden="true"></i>' : ''}</a> · <a class="lab" href="https://rvlabs.app/">RV Labs</a></p>`;
    $('installBtn')?.addEventListener('click', async () => {
      if (!installEvent) { $('installHelp').hidden = !$('installHelp').hidden; return; }
      installEvent.prompt();
      await installEvent.userChoice;
      installEvent = null;
    });
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
  window.addEventListener('appinstalled', () => { installEvent = null; renderFoot(); });
  function renderMute() {
    const b = $('muteBtn'), m = window.Sound?.muted;
    b.textContent = m ? '🔇' : '🔊';
    b.setAttribute('aria-label', t('mute'));
    b.setAttribute('aria-pressed', m ? 'true' : 'false');
  }
  function setLang(next) {
    lang = next;
    store.set('lang', next);
    document.documentElement.lang = next;
    document.querySelectorAll('.langs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === next ? 'true' : 'false'));
    renderFoot(); renderMute(); route();
  }
  document.querySelector('.langs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lang]');
    if (b) { window.Sound?.play('tap'); setLang(b.dataset.lang); }
  });
  window.addEventListener('hashchange', route);

  // ---------- updates ----------
  // The browser checks sw.js on every open; we check again whenever the app comes back to the screen (an installed
  // app resumed from the background never reloads by itself). When a new version takes over, the page reloads once
  // to run the new code, but never while a feature says it is busy (App.busy(true)): it waits until it is free.
  let busy = false, reloadPending = false;
  function setBusy(b) {
    busy = !!b;
    if (!busy && reloadPending) location.reload();
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { /* offline */ }); });
    }).catch(() => { /* the offline cache is optional */ });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // The first install claims a page that was running without a worker: the code is the same, so no reload. Only that
      // first change is skipped: a release that comes out while this page is still open must reload it too.
      if (!hadController) { hadController = true; return; }
      if (reloadPending) return;
      reloadPending = true;
      if (!busy) location.reload();
    });
  }
  // True once after the running version changed (never on a first visit).
  function justUpdated() {
    const last = store.get('lastVersion');
    store.set('lastVersion', VERSION);
    return !!last && last !== VERSION;
  }

  let loaded = false;
  const get = (name, d) => fetch(`data/${name}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(name); return r.json(); }).catch(() => d);
  // Runs after every script has registered its routes, tabs and data.
  window.addEventListener('DOMContentLoaded', () => {
    const names = Object.keys(wanted);
    Promise.all(names.map((n) => get(n, wanted[n]))).then((all) => {
      names.forEach((n, i) => { data[n] = all[i]; });
      if (store.get('newsSeen') == null) store.set('newsSeen', latestNews());
      loaded = true;
      setLang(lang);
      if (justUpdated()) setTimeout(() => say('updated', { v: VERSION }, { quiet: true, pose: 'cheer' }), document.documentElement.classList.contains('intro') ? 2400 : 600);
    });
  });

  return {
    VERSION, ID, STORE, NAME, LANGS, T, t, esc, $, view, store, data, need, mascot, line, say, toast, calm,
    routes, acts, tabs, homeCards, go, route, dateFmt, busy: setBusy,
    get lang() { return lang; },
  };
})();
