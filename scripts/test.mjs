// Tests for the pure logic: node scripts/test.mjs. No dependencies, no browser.
// Pure files are UMD (like mix.js and mascot.js), so Node can require them as they are.
// Every rule change in a pure file gets a test here.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Mix = require(join(root, 'mix.js'));
const Mascot = require(join(root, 'mascot.js'));
const mixes = JSON.parse(readFileSync(join(root, 'data/mixes.json'), 'utf8'));

let failed = 0, count = 0;
function test(name, fn) {
  count++;
  try { fn(); } catch (e) { failed++; console.error(`✗ ${name}\n  ${e.message.split('\n').join('\n  ')}`); }
}

// ---------- the example feature (delete with mix.js) ----------
test('mix: the order of the two elements does not matter', () => {
  assert.equal(Mix.key('water', 'fire'), Mix.key('fire', 'water'));
  assert.equal(Mix.find(mixes, 'fire', 'water').id, 'steam');
  assert.equal(Mix.find(mixes, 'water', 'fire').id, 'steam');
});
test('mix: an element with itself is a mix too', () => {
  assert.equal(Mix.find(mixes, 'water', 'water').id, 'sea');
});
test('mix: an unknown pair gives null', () => {
  assert.equal(Mix.find(mixes, 'water', 'nope'), null);
  assert.equal(Mix.find({}, 'water', 'fire'), null);
});
test('mix: every pair of elements has exactly one result', () => {
  const ids = Object.keys(mixes.elements);
  for (const a of ids) for (const b of ids) assert.ok(Mix.find(mixes, a, b), `${a} + ${b} has no result`);
  const pairs = (ids.length * (ids.length + 1)) / 2;
  assert.equal(mixes.results.length, pairs, `${ids.length} elements make ${pairs} pairs`);
});
test('record: a new id is added and is fresh; a known one is not; the list given is never changed', () => {
  const before = ['sea'];
  const a = Mix.record(before, 'sun');
  assert.deepEqual(a, { found: ['sea', 'sun'], fresh: true });
  assert.deepEqual(before, ['sea']);
  assert.deepEqual(Mix.record(a.found, 'sea'), { found: ['sea', 'sun'], fresh: false });
  assert.deepEqual(Mix.record(null, 'sea'), { found: ['sea'], fresh: true }); // nothing saved yet
});
test('progress: counts found results only once, and ignores ids that left the data', () => {
  assert.deepEqual(Mix.progress(['sea', 'sea', 'gone'], mixes), { n: 1, total: mixes.results.length });
  assert.deepEqual(Mix.progress(undefined, mixes), { n: 0, total: mixes.results.length });
});
test('blend: the average of two colours', () => {
  assert.equal(Mix.blend('#000000', '#ffffff'), '#808080');
  assert.equal(Mix.blend('#54fefe', '#54fefe'), '#54fefe');
  assert.equal(Mix.blend('#ff0000', '#0000ff'), '#800080');
});

// ---------- the mascot ----------
test('mascot: every pose draws, with the parts the app animates, and no text or external assets', () => {
  for (const pose of Mascot.POSES) {
    const svg = Mascot.svg(pose);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    for (const part of ['mascot-body', 'mascot-eyes', 'mascot-mouth', 'mascot-cork', 'mascot-bubbles']) assert.ok(svg.includes(part), `${pose}: no ${part}`);
    assert.ok(!/<text|<image|href="http|<script|<style/.test(svg), `${pose}: text, a script, a style or an external asset`);
  }
  assert.ok(Mascot.svg('idle').includes('mascot-pupils'), 'idle has pupils that can follow a tap');
  assert.ok(!Mascot.head('cheer').includes('mascot-arm'), 'the head has no arms');
});
test('mascot: an unknown pose falls back to idle, and two flasks on one page do not share a clip path', () => {
  assert.ok(Mascot.svg('nope').includes('pose-idle'));
  const id = (s) => s.match(/clipPath id="([^"]+)"/)[1];
  assert.notEqual(id(Mascot.svg()), id(Mascot.svg()));
});

if (failed) { console.error(`\n✗ ${failed} of ${count} tests failed`); process.exit(1); }
console.log(`test: ✓ ${count} tests`);
