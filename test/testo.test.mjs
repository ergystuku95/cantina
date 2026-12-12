import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizza, distanzaModifica } from '../js/testo.js';
import {
  CARATTERISTICHE, TIPOLOGIE, VOTI, ETICHETTE_VOTO, RISPOSTE, DOMANDE,
  PROFUMI, CIBI, ABBINAMENTI, SPESE,
} from '../js/vocabolario.js';

test('normalizza: accenti, apostrofi, maiuscole, spazi', () => {
  assert.equal(normalizza('Nero d’Avola Rosé'), 'nero d avola rose');
  assert.equal(normalizza("  MONTEPULCIANO  D'ABRUZZO "), 'montepulciano d abruzzo');
  assert.equal(normalizza('Sangiovese, di Romagna!'), 'sangiovese di romagna');
  assert.equal(normalizza('a   b\t c'), 'a b c');
  assert.equal(normalizza(''), '');
  assert.equal(normalizza('...'), '');
});

test('distanzaModifica', () => {
  assert.equal(distanzaModifica('montepulcian0', 'montepulciano', 1), 1);
  assert.equal(distanzaModifica('barolo', 'barbera', 1), 2);
  assert.equal(distanzaModifica('barolo', 'barolo', 0), 0);
  assert.equal(distanzaModifica('gatto', 'gatti', 3), 1);
  assert.equal(distanzaModifica('kitten', 'sitting', 5), 3);
  assert.equal(distanzaModifica('', 'abc', 5), 3);
  // uscita anticipata: oltre max restituisce max + 1
  assert.equal(distanzaModifica('abcdef', 'uvwxyz', 2), 3);
  assert.equal(distanzaModifica('a', 'abcdefgh', 2), 3);
  assert.equal(distanzaModifica('abc', 'xyz', 0), 1);
});

test('vocabolario: costanti', () => {
  assert.deepEqual(Object.values(VOTI), [2, 1, -0.5, -2]);
  assert.deepEqual(Object.keys(ETICHETTE_VOTO), Object.keys(VOTI));
  assert.equal(ETICHETTE_VOTO['cosi-cosi'], 'Così così');
  assert.deepEqual(RISPOSTE, { basso: 1, medio: 3, alto: 5 });
  assert.deepEqual([...CARATTERISTICHE], ['dolcezza', 'acidita', 'tannino', 'corpo', 'alcol']);
  assert.equal(TIPOLOGIE.length, 5);
  assert.equal(PROFUMI.length, 12);
  assert.ok(PROFUMI.every((p) => p.id && p.nome));
  assert.equal(CIBI.length, 7);
  assert.equal(ABBINAMENTI.some((c) => c.id === 'niente'), false);
  assert.deepEqual(ABBINAMENTI.slice(-3).map((c) => c.id), ['primi', 'verdure', 'dolci']);
  assert.equal(ABBINAMENTI.length, 9);
  assert.deepEqual(SPESE['oltre-20'], [20, Infinity]);
});

test('vocabolario: domande', () => {
  assert.deepEqual(DOMANDE.map((d) => d.id), [...CARATTERISTICHE]);
  assert.equal(DOMANDE.find((d) => d.id === 'tannino').soloRossi, true);
  assert.equal(DOMANDE.filter((d) => d.soloRossi).length, 1);
  for (const d of DOMANDE) {
    assert.deepEqual(d.risposte.map((r) => r.valore), ['basso', 'medio', 'alto']);
    assert.ok(d.nome && d.domanda && d.spiegazione && d.etichette.length === 3);
    assert.ok(d.risposte.every((r) => r.testo && r.valore in RISPOSTE));
  }
  assert.deepEqual(DOMANDE[0].risposte.map((r) => r.testo), ['Secco', 'Appena dolce', 'Dolce']);
});

test('vocabolario: congelato in profondità', () => {
  assert.throws(() => { DOMANDE[0].risposte[0].testo = 'x'; }, TypeError);
  assert.throws(() => { DOMANDE.push({}); }, TypeError);
  assert.throws(() => { VOTI.adoro = 9; }, TypeError);
  assert.throws(() => { SPESE['fino-10'][0] = 5; }, TypeError);
  assert.throws(() => { PROFUMI[0].nome = 'x'; }, TypeError);
});
