import { test } from 'node:test';
import assert from 'node:assert/strict';
import { misure } from '../js/immagini.js';

test('misure: lato lungo al massimo, mai ingrandita, girata se serve', () => {
  assert.deepEqual(misure(4032, 3024, 1600), { l: 1600, a: 1200, larghezza: 1600, altezza: 1200 });
  assert.deepEqual(misure(3024, 4032, 1600), { l: 1200, a: 1600, larghezza: 1200, altezza: 1600 });
  assert.deepEqual(misure(800, 600, 1600), { l: 800, a: 600, larghezza: 800, altezza: 600 });
  assert.deepEqual(misure(4032, 3024, 1600, 90), { l: 1600, a: 1200, larghezza: 1200, altezza: 1600 });
});
