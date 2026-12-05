/* RV Labs kit: share cards. A good-looking image drawn on a canvas (the mascot, a headline, one big value, a few short lines,
 * the app's colours, and a footer with the app's name and address so the card brings people in), and the way to send it.
 * Needs core.js (strings, the sheet, app.json); season.js dresses the mascot when it is loaded.
 *   <script src="kit/share.js"></script>
 *   const card = await Kit.share.card({ title, value, label, lines, pose = 'cheer', mascot, costume = true, size = 'portrait',
 *                                       theme, colors, font, name, url, text, file })
 *       title:  the headline (one line or two), value: the big thing (a score, a prize, a time), label: a word under it,
 *       lines:  up to four short lines. Each is plain text or { es, ca, en } (Kit.t picks the app's language).
 *       mascot: the mascot's SVG as a string, a function (pose) => string, or an <svg> element. Default: Mascot.svg(pose) (mascot.js).
 *               costume: false leaves today's costume (Kit.season) off.
 *       size:   'portrait' 1080 × 1350 (default), 'square' 1080 × 1080, 'story' 1080 × 1920, or [width, height].
 *       theme:  'light' or 'dark'. Default: the app's (<html data-theme>, else the phone's setting).
 *       colors: { bg, ink, accent, band, bandInk, glow } over the ones taken from app.json colors (light, dark, theme, og, ogInk).
 *       font:   a CSS font family. Default: the font the app's <body> uses (the kit waits for document.fonts.ready).
 *       name, url: the footer. Default: app.json name and url. text: what goes with the image (default: the headline, the value
 *               and "Play it too on <name>: <url>"). file: the image's file name (default <id>-share.png).
 *     → { blob, file, url, width, height, text, title, name, layout }   (url is an object URL of the PNG, for a preview)
 *   Kit.share.open(card | options)    the preview sheet ("this is what you send") with Share and Save: the default UI.
 *                                      Given options, it opens at once and draws the card inside. → Promise of { sheet, card }
 *   Kit.share.send(card)              from a tap: the phone's share sheet with the image when it can share files; else the text and
 *                                      link; else the image is saved and the text copied. → 'shared' | 'text' | 'saved' | 'cancelled' | 'failed'
 *   Kit.share.save(card)              saves the image (a download) and copies the text → 'saved'
 * Text is never cut: each piece wraps and the whole card shrinks (the mascot first, then the type) until everything fits.
 * The card holds only what the app passes; nothing is uploaded anywhere. Phones allow sharing only from a tap, and only soon
 * after it: build the card first (open() does), then share it from the sheet's button.
 * Pure part, for tests (no DOM): Kit.share.wrap(measure, text, max), Kit.share.layout(measure, spec, width, height), SIZES, contrast(a, b).
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    shTitle: { es: 'Compartir', ca: 'Comparteix', en: 'Share' },
    shHint: { es: 'Esto es lo que envías:', ca: 'Això és el que envies:', en: 'This is what you send:' },
    shShare: { es: 'Compartir', ca: 'Comparteix', en: 'Share' },
    shSave: { es: 'Guardar imagen', ca: 'Desa la imatge', en: 'Save image' },
    shWait: { es: 'Preparando la imagen…', ca: 'Preparant la imatge…', en: 'Making the image…' },
    shSaved: { es: 'Imagen guardada y texto copiado.', ca: 'Imatge desada i text copiat.', en: 'Image saved and text copied.' },
    shSavedOnly: { es: 'Imagen guardada.', ca: 'Imatge desada.', en: 'Image saved.' },
    shText: { es: 'Se ha compartido el texto con el enlace.', ca: 'S’ha compartit el text amb l’enllaç.', en: 'The text and link were shared.' },
    shFail: { es: 'No se ha podido compartir. Prueba con Guardar imagen.', ca: 'No s’ha pogut compartir. Prova amb Desa la imatge.', en: 'It could not be shared. Try Save image.' },
    shPlay: { es: 'Juega tú también en {name}: {url}', ca: 'Juga-hi tu també a {name}: {url}', en: 'Play it too on {name}: {url}' },
    shAlt: { es: 'La imagen que se va a compartir', ca: 'La imatge que es compartirà', en: 'The image to be shared' },
  });
  const SIZES = { portrait: [1080, 1350], square: [1080, 1080], story: [1080, 1920] };
  const t = (k, vars) => (Kit.t ? Kit.t(k, vars) : (typeof k === 'string' ? ((Kit.STR[k] && Kit.STR[k].es) || k) : (k && (k.es || k.en)) || ''));
  const txt = (v) => (v == null || v === '' ? '' : typeof v === 'object' ? t(v) : String(v));

  // ---------- pure: wrapping and fitting ----------
  // The lines `text` takes at most `max` wide. A word longer than a line is split between letters: nothing is ever cut.
  function wrap(measure, text, max) {
    const out = [];
    for (const para of String(text == null ? '' : text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const joined = line ? `${line} ${word}` : word;
        if (measure(joined) <= max) { line = joined; continue; }
        if (line) out.push(line);
        if (measure(word) <= max) { line = word; continue; }
        let piece = '';
        for (const ch of Array.from(word)) {
          if (!piece || measure(piece + ch) <= max) piece += ch;
          else { out.push(piece); piece = ch; }
        }
        line = piece;
      }
      if (line) out.push(line);
    }
    return out;
  }
  const P = { // per size: the mascot's share of the height (tried from big to small) and the footer band's
    portrait: { m: [0.34, 0.29, 0.24, 0.19, 0.15, 0.12], band: 0.1 },
    square: { m: [0.3, 0.25, 0.2, 0.16, 0.12, 0.1], band: 0.12 },
    story: { m: [0.32, 0.27, 0.22, 0.18, 0.14, 0.11], band: 0.075 },
  };
  // measure(text, px, weight) → width. spec: { title, value, label, lines, mascot (bool), name, url }.
  // → { k, fits, mascot: { x, y, w, h } | null, blocks: [{ kind, size, weight, lines: [{ text, x, y }] }], band: { y, h, name, url } }
  function layout(measure, spec, W, H) {
    const shape = W === H ? 'square' : H / W > 1.6 ? 'story' : 'portrait';
    const p = P[shape];
    const pad = Math.round(W * 0.07), inner = W - 2 * pad;
    const bandH = Math.round(H * p.band);
    const top = pad, bottom = H - bandH - Math.round(pad * 0.6);
    const lines = (spec.lines || []).map(txt).filter(Boolean);
    const want = [
      spec.title && { kind: 'title', text: spec.title, size: 0.074 * W, weight: 800, lh: 1.14 },
      spec.value && { kind: 'value', text: spec.value, size: 0.2 * W, weight: 900, lh: 1.02 },
      spec.label && { kind: 'label', text: spec.label, size: 0.044 * W, weight: 700, lh: 1.2 },
      ...lines.map((x) => ({ kind: 'line', text: x, size: 0.046 * W, weight: 600, lh: 1.25 })),
    ].filter(Boolean);
    function blocksAt(k) {
      return want.map((b) => {
        let size = b.size * k;
        let ls;
        if (b.kind === 'value') { // one line when it can: shrink it to the width first, down to the headline's size
          const w = measure(b.text, size, b.weight);
          if (w > inner) size = Math.max(0.074 * W * k, (size * inner) / w);
        }
        ls = wrap((s) => measure(s, size, b.weight), b.text, inner);
        return { kind: b.kind, size, weight: b.weight, lh: b.lh, ls, h: ls.length * size * b.lh };
      });
    }
    const gapFor = (a, b, k) => (b.kind === 'label' ? 0.004 * H : a.kind === 'line' && b.kind === 'line' ? 0.006 * H : 0.028 * H) * Math.max(0.4, k);
    let best = null;
    // First the mascot gives up some room (down to its middle size) while the type shrinks a little; only then does everything shrink.
    const shares = spec.mascot ? p.m : [0];
    const tries = [];
    for (let k = 1; k > 0.6; k *= 0.92) tries.push([k, shares.slice(0, 4)]);
    for (let k = 1; k > 0.04; k *= 0.92) tries.push([k, shares]);
    for (const [k, list] of tries) {
      if (best) break;
      for (const share of list) {
        const bs = blocksAt(k);
        const mh = Math.round(H * share);
        let total = mh;
        bs.forEach((b, i) => { total += b.h + (i ? gapFor(bs[i - 1], b, k) : mh ? 0.03 * H * Math.max(0.5, k) : 0); });
        if (total <= bottom - top) { best = { k, share, bs, mh, total }; break; }
      }
    }
    if (!best) { const bs = blocksAt(0.04); best = { k: 0.04, share: 0, bs, mh: 0, total: bs.reduce((s, b) => s + b.h, 0) }; }
    const { k, bs, mh, total } = best;
    let y = top + Math.max(0, (bottom - top - total) / 2);
    const mascot = mh ? { x: Math.round((W - mh) / 2), y: Math.round(y), w: mh, h: mh } : null;
    y += mh;
    const blocks = bs.map((b, i) => {
      y += i ? gapFor(bs[i - 1], b, k) : mh ? 0.03 * H * Math.max(0.5, k) : 0;
      const out = { kind: b.kind, size: Math.round(b.size * 10) / 10, weight: b.weight, lines: b.ls.map((text, j) => ({ text, x: W / 2, y: Math.round(y + (j + 0.5) * b.size * b.lh) })) };
      y += b.h;
      return out;
    });
    // The footer: the name over the address, each shrunk to the width when it has to be.
    const fit = (s, size, weight) => { const w = measure(s, size, weight); return w > inner ? (size * inner) / w : size; };
    const nameSize = fit(spec.name || '', bandH * 0.34, 800), urlSize = fit(spec.url || '', bandH * 0.22, 600);
    const band = { y: H - bandH, h: bandH, name: { text: spec.name || '', size: nameSize, y: H - bandH + bandH * (spec.url ? 0.38 : 0.5) }, url: { text: spec.url || '', size: urlSize, y: H - bandH + bandH * 0.72 } };
    return { k: Math.round(k * 1000) / 1000, fits: best.k > 0.04, mascot, blocks, band, pad, inner };
  }

  // ---------- pure: colours ----------
  const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lum = (h) => { const c = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, w) => `#${rgb(a).map((v, i) => Math.round(v * (1 - w) + rgb(b)[i] * w).toString(16).padStart(2, '0')).join('')}`;
  function palette(c, dark, over) {
    c = c || {};
    const light = c.light || '#f4f4fb', deep = c.dark || '#14142b', theme = c.theme || '#0000a8';
    const bg = dark ? deep : light;
    const ink = dark ? (contrast(light, deep) > 7 ? light : '#ffffff') : (contrast(deep, light) > 7 ? deep : '#14142b');
    // The big value: the main colour; on a dark card the app's bright link-preview ink when the main colour is too dark to read.
    let accent = [theme, c.ogInk, c.og].find((x) => x && contrast(x, bg) >= 3.2 && contrast(x, bg) <= 19) || theme;
    for (let i = 1; i <= 10 && contrast(accent, bg) < 3.2; i++) accent = mix(theme, dark ? '#ffffff' : '#000000', i * 0.1);
    const band = c.og || theme, bandInk = c.ogInk || (contrast('#ffffff', band) >= 3 ? '#ffffff' : '#14142b');
    return Object.assign({ bg, ink, accent, band, bandInk, muted: mix(ink, bg, 0.35), glow: dark ? mix(theme, '#ffffff', 0.15) : theme }, over || {});
  }

  // ---------- drawing ----------
  const doc = typeof document !== 'undefined' ? document : null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function fontsReady(family) {
    if (!doc || !doc.fonts) return;
    try { await Promise.race([doc.fonts.ready, sleep(1500)]); } catch (e) { /* no font API */ }
    try { await Promise.race([Promise.all(['600', '800', '900'].map((w) => doc.fonts.load(`${w} 48px ${family}`))), sleep(1500)]); } catch (e) { /* a family the browser cannot load: it falls back */ }
  }
  function mascotSvg(o, pose) {
    const m = o.mascot != null ? o.mascot : root.Mascot && root.Mascot.svg ? (p) => root.Mascot.svg(p) : null;
    try {
      if (typeof m === 'function') return String(m(pose) || '');
      if (m && m.outerHTML) return m.outerHTML;
      return m ? String(m) : '';
    } catch (e) { return ''; }
  }
  // The mascot's SVG as an image, dressed for today when the season module is on, with room around it for a hat or a prop.
  async function mascotImage(svgText, size, costume) {
    if (!svgText || !doc) return null;
    const holder = doc.createElement('div');
    holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;height:200px;visibility:hidden;pointer-events:none';
    holder.innerHTML = svgText;
    const svg = holder.querySelector('svg');
    if (!svg) return null;
    doc.body.append(holder);
    try {
      let roomTop = 0;
      if (costume !== false && Kit.season && Kit.season.current && Kit.season.dress) {
        try { Kit.season.dress(svg); roomTop = Kit.season.room(svg) || 0; } catch (e) { /* undressed, then */ }
      }
      const vb = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal : null;
      if (vb) {
        const side = svg.dataset.kitCostume ? 0.14 : 0.02, x = vb.x - vb.width * side, w = vb.width * (1 + 2 * side);
        const y = vb.y - vb.height * (roomTop + 0.02), h = vb.height * (1 + roomTop + 0.04);
        const s = Math.max(w, h);
        svg.setAttribute('viewBox', `${x - (s - w) / 2} ${y - (s - h) / 2} ${s} ${s}`);
      }
      svg.setAttribute('width', String(size));
      svg.setAttribute('height', String(size));
      svg.style.cssText = '';
      if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`;
      const img = new root.Image();
      img.decoding = 'async';
      img.src = src;
      await (img.decode ? img.decode() : new Promise((ok, no) => { img.onload = ok; img.onerror = no; }));
      return img;
    } catch (e) { return null; } finally { holder.remove(); }
  }
  const toBlob = (canvas) => new Promise((ok) => {
    if (canvas.toBlob) canvas.toBlob((b) => ok(b), 'image/png');
    else { const d = canvas.toDataURL('image/png'), bin = atob(d.split(',')[1]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); ok(new Blob([u], { type: 'image/png' })); }
  });
  const isDark = (theme) => {
    if (theme === 'dark' || theme === 'light') return theme === 'dark';
    const set = doc && doc.documentElement.dataset.theme;
    if (set === 'dark' || set === 'light') return set === 'dark';
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  };

  async function card(opts) {
    const o = opts || {};
    const app = Kit.app ? await Kit.app().catch(() => ({})) : {};
    const [W, H] = Array.isArray(o.size) ? o.size.map((x) => Math.round(x)) : SIZES[o.size || 'portrait'] || SIZES.portrait;
    const family = o.font || (doc && doc.body && getComputedStyle(doc.body).fontFamily) || 'system-ui, sans-serif';
    await fontsReady(family);
    const name = txt(o.name) || app.name || (Kit.ctx && Kit.ctx.name) || '';
    const link = o.url || app.url || '';
    const shortUrl = String(link).replace(/^https?:\/\//, '').replace(/\/$/, '');
    const spec = { title: txt(o.title), value: txt(o.value), label: txt(o.label), lines: o.lines || [], name, url: shortUrl };
    const dark = isDark(o.theme);
    const pal = palette(app.colors, dark, o.colors);
    const canvas = doc.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    const font = (size, weight) => `${weight} ${Math.max(1, size).toFixed(1)}px ${family}`;
    const measure = (s, size, weight) => { g.font = font(size, weight); return g.measureText(s).width; };
    const svgText = mascotSvg(o, o.pose || 'cheer');
    spec.mascot = !!svgText;
    let L = layout(measure, spec, W, H);
    const img = L.mascot ? await mascotImage(svgText, L.mascot.w * 2, o.costume) : null;
    if (L.mascot && !img) { spec.mascot = false; L = layout(measure, spec, W, H); } // the mascot could not be drawn: the text takes the room

    // The background: the app's colour, a soft glow of its main colour behind the mascot, a few quiet circles.
    g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
    const cx = W / 2, cy = L.mascot ? L.mascot.y + L.mascot.h / 2 : H * 0.3, r = Math.max(W, H) * 0.42;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    glow.addColorStop(0, `${pal.glow}${dark ? '66' : '38'}`); glow.addColorStop(1, `${pal.glow}00`);
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.fillStyle = `${pal.glow}${dark ? '30' : '14'}`;
    for (const [x, y, s] of [[0.08, 0.1, 0.12], [0.93, 0.18, 0.08], [0.9, 0.62, 0.14], [0.06, 0.7, 0.07]]) { g.beginPath(); g.arc(W * x, H * y, W * s, 0, Math.PI * 2); g.fill(); }
    if (img && L.mascot) {
      // On a dark card the mascot's dark outline disappears: a light halo, as the apps give it (where canvas filters exist).
      if (dark && 'filter' in g) { const r2 = Math.max(2, Math.round(W * 0.003)); g.filter = `drop-shadow(0 0 ${r2}px ${pal.ink}) drop-shadow(0 0 ${r2}px ${pal.ink}99)`; }
      g.drawImage(img, L.mascot.x, L.mascot.y, L.mascot.w, L.mascot.h);
      g.filter = 'none';
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const color = { title: pal.ink, value: pal.accent, label: pal.muted, line: pal.ink };
    for (const b of L.blocks) {
      g.font = font(b.size, b.weight); g.fillStyle = color[b.kind];
      for (const l of b.lines) g.fillText(l.text, l.x, l.y);
    }
    g.fillStyle = pal.band; g.fillRect(0, L.band.y, W, L.band.h);
    g.fillStyle = pal.bandInk;
    g.font = font(L.band.name.size, 800); g.fillText(L.band.name.text, W / 2, L.band.name.y);
    if (L.band.url.text) { g.font = font(L.band.url.size, 600); g.fillText(L.band.url.text, W / 2, L.band.url.y); }

    const blob = await toBlob(canvas);
    const id = app.id || (Kit.ctx && Kit.ctx.id) || 'rvlabs';
    const fileName = o.file || `${id}-share.png`;
    let file = null;
    try { file = new root.File([blob], fileName, { type: 'image/png' }); } catch (e) { /* an old browser: no File constructor */ }
    const head = [spec.title, [spec.value, spec.label].filter(Boolean).join(' ')].filter(Boolean).join(': ');
    const text = txt(o.text) || [head, ...spec.lines.map(txt).filter(Boolean), link ? t('shPlay', { name, url: link }) : ''].filter(Boolean).join('\n');
    return { blob, file, url: URL.createObjectURL(blob), width: W, height: H, text, title: spec.title || name, name: fileName, link, layout: L, canvas };
  }

  // ---------- sending ----------
  async function copy(text) {
    try { if (root.navigator.clipboard && root.navigator.clipboard.writeText) { await root.navigator.clipboard.writeText(text); return true; } } catch (e) { /* not allowed: the old way */ }
    try {
      const ta = Object.assign(doc.createElement('textarea'), { value: text });
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      doc.body.append(ta); ta.select();
      const ok = doc.execCommand && doc.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }
  async function save(c) {
    const a = Object.assign(doc.createElement('a'), { href: c.url, download: c.name });
    a.style.display = 'none';
    doc.body.append(a); a.click(); a.remove();
    c.copied = c.text ? await copy(c.text) : false;
    return 'saved';
  }
  async function send(c) {
    const nav = root.navigator || {};
    try {
      if (c.file && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [c.file] })) {
        await nav.share({ files: [c.file], title: c.title, text: c.text });
        return 'shared';
      }
      if (typeof nav.share === 'function') {
        await nav.share({ title: c.title, text: c.text, url: c.link || undefined });
        return 'text';
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      return 'failed';
    }
    return save(c);
  }

  // ---------- the preview sheet ----------
  async function open(x) {
    const sheet = Kit.sheet.open({ title: t('shTitle'), className: 'kit-share', body: `<p class="kit-sh-hint">${Kit.esc(t('shHint'))}</p>
      <div class="kit-sh-frame"><p class="kit-sh-wait">${Kit.esc(t('shWait'))}</p></div>
      <div class="kit-row kit-sh-actions">
        ${root.navigator && typeof root.navigator.share === 'function' ? `<button type="button" class="btn kit-btn kit-sh-share" disabled>${Kit.esc(t('shShare'))}</button>` : ''}
        <button type="button" class="btn kit-btn kit-sh-save" disabled>${Kit.esc(t('shSave'))}</button>
      </div>
      <p class="kit-sh-msg" role="status" hidden></p>` });
    const box = sheet.body, msg = box.querySelector('.kit-sh-msg');
    const say = (k) => { msg.textContent = k ? t(k) : ''; msg.hidden = !k; };
    const c = x && x.blob ? x : await card(x);
    const frame = box.querySelector('.kit-sh-frame');
    frame.innerHTML = `<img class="kit-sh-img" src="${c.url}" width="${c.width}" height="${c.height}" alt="${Kit.esc(t('shAlt'))}">`;
    const shareBtn = box.querySelector('.kit-sh-share'), saveBtn = box.querySelector('.kit-sh-save');
    if (shareBtn) {
      shareBtn.disabled = false;
      shareBtn.addEventListener('click', async () => {
        const how = await send(c);
        say({ shared: '', cancelled: '', text: 'shText', saved: c.copied ? 'shSaved' : 'shSavedOnly', failed: 'shFail' }[how]);
        if (how === 'shared') sheet.close();
      });
    }
    saveBtn.disabled = false;
    saveBtn.addEventListener('click', async () => { await save(c); say(c.copied ? 'shSaved' : 'shSavedOnly'); });
    return { sheet, card: c };
  }

  Kit.share = { card, open, send, save, copy, wrap, layout, palette, contrast, SIZES };
  if (typeof module === 'object' && module.exports) module.exports = Kit.share;
})(typeof self !== 'undefined' ? self : this);
