// RV Labs Skeleton: effects. The intro, the mascot's small life (eyes that follow a tap, a blink), and bursts of
// bubbles and stars for good moments. All optional: nothing here changes data, and everything is skipped with
// prefers-reduced-motion (style.css also switches every animation off).
(() => {
  const { t, esc, T, calm } = App;
  const play = (n) => window.Sound?.play(n);

  Object.assign(T, {
    skip: { es: 'Toca para entrar', ca: 'Toca per entrar', en: 'Tap to enter' },
  });

  // ---------- intro: once per app open, hub only, about 2 s ----------
  // The <head> script already decided (it adds .intro to <html>, which hides the app). Pip drops in with a splash,
  // the name pops in letter by letter, then the hub rises into place. A tap anywhere skips it.
  function intro() {
    const root = document.documentElement;
    if (!root.classList.contains('intro')) return;
    let k = 0;
    // Each word stays whole (a nowrap box), so a long name wraps between words, never inside one.
    const letters = (text) => text.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span style="--i:${k++}">${esc(c)}</span>`).join('')}</span>`).join(' ');
    const words = App.NAME.split(' '), last = words.pop(); // the last word stands out, as in the brand
    const el = Object.assign(document.createElement('div'), { id: 'intro', className: 'intro-layer' });
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="intro-stage">
        <div class="intro-mascot">${App.mascot('cheer')}</div>
        <p class="intro-name">${letters(words.join(' '))} <b>${letters(last)}</b></p>
        <p class="intro-skip">${esc(t('skip'))}</p>
      </div>
      ${Array.from({ length: 9 }, (_, i) => `<i class="intro-bubble" style="--x:${8 + i * 10.5}%;--d:${(0.15 + (i % 4) * 0.12).toFixed(2)}s;--s:${10 + (i % 3) * 7}px"></i>`).join('')}`;
    document.body.append(el);
    let gone = false;
    const leave = (fast) => {
      if (gone) return; gone = true;
      el.classList.add(fast ? 'skip' : 'out');
      root.classList.remove('intro');
      document.body.classList.add('hub-in');
      setTimeout(() => el.remove(), fast ? 160 : 360);
      setTimeout(() => document.body.classList.remove('hub-in'), 900);
    };
    el.addEventListener('pointerdown', () => { play('pop'); leave(true); });
    setTimeout(leave, 2000);
  }

  // ---------- bubbles and stars that burst from an element (a discovery, a reward) ----------
  function burst(from, { n = 14, colors = ['var(--cyan)', 'var(--yellow)', 'var(--pink)', '#fff'] } = {}) {
    if (calm() || !from) return;
    const box = from.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    for (let i = 0; i < n; i++) {
      const d = Object.assign(document.createElement('i'), { className: i % 4 ? 'fx-bubble' : 'fx-star' });
      d.style.left = `${x}px`; d.style.top = `${y}px`; d.style.setProperty('--c', colors[i % colors.length]);
      document.body.append(d);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, r = 60 + Math.random() * 70;
      d.animate([
        { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * r - 30).toFixed(0)}px)) scale(1)`, opacity: 0 },
      ], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => d.remove();
    }
  }

  // ---------- the mascot's life: the eyes follow a tap on the hub ----------
  let lookTimer = 0;
  document.addEventListener('pointerdown', (e) => {
    const g = document.querySelector('#heroMascot .mascot-pupils'); if (!g || calm()) return;
    const r = g.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1;
    g.style.transform = `translate(${((dx / d) * 4).toFixed(1)}px, ${((dy / d) * 3).toFixed(1)}px)`;
    clearTimeout(lookTimer);
    lookTimer = setTimeout(() => { g.style.transform = ''; }, 1500);
  });

  App.fx = { burst, intro };
  intro();
})();
