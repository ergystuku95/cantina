import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLOSSARIO, spezza } from '../js/glossario.js';

const termini = (t) => spezza(t).filter((x) => typeof x !== 'string').map((x) => [x.testo, x.voce.id]);

test('al massimo 12 voci, una frase ciascuna', () => {
  assert.ok(GLOSSARIO.length <= 12);
  for (const v of GLOSSARIO) {
    assert.match(v.spiegazione, /^[^.]+\.$/, v.id);
    assert.ok(v.nome);
  }
});

test('spezza: parola intera, con le desinenze, senza perdere testo', () => {
  const t = 'Bianco fresco e sapido, con note di limone. Rossa sapida; vini Sapidi.';
  assert.equal(spezza(t).map((x) => (typeof x === 'string' ? x : x.testo)).join(''), t);
  assert.deepEqual(termini('Fresco e sapido'), [['sapido', 'sapido']]);
  assert.deepEqual(termini('Una nota sapida'), [['sapida', 'sapido']]);
  assert.deepEqual(termini('Sapidi e vivaci'), [['Sapidi', 'sapido']]);
  assert.deepEqual(termini('tannini rotondi'), [['tannini', 'tannico'], ['rotondi', 'rotondo']]);
  assert.deepEqual(termini('insapidori, supersapido, sapidone'), []);
  assert.deepEqual(termini('affinato un anno'), [['affinato', 'affinamento']]);
});

test('spezza: ogni voce una volta sola per testo', () => {
  assert.deepEqual(termini('morbido, poi ancora morbido'), [['morbido', 'morbido']]);
});

test('spezza: le erbe aromatiche sono erbe, non un vino aromatico', () => {
  assert.deepEqual(termini('limone ed erbe aromatiche'), []);
  assert.deepEqual(termini('un finale aromatico'), [['aromatico', 'aromatico']]);
});

test('spezza: testo mancante', () => {
  assert.deepEqual(spezza(undefined), []);
});
