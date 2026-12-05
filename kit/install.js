/* RV Labs kit: install the app on the phone.
 *   Kit.install.can()          true when the browser offers its own install prompt (Chrome, Edge, Samsung on Android and desktop)
 *   Kit.install.prompt()       shows that prompt → Promise<true when accepted>
 *   Kit.install.standalone()   true when the app already runs installed
 *   Kit.install.isIOS()        iPhone or iPad (iPadOS says Mac): every browser there installs from the Share menu
 *   Kit.install.help()         how to install by hand, for this phone: the iPhone steps on iPhone and iPad, the browser-menu steps elsewhere
 *   Kit.install.onChange(fn)   fn(can) when the prompt becomes available or goes (installed)
 *   Kit.install.button(el, { className = 'btn small ghost', icon = '📲' })   fills el with the install button and its help line:
 *       the button prompts when it can, otherwise it shows the help. Nothing at all when the app is already installed.
 *       Returns { render() } (call it after a language change).
 * Strings (override with Kit.strings): install, installIOS, installOther.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  Object.assign((Kit.STR = Kit.STR || {}), {
    install: { es: 'Instala la app', ca: 'Instal·la l’app', en: 'Install the app' },
    installIOS: { es: 'En iPhone: Compartir y luego «Añadir a pantalla de inicio».', ca: 'A l’iPhone: Comparteix i després «Afegeix a la pantalla d’inici».', en: 'On iPhone: Share, then “Add to Home Screen”.' },
    installOther: { es: 'Abre el menú del navegador (⋮) y elige «Instalar aplicación».', ca: 'Obre el menú del navegador (⋮) i tria «Instal·la l’aplicació».', en: 'Open the browser menu (⋮) and choose “Install app”.' },
  });

  let event = null;
  let listeners = [];
  const tell = () => listeners.forEach((fn) => fn(!!event));
  const buttons = []; // the elements button() filled; a footer drawn again leaves its old one behind
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); event = e; tell(); });
  addEventListener('appinstalled', () => { event = null; tell(); });

  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  Kit.install = {
    can: () => !!event,
    standalone,
    isIOS,
    help: () => Kit.t(isIOS() ? 'installIOS' : 'installOther'),
    onChange(fn) { listeners.push(fn); },
    async prompt() {
      if (!event) return false;
      const e = event;
      e.prompt();
      const { outcome } = await e.userChoice;
      event = null; tell();
      return outcome === 'accepted';
    },
    button(el, { className = 'btn small ghost', icon = '📲' } = {}) {
      if (el._kitInstall) { el._kitInstall.render(); return el._kitInstall; }
      function render() {
        if (standalone()) { el.innerHTML = ''; return; }
        const open = !!el.querySelector('.kit-install-help:not([hidden])');
        el.innerHTML = `<button type="button" class="${Kit.esc(className)} kit-install" id="installBtn">${icon ? `${icon} ` : ''}${Kit.esc(Kit.t('install'))}</button>
          <p class="install-help kit-install-help" id="installHelp"${open ? '' : ' hidden'}>${Kit.esc(Kit.install.help())}</p>`;
        el.querySelector('.kit-install').addEventListener('click', async () => {
          if (Kit.install.can()) { await Kit.install.prompt(); render(); return; }
          const help = el.querySelector('.kit-install-help');
          help.hidden = !help.hidden;
        });
      }
      for (let i = buttons.length - 1; i >= 0; i--) if (!buttons[i].el.isConnected) { listeners = listeners.filter((f) => f !== buttons[i].render); buttons.splice(i, 1); }
      buttons.push({ el, render });
      listeners.push(render);
      render();
      return (el._kitInstall = { render });
    },
  };
})(typeof self !== 'undefined' ? self : this);
