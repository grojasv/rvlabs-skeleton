/* The example feature's rules, pure (no DOM, no storage), so scripts/test.mjs can test them in Node.
 * Two elements make one result (data/mixes.json); the order does not matter.
 * Browser: <script src="mix.js"></script> then Mix.find(data, 'water', 'fire'). Node: require('./mix.js'). */
(function (root) {
  'use strict';

  // Both orders give the same key: fire+water and water+fire are one mix.
  const key = (a, b) => [a, b].sort().join('+');

  // The result of mixing a and b, or null when the pair is unknown.
  function find(data, a, b) {
    const k = key(a, b);
    return (data.results || []).find((r) => key(...r.of) === k) || null;
  }

  // The list of found result ids after finding id, and whether it is new. Never changes the list it is given.
  function record(found, id) {
    const list = Array.isArray(found) ? found : [];
    return list.includes(id) ? { found: list, fresh: false } : { found: [...list, id], fresh: true };
  }

  // How many of the results are found. Ids that are no longer in the data do not count.
  function progress(found, data) {
    const ids = new Set((data.results || []).map((r) => r.id));
    return { n: new Set((found || []).filter((id) => ids.has(id))).size, total: ids.size };
  }

  // The colour of the mix: the average of two #rrggbb colours.
  function blend(c1, c2) {
    const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const [a, b] = [rgb(c1), rgb(c2)];
    return `#${a.map((v, i) => Math.round((v + b[i]) / 2).toString(16).padStart(2, '0')).join('')}`;
  }

  const Mix = { key, find, record, progress, blend };
  if (typeof module === 'object' && module.exports) module.exports = Mix;
  else root.Mix = Mix;
})(typeof self !== 'undefined' ? self : this);
