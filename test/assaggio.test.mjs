import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confronta, dataBreve, domandePer, leggiPrezzo, oggi, scriviPrezzo } from '../js/assaggio.js';
import { leggiBozza, tieniBozza, togliBozza, togliBozze } from '../js/bozze.js';
import { DOMANDE } from '../js/vocabolario.js';
import { apriPagina } from './aiuti-dom.mjs';

test('oggi è il giorno del telefono, non quello di Londra', () => {
  assert.equal(oggi(new Date(2026, 11, 5, 0, 30)), '2026-12-05');
  assert.equal(oggi(new Date(2026, 0, 31, 23, 59)), '2026-01-31');
});

test('dataBreve: oggi, ieri, il giorno, e l’anno solo se è un altro', () => {
  const adesso = new Date(2026, 0, 1, 9);
  assert.equal(dataBreve('2026-01-01', adesso), 'oggi');
  assert.equal(dataBreve('2025-12-31', adesso), 'ieri');
  assert.equal(dataBreve('2025-11-14', adesso), '14 novembre 2025');
  assert.equal(dataBreve('2026-11-01', new Date(2026, 11, 1)), '1 novembre');
});

test('il tannino si chiede solo per i rossi', () => {
  assert.deepEqual(domandePer('rosso').map((d) => d.id), DOMANDE.map((d) => d.id));
  for (const t of ['bianco', 'rosato', 'spumante', 'dolce', null]) assert.equal(domandePer(t).some((d) => d.id === 'tannino'), false, t);
});

const PALATO = { dolcezza: 1, acidita: 4, tannino: 3, corpo: 2, alcol: 5 };
test('confronto: le stesse tre fasce per i due', () => {
  const c = confronta({ dolcezza: 1, acidita: 5, tannino: 5, corpo: 3, alcol: null }, PALATO, 'rosso');
  assert.deepEqual(c.map((x) => [x.domanda.id, x.sentito, x.scheda, x.esito]), [
    ['dolcezza', 'Secco', 'Secco', 'uguale'], ['acidita', 'Molto fresco', 'Molto fresco', 'uguale'],
    ['tannino', 'Molto asciutto', 'Un po’ asciutto', 'diverso'], ['corpo', 'Medio', 'Leggero', 'diverso'], ['alcol', null, 'Molto caldo', 'manca']]);
  assert.equal(c[2].consiglio, 'Più tannino del solito: succede, ogni bottiglia è un po’ diversa.');
  assert.equal(c[3].consiglio, 'Più corposo del solito.', 'la spiegazione una volta sola');
  assert.equal(c[4].consiglio, 'La prossima volta, dopo il sorso, senti se scalda in gola.');
  assert.equal(c[0].consiglio, null);
});

test('confronto: una domanda saltata vale "non so"; quello che la scheda non dice non si confronta', () => {
  assert.deepEqual(confronta({}, { dolcezza: 2, acidita: null, corpo: 3, alcol: 3 }, 'bianco').map((x) => [x.domanda.id, x.esito]),
    [['dolcezza', 'manca'], ['corpo', 'manca'], ['alcol', 'manca']]);
  assert.match(confronta({ dolcezza: 1, acidita: 1 }, { dolcezza: 5, acidita: 3 }, 'bianco')[0].consiglio, /^Meno dolce del solito/);
});

test('ogni caratteristica ha i suoi consigli', () => {
  const tutte = (v, scheda) => confronta(Object.fromEntries(DOMANDE.map((d) => [d.id, v])), Object.fromEntries(DOMANDE.map((d) => [d.id, scheda])), 'rosso').map((x) => x.consiglio);
  for (const consigli of [tutte(5, 1), tutte(1, 5), tutte(null, 3)]) {
    assert.ok(consigli.every((x) => typeof x === 'string' && x.length > 10), consigli.join('|'));
    assert.equal(new Set(consigli).size, 5);
  }
});

test('prezzo: con la virgola o il punto, anche col simbolo; vuoto non è zero; il resto non va bene', () => {
  for (const [scritto, atteso] of [['8,50', 8.5], ['8.5', 8.5], [' 12 € ', 12], ['€ 5,9', 5.9], ['0', 0], ['10000', 10000], ['1.250,50', 1250.5], ['', null], ['   ', null]]) assert.equal(leggiPrezzo(scritto), atteso, scritto);
  for (const brutto of ['-1', '10000,01', 'otto', '8,5,5', '1e3', '8,555', 'NaN', 'Infinity']) assert.equal(leggiPrezzo(brutto), undefined, brutto);
  assert.deepEqual([scriviPrezzo(8.5), scriviPrezzo(8), scriviPrezzo(null), scriviPrezzo(1250.5)], ['8,50', '8', '', '1250,50']);
  for (const n of [0, 5.9, 12, 1250.5]) assert.equal(leggiPrezzo(scriviPrezzo(n)), n);
});

test('bozze: una per vino e persona, si tolgono una alla volta o tutte', () => {
  apriPagina();
  tieniBozza('io/a', { note: 'uno' });
  tieniBozza('lei/a', { note: 'due' });
  sessionStorage.setItem('altro', 'x');
  assert.deepEqual([leggiBozza('io/a').note, leggiBozza('lei/a').note, leggiBozza('io/b')], ['uno', 'due', null]);
  togliBozza('io/a');
  assert.equal(leggiBozza('io/a'), null);
  togliBozze();
  assert.equal(leggiBozza('lei/a'), null);
  assert.equal(sessionStorage.getItem('altro'), 'x');
});

test('bozze: se il telefono non lascia scrivere restano finché l’app è aperta', () => {
  apriPagina();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, writable: true, value: { getItem() { throw new Error('vietato'); }, setItem() { throw new Error('vietato'); }, removeItem() { throw new Error('vietato'); } } });
  tieniBozza('io/a', { note: 'uno' });
  assert.equal(leggiBozza('io/a').note, 'uno');
  togliBozze();
  assert.equal(leggiBozza('io/a'), null);
});
