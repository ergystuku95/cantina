import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('nelle schede "non dolce" si dice secco: asciutto è il tannino delle barre', () => {
  const testi = [];
  const giro = (x) => (typeof x === 'string' ? testi.push(x) : x && typeof x === 'object' && Object.values(x).forEach(giro));
  for (const f of ['denominazioni', 'vitigni']) giro(JSON.parse(readFileSync(new URL(`../dati/${f}.json`, import.meta.url), 'utf8')));
  assert.deepEqual(testi.filter((t) => /asciutt/i.test(t)), []);
  const doppi = testi.flatMap((t) => t.split(/(?<=[.!?;:])\s+/)).filter((f) => (f.match(/\bsecc\p{L}*/giu) ?? []).length > 1);
  assert.deepEqual(doppi, ['se lo vuoi secco, cerca «secco» in etichetta.', 'Sa di miele, albicocca secca, fichi e frutta secca.'], 'niente secco… secco');
  assert.equal(GLOSSARIO.some((v) => v.id === 'asciutto'), false);
  assert.deepEqual(termini('Bianco secco e fresco'), [['secco', 'secco']]);
  assert.deepEqual(termini('Miele, albicocca secca e dolci secchi'), [], 'la frutta secca non è un vino secco');
});

test('spezza: testo mancante', () => {
  assert.deepEqual(spezza(undefined), []);
});
