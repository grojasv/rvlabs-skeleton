/* RV Labs kit: backup and restore. Everything lives only on the phone, so the player can keep a copy in a file.
 *   Kit.backup.start({ id, name, version, prefix, keys, skip, describe, more = true, accept, collect, beforeRestore, restore, icons, counts })
 *       Defaults come from Kit.ctx and app.json (id, name, prefix, backup.keys, backup.skip). keys: only these keys (without the prefix);
 *       default every key under the prefix. skip: keys never saved nor replaced (default: backupAt, the kit's own note).
 *       describe(data, file) → [lines]: what a file holds, in the player's words ("12 ratings"), shown before an import.
 *       more: adds the "Your data" section to the More sheet (Kit.more, from kit/footer.js).
 *     A file that is not a backup but the app's own (a shared journal, a level pack):
 *       accept(file, parsed, { box, close })   async; sees every chosen file first. parsed: its JSON, or null when it is not JSON.
 *                  Return a truthy value: the app took it over, the kit stops (close() closes the sheet the section is in).
 *                  Return nothing (or false): the kit goes on as usual. If it throws, the kit stops and shows bkBadShape.
 *     Data that does not live in localStorage (IndexedDB, the Cache API, a file of the app's):
 *       collect()                  async; whatever it returns (JSON) goes in the file as `extra`. Awaited before the file is written.
 *       beforeRestore(file)        async; awaited after the player says yes and before anything is written. false cancels.
 *       restore(extra, file)       async; puts `extra` back. Awaited before localStorage is written and the app reloads.
 *       If either throws, nothing in localStorage changes, the player reads bkFail and the app does not reload. An older file
 *       has no `extra`: restore gets undefined and decides. If collect throws, no file is written and the player reads bkExportFail.
 *     The look:
 *       icons    { export: '💾', import: '📂' }: the icons on the two buttons ('' for none)
 *       counts   the line that says what the copy replaces: false leaves it out, a function (incoming, current, file) => text
 *                writes it. Default: bkCounts (bkCountsEmpty when the phone has nothing yet), in plain words.
 *   Kit.backup.open()               the same section in its own sheet (for an app with its own settings screen)
 *   Kit.backup.section(el)          draws the section into any element of the app's
 *   Kit.backup.exportFile()         writes the file: the share sheet on a phone that can share files, a download elsewhere
 *   Kit.backup.importFile(file, box, { accept })   reads a file, lets accept() take it over, checks it, shows what it will
 *                                   replace, asks, restores and reloads. { accept: false } skips the hook.
 * The file: { rvlabs: 'backup', app, kit, version, date, prefix, data: { key: value }, raw: { key: 'string' }, extra }. `data` holds the JSON
 * values; `raw` the few values an older app saved as plain strings, so a restore writes back exactly what was there.
 * A file from another app is never imported. An older file in the same shape ({ app, data }, with `at` for the date) is accepted too.
 * Pure part, for tests (storage is anything shaped like localStorage):
 *   Kit.backup.pack(storage, { id, prefix, keys, skip, kit, version, date }) → the file's object
 *   Kit.backup.check(obj, { id }) → { ok, error: 'shape' | 'app', app, count }
 *   Kit.backup.plan(storage, obj, { prefix, keys, skip }) → { remove: [full keys], write: [[full key, raw string]], current, incoming }
 *   Kit.backup.restore(storage, obj, opts) → the plan it carried out
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    bkTitle: { es: 'Tus datos', ca: 'Les teves dades', en: 'Your data' },
    bkHint: { es: 'Todo se guarda solo en este teléfono. Guarda una copia en un archivo de vez en cuando, o para pasarla a otro teléfono.', ca: 'Tot es desa només en aquest telèfon. Desa’n una còpia en un fitxer de tant en tant, o per passar-la a un altre telèfon.', en: 'Everything is saved only on this phone. Keep a copy in a file now and then, or to move it to another phone.' },
    bkExport: { es: 'Exportar mis datos', ca: 'Exporta les meves dades', en: 'Export my data' },
    bkImport: { es: 'Importar', ca: 'Importa', en: 'Import' },
    bkLast: { es: 'Última copia: {d}', ca: 'Última còpia: {d}', en: 'Last copy: {d}' },
    bkNever: { es: 'Aún no has guardado ninguna copia.', ca: 'Encara no has desat cap còpia.', en: 'You have not saved a copy yet.' },
    bkDone: { es: 'Copia guardada.', ca: 'Còpia desada.', en: 'Copy saved.' },
    bkBadShape: { es: 'Ese archivo no es una copia de {name}.', ca: 'Aquest fitxer no és una còpia de {name}.', en: 'That file is not a {name} copy.' },
    bkBadApp: { es: 'Esa copia es de otra app ({app}). Aquí solo entran copias de {name}.', ca: 'Aquesta còpia és d’una altra app ({app}). Aquí només hi entren còpies de {name}.', en: 'That copy is from another app ({app}). Only {name} copies go in here.' },
    bkAsk: { es: '¿Cambiar los datos de este teléfono por los de la copia?', ca: 'Vols canviar les dades d’aquest telèfon per les de la còpia?', en: 'Replace the data on this phone with the copy?' },
    bkFrom: { es: 'Copia del {d}, versión {v}', ca: 'Còpia del {d}, versió {v}', en: 'Copy from {d}, version {v}' },
    bkFromV: { es: 'Copia de la versión {v}', ca: 'Còpia de la versió {v}', en: 'Copy from version {v}' },
    bkCounts: { es: 'Lo que tienes ahora en este teléfono se borra y se queda lo de la copia.', ca: 'El que tens ara en aquest telèfon s’esborra i es queda el de la còpia.', en: 'What is on this phone now is wiped and the copy takes its place.' },
    bkCountsEmpty: { es: 'Este teléfono aún no tiene nada guardado: se queda lo de la copia.', ca: 'Aquest telèfon encara no té res desat: es queda el de la còpia.', en: 'Nothing is saved on this phone yet: the copy goes in as it is.' },
    bkExportFail: { es: 'No se ha podido guardar la copia. Prueba otra vez.', ca: 'No s’ha pogut desar la còpia. Torna-ho a provar.', en: 'The copy could not be saved. Try again.' },
    bkFail: { es: 'No se ha podido recuperar la copia. Tus datos siguen como estaban.', ca: 'No s’ha pogut recuperar la còpia. Les teves dades continuen com estaven.', en: 'The copy could not be restored. Your data is as it was.' },
    bkReplace: { es: 'Sí, cambiar mis datos', ca: 'Sí, canvia les meves dades', en: 'Yes, replace my data' },
    cancel: { es: 'Cancelar', ca: 'Cancel·la', en: 'Cancel' },
  });

  const COUNTS = Kit.STR.bkCounts; // an app that rewords bkCounts (Kit.strings) keeps its line, also on an empty phone
  const FORMAT = 'backup';
  const KEY_RE = /^[\w.@:-]{1,120}$/;

  // ---------- the pure part ----------
  function list(storage, prefix) {
    const out = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(`${prefix}.`)) out.push(k.slice(prefix.length + 1)); }
    return out.sort();
  }
  const inScope = (k, { keys, skip = ['backupAt'] } = {}) => (!keys || keys.includes(k)) && !skip.includes(k);

  function pack(storage, { id, prefix, keys, skip, kit = Kit.VERSION, version = '', date = new Date().toISOString() } = {}) {
    const data = {}, raw = {};
    for (const k of list(storage, prefix)) {
      if (!inScope(k, { keys, skip })) continue;
      const v = storage.getItem(`${prefix}.${k}`);
      if (v == null) continue;
      try { data[k] = JSON.parse(v); } catch (e) { raw[k] = v; }
    }
    const out = { rvlabs: FORMAT, app: id, kit, version, date, prefix, data };
    if (Object.keys(raw).length) out.raw = raw;
    return out;
  }

  function check(obj, { id } = {}) {
    const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
    if (!isObj(obj) || typeof obj.app !== 'string' || !isObj(obj.data) || (obj.raw != null && !isObj(obj.raw))) return { ok: false, error: 'shape' };
    if (obj.app !== id) return { ok: false, error: 'app', app: obj.app };
    const keys = [...Object.keys(obj.data), ...Object.keys(obj.raw || {})];
    if (keys.some((k) => !KEY_RE.test(k))) return { ok: false, error: 'shape' };
    if (Object.values(obj.raw || {}).some((v) => typeof v !== 'string')) return { ok: false, error: 'shape' };
    return { ok: true, app: obj.app, count: new Set(keys).size };
  }

  function plan(storage, obj, { prefix, keys, skip } = {}) {
    const scope = { keys, skip };
    const now = list(storage, prefix).filter((k) => inScope(k, scope));
    const write = [];
    for (const [k, v] of Object.entries(obj.data || {})) if (inScope(k, scope)) write.push([`${prefix}.${k}`, JSON.stringify(v)]);
    for (const [k, v] of Object.entries(obj.raw || {})) if (inScope(k, scope)) write.push([`${prefix}.${k}`, v]);
    const incoming = new Set(write.map(([k]) => k));
    return { remove: now.map((k) => `${prefix}.${k}`).filter((k) => !incoming.has(k)), write, current: now.length, incoming: incoming.size };
  }

  function restore(storage, obj, opts) {
    const p = plan(storage, obj, opts);
    for (const k of p.remove) storage.removeItem(k);
    for (const [k, v] of p.write) storage.setItem(k, v);
    return p;
  }

  // ---------- the app's side ----------
  let opts = null;
  const o = () => {
    const c = Kit.ctx || {}, j = (c.json && c.json.backup) || {};
    const x = Object.assign({ id: c.id, name: c.name, version: c.version, prefix: c.prefix || c.id, keys: j.keys || null, skip: j.skip || ['backupAt'] }, opts || {});
    if (!x.skip.includes('backupAt')) x.skip = [...x.skip, 'backupAt'];
    return x;
  };
  const esc = (s) => Kit.esc(s);
  const day = (iso) => { try { return new Intl.DateTimeFormat(Kit.locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)); } catch (e) { return String(iso).slice(0, 10); } };
  const say = (text) => (Kit.ctx.say ? Kit.ctx.say(text) : Kit.toast(text));
  const play = (n) => root.Sound?.play?.(n);

  async function exportFile() {
    const x = o();
    const obj = pack(localStorage, { id: x.id, prefix: x.prefix, keys: x.keys, skip: x.skip, version: x.version });
    if (typeof x.collect === 'function') {
      const extra = await x.collect();
      if (extra !== undefined) obj.extra = extra;
    }
    const name = `${x.id}-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    let shared = false;
    try {
      const file = new File([blob], name, { type: 'application/json' });
      const phone = matchMedia('(pointer: coarse)').matches;
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); shared = true; }
    } catch (e) {
      if (e && e.name === 'AbortError') return false; // the player closed the share sheet: nothing saved
    }
    if (!shared) {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    Kit.store(x.prefix).set('backupAt', new Date().toISOString());
    return true;
  }

  // Reads a file and, when it belongs here, shows what it will replace in `box` (or a sheet), then restores on "yes".
  // { accept: false } skips the app's accept hook (an app that calls importFile from inside it, say).
  async function importFile(file, box, { accept = true } = {}) {
    const x = o();
    const fail = (msg) => {
      play('oops');
      const m = box && box.querySelector('.kit-bk-msg');
      if (m) { m.textContent = msg; m.hidden = false; } else Kit.toast(msg);
    };
    let obj = null;
    try { obj = JSON.parse(await file.text()); } catch (e) { /* not JSON */ }
    if (accept && typeof x.accept === 'function') {
      const close = () => { const d = box && box.closest && box.closest('dialog'); if (d && d.open) d.close(); };
      let took;
      try { took = await x.accept(file, obj, { box: box || null, close }); } catch (e) {
        fail(Kit.t('bkBadShape', { name: x.name }));
        return { ok: false, error: 'accept', cause: e };
      }
      if (took) return { ok: true, handled: took };
    }
    const c = check(obj, { id: x.id });
    if (!c.ok) {
      fail(c.error === 'app' ? Kit.t('bkBadApp', { app: c.app, name: x.name }) : Kit.t('bkBadShape', { name: x.name }));
      return { ok: false, error: c.error };
    }
    const p = plan(localStorage, obj, x);
    const lines = (x.describe ? [].concat(x.describe(Object.assign({}, obj.data), obj) || []) : []).filter(Boolean);
    const counts = x.counts === false ? '' : typeof x.counts === 'function' ? x.counts(p.incoming, p.current, obj) : Kit.t(p.current || Kit.STR.bkCounts !== COUNTS ? 'bkCounts' : 'bkCountsEmpty', { n: p.incoming, m: p.current });
    const confirm = document.createElement('div');
    confirm.className = 'kit-bk-confirm';
    confirm.innerHTML = `<p class="kit-bk-ask"><b>${esc(Kit.t('bkAsk'))}</b></p>
      <ul class="kit-bk-facts"><li>${esc(obj.date || obj.at ? Kit.t('bkFrom', { d: day(obj.date || obj.at), v: obj.version || '?' }) : Kit.t('bkFromV', { v: obj.version || '?' }))}</li>
      ${lines.map((l) => `<li>${esc(l)}</li>`).join('')}${counts ? `<li class="kit-bk-counts">${esc(counts)}</li>` : ''}</ul>
      <p class="kit-bk-fail" role="alert" hidden></p>
      <div class="kit-row"><button type="button" class="btn small kit-btn kit-danger kit-bk-yes">${esc(Kit.t('bkReplace'))}</button>
      <button type="button" class="btn small ghost kit-btn kit-bk-no">${esc(Kit.t('cancel'))}</button></div>`;
    const host = box || Kit.sheet.open({ title: Kit.t('bkTitle'), className: 'kit-backup' }).body;
    host.querySelector('.kit-bk-main')?.setAttribute('hidden', '');
    host.append(confirm);
    return new Promise((resolve) => {
      confirm.querySelector('.kit-bk-no').addEventListener('click', () => {
        confirm.remove(); host.querySelector('.kit-bk-main')?.removeAttribute('hidden'); resolve({ ok: false, error: 'cancel' });
      });
      const yes = confirm.querySelector('.kit-bk-yes');
      yes.addEventListener('click', async () => {
        if (yes.disabled) return;
        yes.disabled = true;
        try {
          // The app's own steps first: if one fails, localStorage is still as it was.
          if (typeof x.beforeRestore === 'function' && (await x.beforeRestore(obj)) === false) {
            confirm.remove(); host.querySelector('.kit-bk-main')?.removeAttribute('hidden'); resolve({ ok: false, error: 'cancel' });
            return;
          }
          if (typeof x.restore === 'function') await x.restore(obj.extra, obj);
        } catch (e) {
          play('oops');
          const msg = confirm.querySelector('.kit-bk-fail');
          msg.textContent = Kit.t('bkFail'); msg.hidden = false;
          yes.disabled = false;
          resolve({ ok: false, error: 'restore', cause: e });
          return;
        }
        restore(localStorage, obj, x);
        Kit.store(x.prefix).set('backupAt', new Date().toISOString()); // the file just read is a copy
        resolve({ ok: true });
        location.reload();
      });
    });
  }

  function section(el) {
    const x = o();
    const at = Kit.store(x.prefix).get('backupAt');
    const icons = Object.assign({ export: '💾', import: '📂' }, x.icons || {});
    const ic = (k) => (icons[k] ? `${esc(icons[k])} ` : '');
    el.innerHTML = `<div class="kit-bk-main"><p class="kit-bk-hint">${esc(Kit.t('bkHint'))}</p>
      <p class="kit-bk-last"><b>${esc(at ? Kit.t('bkLast', { d: day(at) }) : Kit.t('bkNever'))}</b></p>
      <div class="kit-row"><button type="button" class="btn small kit-btn kit-bk-export">${ic('export')}${esc(Kit.t('bkExport'))}</button>
      <label class="btn small ghost kit-btn kit-bk-import">${ic('import')}${esc(Kit.t('bkImport'))}<input type="file" accept="application/json,.json" hidden></label></div>
      <p class="kit-bk-msg" role="alert" hidden></p></div>`;
    el.querySelector('.kit-bk-export').addEventListener('click', async () => {
      play('pop');
      let ok = false;
      try { ok = await exportFile(); } catch (e) {
        const m = el.querySelector('.kit-bk-msg'); m.textContent = Kit.t('bkExportFail'); m.hidden = false;
        return;
      }
      if (ok) { section(el); say(Kit.t('bkDone')); }
    });
    el.querySelector('input[type=file]').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) importFile(file, el);
    });
  }

  function start(o2 = {}) {
    opts = Object.assign({}, opts, o2);
    const more = opts.more !== false;
    const add = () => { if (more && Kit.more) Kit.more.add({ id: 'backup', order: 10, title: 'bkTitle', render: (box) => section(box) }); };
    add();
    return Kit.app ? Kit.app().then(() => o()) : Promise.resolve(o());
  }

  Kit.backup = { start, open: () => { const sh = Kit.sheet.open({ title: Kit.t('bkTitle'), className: 'kit-backup' }); section(sh.body); return sh; }, section, exportFile, importFile, pack, check, plan, restore };
  if (typeof module === 'object' && module.exports) module.exports = Kit.backup;
})(typeof self !== 'undefined' ? self : this);
