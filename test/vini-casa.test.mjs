import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cercaBottiglia, correzione, daSalvare, scelta, unione } from '../js/vini-casa.js';
import { unisciVino, vinoDaSalvare } from '../js/dati-casa.js';
import { datiProva, CODICE_PECORINO } from './aiuti-dom.mjs';

const VOCE = { codice: CODICE_PECORINO, nome: 'Nome di OFF', marca: 'Marca', formato: '0,75 l', gradi: 13, tipologia: null, den: { id: 'chianti', sicurezza: 'certo' }, vit: { id: 'sangiovese', sicurezza: 'certo' }, foto: 'https://example.org/x.jpg' };
const CASA = { id: CODICE_PECORINO, codice: CODICE_PECORINO, nome: 'Nome corretto', produttore: 'Zio', den: null, vit: null, tipologia: null, stato: 'visto', inCasa: 2, miniatura: null };
const AMANO = { id: 'prosecco', sicurezza: 'certo', manuale: true };
const NESSUNA = { id: null, manuale: true };

test('lo stesso vino: nome, produttore e bottiglie della casa, misura e foto di Open Food Facts', () => {
  const v = unione(CASA, VOCE);
  assert.deepEqual([v.nome, v.produttore, v.inCasa, v.formato, v.gradi, v.foto, v.id], ['Nome corretto', 'Zio', 2, '0,75 l', 13, VOCE.foto, CODICE_PECORINO]);
  assert.deepEqual([v.den, v.vit], [VOCE.den, VOCE.vit], 'la casa non sapeva niente');
  assert.equal(unione({ ...CASA, produttore: null }, VOCE).produttore, 'Marca');
  assert.equal(unione(null, VOCE).produttore, 'Marca');
  assert.equal(unione(CASA, null).nome, 'Nome corretto');
});

test('lo stesso vino: la scelta a mano vale per tutto, anche quando è "non lo so"', () => {
  for (const den of [AMANO, NESSUNA]) {
    const v = unione({ ...CASA, den, vit: { id: 'glera', sicurezza: 'probabile' } }, { ...VOCE, tipologia: 'rosso' });
    assert.deepEqual([v.den, v.vit, v.tipologia], [den, { id: 'glera', sicurezza: 'probabile' }, null]);
  }
  const forse = { id: 'chianti', sicurezza: 'probabile' };
  assert.deepEqual(unione({ ...CASA, den: VOCE.den }, { ...VOCE, den: forse }).den, VOCE.den, 'il certo resta');
  assert.deepEqual(unione({ ...CASA, den: forse }, VOCE).den, VOCE.den, 'il catalogo è migliorato');
  assert.equal(unione({ ...CASA, tipologia: 'bianco' }, { ...VOCE, tipologia: 'rosso' }).tipologia, 'bianco', 'l’ha detta chi l’ha bevuto');
});

test('salvare di nuovo lo stesso vino non tocca quello che si è scelto a mano', () => {
  const vecchio = { ...vinoDaSalvare({ ...CASA, aggiuntoDa: 'u', den: NESSUNA }), id: CASA.id };
  assert.deepEqual(vecchio.den, NESSUNA);
  const nuovo = vinoDaSalvare(daSalvare({ ...VOCE, tipologia: 'rosso' }, 'u'));
  assert.deepEqual(unisciVino(vecchio, nuovo), {});
});

test('"non lo so" si salva solo se scelto a mano', () => {
  assert.throws(() => vinoDaSalvare({ ...CASA, aggiuntoDa: 'u', den: { id: null } }), TypeError);
  assert.throws(() => vinoDaSalvare({ ...CASA, aggiuntoDa: 'u', den: { id: null, manuale: 'si' } }), TypeError);
});

test('cercaBottiglia: prima la casa, poi il catalogo, poi quelli trovati in diretta', () => {
  const dati = datiProva();
  const trovato = (c) => (c === '4006381333931' ? { ...VOCE, codice: c } : undefined);
  const cerca = (id, vini = []) => cercaBottiglia(id, { dati, vini, trovato });
  const b = cerca(CODICE_PECORINO, [CASA]);
  assert.deepEqual([b.vino.nome, b.vino.gradi, b.casa, b.voce.codice], ['Nome corretto', 13.5, CASA, CODICE_PECORINO]);
  assert.deepEqual([cerca(CODICE_PECORINO).vino.nome, cerca(CODICE_PECORINO).casa], ['Pecorino Terre di Chieti', null]);
  assert.deepEqual([cerca('4006381333931').vino.nome, cerca('4006381333931').inDiretta, b.inDiretta], ['Nome di OFF', true, false]);
  assert.equal(cerca('mio', [{ ...CASA, id: 'mio', codice: null }]).vino.nome, 'Nome corretto');
  assert.equal(cerca('boh'), null);
  const upc = { ...CASA, id: '0036000291452', codice: '0036000291452' };
  assert.equal(cerca('036000291452', [upc]).casa, upc, 'lo stesso codice a 12 cifre');
});

test('daSalvare: dalla voce del catalogo al vino della casa', () => {
  const v = daSalvare(VOCE, 'uno', { stato: 'comprato', inCasa: 1 });
  assert.deepEqual(vinoDaSalvare(v), { codice: CODICE_PECORINO, nome: 'Nome di OFF', produttore: 'Marca', den: VOCE.den, vit: VOCE.vit, tipologia: null,
    annata: null, stato: 'comprato', aggiuntoDa: 'uno', inCasa: 1, prezzo: null, negozio: null, miniatura: null });
});

const VERD = { nome: 'Verdicchio Riserva', den: { id: 'verdicchio-dei-castelli-di-jesi', sicurezza: 'probabile' }, vit: { id: 'verdicchio', sicurezza: 'certo' }, tipologia: null };
test('correggere la denominazione: scelta a mano, e il vitigno si ricalcola', () => {
  const dati = datiProva();
  assert.deepEqual(correzione({ ...VERD, nome: 'Rosso', vit: { id: 'verdicchio', sicurezza: 'probabile' }, tipologia: 'bianco' }, 'den', { den: 'chianti' }, dati), {
    den: { id: 'chianti', sicurezza: 'certo', manuale: true }, vit: { id: 'sangiovese', sicurezza: 'certo' }, tipologia: null }, 'l’uva principale del Chianti; bianco non può essere');
  assert.deepEqual(correzione(VERD, 'den', { den: 'terre-di-chieti' }, dati).vit, { id: 'verdicchio', sicurezza: 'certo' }, 'lo dice il nome');
  assert.equal(correzione({ ...VERD, tipologia: 'bianco' }, 'den', { den: 'terre-di-chieti' }, dati).tipologia, 'bianco', 'possibile: resta');
  assert.deepEqual(correzione({ ...VERD, vit: AMANO }, 'den', { den: 'chianti' }, dati).vit, AMANO, 'già scelto a mano');
});

test('correggere col vitigno: quello che si è rifiutato non torna', () => {
  const dati = datiProva();
  assert.deepEqual(correzione(VERD, 'den', { vit: 'pecorino' }, dati), { den: NESSUNA, vit: { id: 'pecorino', sicurezza: 'certo', manuale: true } });
  assert.deepEqual(correzione(VERD, 'vit', { vit: 'pecorino' }, dati), { vit: { id: 'pecorino', sicurezza: 'certo', manuale: true } });
  assert.deepEqual(correzione(VERD, 'vit', { den: 'terre-di-chieti' }, dati).vit, NESSUNA, 'il nome lo ridirebbe');
  assert.deepEqual(correzione({ ...VERD, den: null, vit: null }, null, { vit: 'pecorino' }, dati), { vit: { id: 'pecorino', sicurezza: 'certo', manuale: true } });
  assert.equal(correzione({ ...VERD, tipologia: 'rosso' }, 'vit', { vit: 'pecorino' }, dati).tipologia, null, 'da un’uva bianca non si fa un rosso');
  assert.equal('tipologia' in correzione({ ...VERD, tipologia: 'spumante' }, 'vit', { vit: 'pecorino' }, dati), false);
});

test('"Non lo so": toglie il collegamento, e resta tolto', () => {
  const dati = datiProva();
  assert.deepEqual(correzione(VERD, 'vit', null, dati), { vit: NESSUNA });
  assert.deepEqual(correzione(VERD, 'den', null, dati), { den: NESSUNA, vit: { id: 'verdicchio', sicurezza: 'certo' } });
  assert.deepEqual(correzione({ ...VERD, nome: 'Riserva' }, 'den', null, dati), { den: NESSUNA, vit: null }, 'il vitigno veniva dalla denominazione');
});

test('scelta: den e vit di un vino nuovo, presi dalla scheda che si guardava', () => {
  const dati = datiProva();
  assert.deepEqual(scelta('Il mio Pecorino', { den: 'terre-di-chieti', tipologia: 'bianco' }, dati),
    { den: { id: 'terre-di-chieti', sicurezza: 'certo', manuale: true }, vit: { id: 'pecorino', sicurezza: 'certo' }, tipologia: 'bianco' });
  assert.equal(scelta('Boh', { den: 'terre-di-chieti' }, dati).tipologia, null, 'sono due: non si tira a indovinare');
  assert.equal(scelta('Boh', { den: 'chianti' }, dati).tipologia, 'rosso', 'ce n’è una sola');
  assert.deepEqual(scelta('Boh', { vit: 'pecorino' }, dati), { den: null, vit: { id: 'pecorino', sicurezza: 'certo', manuale: true }, tipologia: null });
});
