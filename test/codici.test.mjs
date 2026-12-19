import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cifraGiusta, codiceScritto, creaConferma, forme, trovaPerCodice } from '../js/codici.js';

test('cifraGiusta: EAN-13, EAN-8 e UPC-A con la cifra finale corretta', () => {
  for (const c of ['8000128042847', '3017620422003', '96385074', '036000291452', '0036000291452']) assert.equal(cifraGiusta(c), true, c);
  for (const c of ['8000128042848', '8000128042874', '96385075', '036000291453']) assert.equal(cifraGiusta(c), false, c);
  for (const c of ['', '123', '80001280428', '80001280428470', '800012804284X', ' 8000128042847', null, undefined]) assert.equal(cifraGiusta(c), false, String(c));
});

test('codiceScritto: 8, 12 o 13 cifre, anche con gli spazi dell’etichetta', () => {
  assert.equal(codiceScritto(' 8 001120 601100 '), '8001120601100');
  for (const c of ['96385074', '036000291452', '8000128042847']) assert.equal(codiceScritto(c), c);
  for (const t of ['', '2019', '800012804', '80001280428', '80001280428470', 'Chianti 80001280', undefined]) assert.equal(codiceScritto(t), null, String(t));
});

test('forme: UPC-A ed EAN-13 con lo zero davanti sono lo stesso prodotto', () => {
  assert.deepEqual(forme('036000291452'), ['0036000291452', '036000291452']);
  assert.deepEqual(forme('0036000291452'), ['0036000291452', '036000291452']);
  assert.deepEqual(forme('8000128042847'), ['8000128042847']);
  assert.deepEqual(forme('96385074'), ['96385074']);
  assert.deepEqual(forme('00113809'), ['00113809'], 'un EAN-8 con gli zeri resta com’è');
});

test('trovaPerCodice guarda tutte le forme', () => {
  const mappa = new Map([['0036000291452', 'lungo'], ['012345678905', 'corto']]);
  assert.equal(trovaPerCodice('036000291452', mappa), 'lungo');
  assert.equal(trovaPerCodice('0012345678905', mappa), 'corto');
  assert.equal(trovaPerCodice('8000128042847', mappa), undefined);
});

test('conferma: solo dopo due letture uguali di fila', () => {
  const conferma = creaConferma();
  assert.equal(conferma('8000128042847'), null);
  assert.equal(conferma('96385074'), null);
  assert.equal(conferma('8000128042847'), null);
  assert.equal(conferma(null), null, 'un fotogramma a vuoto non cancella la lettura');
  assert.equal(conferma('8000128042847'), '8000128042847');
});
