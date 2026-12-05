// The example feature: the Lab. Pick two elements, mix them, discover what comes out.
// It shows every way a screen plugs into the core, so a new app can copy the pattern and then delete this file
// (with mix.js and data/mixes.json): a route, a tab, actions, a hub card, data from data/, something saved in
// localStorage, a mascot line, a sound (moments only: success, error, the win), an effect and a share card (kit/share.js).
(() => {
  const { T, t, esc, $, view, store, routes, acts, tabs, homeCards, data, say } = App;

  Object.assign(T, {
    tabLab: { es: 'Laboratorio', ca: 'Laboratori', en: 'Lab' },
    labTitle: { es: 'El laboratorio', ca: 'El laboratori', en: 'The lab' },
    labHint: { es: 'Elige dos elementos y pulsa Mezclar.', ca: 'Tria dos elements i prem Barreja.', en: 'Pick two elements and press Mix.' },
    mixBtn: { es: 'Mezclar', ca: 'Barreja', en: 'Mix' },
    found: { es: 'Descubiertos: {n} de {total}', ca: 'Descoberts: {n} de {total}', en: 'Discovered: {n} of {total}' },
    goLab: { es: 'Ir al laboratorio', ca: 'Ves al laboratori', en: 'Go to the lab' },
    slot: { es: 'Hueco {n}: {x}', ca: 'Espai {n}: {x}', en: 'Slot {n}: {x}' },
    empty: { es: 'vacío', ca: 'buit', en: 'empty' },
    unknown: { es: 'Sin descubrir', ca: 'Per descobrir', en: 'Not found yet' },
    restart: { es: 'Empezar de nuevo', ca: 'Torna a començar', en: 'Start again' },
    share: { es: 'Compartir', ca: 'Comparteix', en: 'Share' },
    shareTitle: { es: 'Mi laboratorio con Pip', ca: 'El meu laboratori amb en Pip', en: 'My lab with Pip' },
    shareLabel: { es: 'descubrimientos', ca: 'descobriments', en: 'discoveries' },
    shareAll: { es: '¡Lo he descubierto todo!', ca: 'Ho he descobert tot!', en: 'I found everything!' },
    soundsLink: { es: 'Los sonidos de Pip', ca: 'Els sons d’en Pip', en: 'Pip’s sounds' },
    soundsTitle: { es: 'Los sonidos de Pip', ca: 'Els sons d’en Pip', en: 'Pip’s sounds' },
    soundsHint: { es: 'Toca cada uno para oírlo. En la app solo suenan en los momentos: al tocar a Pip, al acertar, al fallar y al ganar.', ca: 'Toca’ls per sentir-los. A l’app només sonen en els moments: en tocar en Pip, en encertar, en fallar i en guanyar.', en: 'Tap each one to hear it. In the app they only play at moments: tapping Pip, getting it right, getting it wrong and winning.' },
    soundsMuted: { es: 'El sonido está apagado: actívalo arriba.', ca: 'El so està apagat: activa’l a dalt.', en: 'Sound is off: switch it on at the top.' },
  });

  App.need('mixes', { elements: {}, results: [] });
  // Your data (kit/backup.js): what a backup file holds, in the player's words, shown before an import replaces it.
  Kit.backup.start({ describe: (saved) => [t('found', Mix.progress(saved.found, data.mixes))] });
  tabs.push({ id: 'lab', hash: '#/lab', icon: '🧪', label: 'tabLab' });

  const found = () => store.get('found', []);
  const progress = () => Mix.progress(found(), data.mixes);
  let pick = []; // the two chosen elements, kept only while the app is open
  let last = null; // the last result shown

  homeCards.push(() => {
    const p = progress();
    return `<a class="card lab-card" href="#/lab">
      <span class="lab-card-icon" aria-hidden="true">🧪</span>
      <span><b>${esc(t('labTitle'))}</b><small>${esc(t('found', p))}</small><span class="meter"><i style="width:${p.total ? (100 * p.n) / p.total : 0}%"></i></span></span>
      <span class="btn small">${esc(t('goLab'))}</span></a>`;
  });

  function slot(i) {
    const el = data.mixes.elements[pick[i]];
    return `<button type="button" class="slot${el ? ' full' : ''}" data-act="unpick" data-i="${i}" aria-label="${esc(t('slot', { n: i + 1, x: el ? t(el.name) : t('empty') }))}"
      ${el ? `style="--c:${el.color}"` : ''}>${el ? `<span>${el.emoji}</span><small>${esc(t(el.name))}</small>` : '<span class="q">?</span>'}</button>`;
  }
  function render() {
    const { elements, results } = data.mixes, have = found(), p = progress();
    const a = elements[pick[0]], b = elements[pick[1]];
    const color = a && b ? Mix.blend(a.color, b.color) : a ? a.color : 'transparent';
    view.innerHTML = `
      <h1 class="title">${esc(t('labTitle'))}</h1>
      <p class="muted">${esc(t('labHint'))}</p>
      <section class="bench card">
        ${slot(0)}<span class="plus" aria-hidden="true">+</span>${slot(1)}
        <span class="beaker" id="beaker" style="--mix:${color}" aria-hidden="true"><i></i></span>
      </section>
      <div class="elements">${Object.entries(elements).map(([id, el]) => `<button type="button" class="element" data-act="pick" data-id="${id}" style="--c:${el.color}">
        <span>${el.emoji}</span>${esc(t(el.name))}</button>`).join('')}</div>
      <button type="button" class="btn block big" id="mixBtn" data-act="mix" ${pick.length < 2 ? 'disabled' : ''}>⚗️ ${esc(t('mixBtn'))}</button>
      ${last ? `<p class="result card" id="result"><span aria-hidden="true">${last.emoji}</span> ${esc(t(last.name))}</p>` : ''}
      <h2 class="sec">${esc(t('found', p))}</h2>
      <ul class="found">${results.map((r) => (have.includes(r.id)
        ? `<li class="on"><span aria-hidden="true">${r.emoji}</span>${esc(t(r.name))}</li>`
        : `<li><span aria-hidden="true">?</span>${esc(t('unknown'))}</li>`)).join('')}</ul>
      ${have.length ? `<p class="center lab-actions"><button type="button" class="btn small share-btn" data-act="share">📤 ${esc(t('share'))}</button>
        <button type="button" class="link" data-act="restart">${esc(t('restart'))}</button></p>` : ''}
      <p class="center"><a class="link" href="#/sounds">🔊 ${esc(t('soundsLink'))}</a></p>`;
  }
  routes.lab = { render, tab: 'lab' };

  // Every sound of the palette (kit/sound.js) on a page of its own, to hear them: Pip's jingle and the shared sounds in his timbre.
  const SOUNDS = [['jingle', '🎵'], ['success', '✅'], ['error', '❌'], ['win', '🏆'], ['notice', '🔔'], ['pop', '🫧']];
  routes.sounds = { tab: 'lab', render() {
    view.innerHTML = `<h1 class="title">${esc(t('soundsTitle'))}</h1>
      <p class="muted">${esc(t('soundsHint'))}</p>
      ${window.Sound?.muted ? `<p class="card sounds-muted">${esc(t('soundsMuted'))}</p>` : ''}
      <div class="sounds">${SOUNDS.map(([n, e]) => `<button type="button" class="btn sound-btn" data-act="hear" data-name="${n}"><span aria-hidden="true">${e}</span> ${n}</button>`).join('')}</div>`;
  } };
  acts.hear = (el) => window.Sound?.play(el.dataset.name, { again: true });

  acts.pick = (el) => { // ordinary taps stay silent: sounds are for moments
    pick = pick.length >= 2 ? [el.dataset.id] : [...pick, el.dataset.id];
    last = null;
    render();
  };
  acts.unpick = (el) => {
    if (!pick[+el.dataset.i]) return;
    pick = pick.filter((_, i) => i !== +el.dataset.i);
    render();
  };
  acts.mix = () => {
    const r = Mix.find(data.mixes, pick[0], pick[1]);
    if (!r) { window.Sound?.play('error'); return; }
    const { found: next, fresh } = Mix.record(found(), r.id);
    store.set('found', next);
    last = r; pick = [];
    App.busy(true); // an update waits until the celebration is over
    render();
    const p = progress();
    window.Sound?.play(fresh && p.n === p.total ? 'win' : fresh ? 'success' : 'notice'); // the win ends on Pip's jingle
    say(fresh && p.n === p.total ? 'all' : fresh ? 'discover' : 'again', { name: t(r.name) }, { pose: fresh ? 'cheer' : 'think' });
    if (fresh) App.fx?.burst($('result'));
    setTimeout(() => App.busy(false), 1200);
  };
  // The share card (kit/share.js): Pip, the score and the newest finds, in the app's colours, with its address at the bottom.
  // Kit.share.open draws it in a preview sheet first; its Share button then sends it from the player's own tap.
  acts.share = () => {
    const { results } = data.mixes, have = found(), p = progress();
    const newest = have.slice(-3).reverse().map((id) => results.find((r) => r.id === id)).filter(Boolean);
    Kit.share.open({
      title: t('shareTitle'), value: `${p.n}/${p.total}`, label: t('shareLabel'),
      lines: p.n === p.total ? [t('shareAll')] : newest.map((r) => `${r.emoji} ${t(r.name)}`),
      pose: 'cheer',
    });
  };
  acts.restart = () => {
    store.del('found');
    pick = []; last = null;
    render();
    say('lab', null, { pose: 'idle' });
  };
})();
