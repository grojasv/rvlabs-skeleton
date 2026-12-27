/* RV Labs kit: the service worker and the update flow.
 *   Kit.update.start({ sw = 'sw.js', isBusy })   registers <app root>/sw.js (right from any page depth) and watches for new versions
 *   Kit.update.busy(on, who = 'app')              say the app is in the middle of something; `who` names the holder (several can hold at once)
 *   Kit.update.isBusy()                           true while any holder holds, or the app's own isBusy() says so
 *   Kit.update.apply()                            call when the app's own busy state may have ended (a route change):
 *                                                 reloads now if a new version is waiting and nothing is busy
 *   Kit.update.pending                            true once a new version has taken over this page and waits for a reload
 *   Kit.update.justUpdated({ version, store, key = 'lastVersion', returning })   true once after the running version changed.
 *                                                 A first visit is not an update; a returning player with no saved version is (returning).
 * The rules (docs/CONVENTIONS.md § 6): check again whenever the app comes back to the screen (an installed app resumed from the
 * background never reloads by itself); when a new version takes over, reload once, never while busy; only the very first
 * takeover (the first install claiming a page that ran without a worker) is skipped, so a release during the first session reloads too.
 */
(function (root) {
  'use strict';
  const Kit = (root.Kit = root.Kit || {});
  const holders = new Set();
  let pending = false, started = false, ownBusy = () => false, reg = null;

  const isBusy = () => holders.size > 0 || !!ownBusy();
  function apply() {
    if (pending && !isBusy()) { pending = false; location.reload(); return true; }
    return false;
  }

  Kit.update = {
    get pending() { return pending; },
    get registration() { return reg; },
    isBusy,
    apply,
    busy(on, who = 'app') {
      if (on) holders.add(who); else holders.delete(who);
      if (!on) apply();
    },
    start({ sw = 'sw.js', isBusy: own } = {}) {
      if (own) ownBusy = own;
      if (started || !navigator.serviceWorker || !location.protocol.startsWith('http')) return;
      started = true;
      let hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register(Kit.base ? Kit.url(sw) : sw).then((r) => {
        reg = r;
        document.addEventListener('visibilitychange', (e) => {
          if (!e.kitTurn && document.visibilityState === 'visible') r.update().catch(() => { /* offline */ });
        });
      }).catch(() => { /* the offline cache is optional */ });
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // The first install claims a page that was running without a worker: the code is the same, so no reload.
        // Only that first change is skipped: a release that comes out while this page is still open must reload it too.
        if (!hadController) { hadController = true; return; }
        if (pending) return;
        pending = true;
        apply();
      });
    },
    justUpdated({ version, store, key = 'lastVersion', returning = false } = {}) {
      const s = store || Kit.store();
      const last = s.get(key);
      s.set(key, version);
      return last ? last !== version : !!(typeof returning === 'function' ? returning() : returning);
    },
  };
})(typeof self !== 'undefined' ? self : this);
