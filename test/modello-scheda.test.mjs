import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelloScheda, tipologiaDi } from '../js/modello-scheda.js';
import { profiloBottiglia } from '../js/profilo.js';
import { datiProva, CODICE_PECORINO } from './aiuti-dom.mjs';

const dati = datiProva();
const modello = (...parametri) => modelloScheda(parametri, { dati, vini: [] });
const c = (id, sicurezza = 'certo') => (id ? { id, sicurezza } : null);

test('la tipologia dedotta coincide con quella scelta dal profilo', () => {
  for (const den of [null, ...dati.mappaDen.keys()]) {
    for (const vit of [null, ...dati.mappaVit.keys()]) {
      const v = { den: c(den), vit: c(vit), tipologia: null };
      const p = profiloBottiglia(v, dati.mappaDen, dati.mappaVit);
      if (p.stato === 'completo') assert.equal(tipologiaDi(v, dati).id, p.tipologia, `${den} ${vit}`);
    }
  }
});

test('tipologia: sicura solo se scritta, unica o di un’uva bianca', () => {
  const di = (den, vit, tipologia = null) => tipologiaDi({ den, vit, tipologia }, dati);
  assert.deepEqual(di(null, null, 'rosato'), { id: 'rosato', sicura: true, indovinata: false });
  assert.deepEqual(di(c('chianti'), null), { id: 'rosso', sicura: true, indovinata: false });
  assert.deepEqual(di(c('chianti', 'probabile'), null), { id: 'rosso', sicura: false, indovinata: false });
  assert.deepEqual(di(c('terre-di-chieti'), c('pecorino')), { id: 'bianco', sicura: true, indovinata: false });
  assert.deepEqual(di(null, c('pecorino', 'probabile')), { id: 'bianco', sicura: false, indovinata: false });
  assert.deepEqual(di(null, c('sangiovese')), { id: 'rosso', sicura: false, indovinata: false });
  // due tipologie possibili e nessun indizio: è tirata a indovinare
  assert.deepEqual(di(c('terre-di-chieti'), null), { id: 'rosso', sicura: false, indovinata: true });
  assert.equal(di(null, null), null);
  assert.equal(di(c('non-esiste'), c('neppure')), null);
});

test('vino del catalogo', () => {
  const m = modello('catalogo', CODICE_PECORINO);
  assert.equal(m.nome, 'Pecorino Terre di Chieti');
  assert.equal(m.produttore, 'Cantina Prova');
  assert.equal(m.misura, '0,75 l · 13,5 % vol');
  assert.equal(m.foto, 'https://example.org/pecorino.jpg');
  assert.deepEqual([m.den.voce.id, m.den.sicura, m.vit.voce.id, m.vit.sicura], ['terre-di-chieti', true, 'pecorino', true]);
  assert.equal(m.profilo.origine.nome, "Pecorino d'Abruzzo");
  assert.equal(m.dipendeDa, null);
  assert.deepEqual(m.scelte, []);
});

test('un collegamento probabile rende incerto anche il profilo', () => {
  const m = modello('catalogo', '8000000000102');
  assert.equal(m.den.sicura, false);
  assert.equal(m.vit.sicura, false);
  assert.equal(m.dipendeDa, 'Verdicchio dei Castelli di Jesi');
});

test('una correzione a mano vale come certa', () => {
  const vini = [{ id: 'x', nome: 'Rosso di zio', produttore: 'Zio', den: { id: 'chianti', sicurezza: 'probabile', manuale: true }, vit: null, tipologia: 'rosso' }];
  const m = modelloScheda(['casa', 'x'], { dati, vini });
  assert.equal(m.den.sicura, true);
  assert.equal(m.produttore, 'Zio');
  assert.equal(m.dipendeDa, null);
});

test('foto solo https', () => {
  assert.equal(modello('catalogo', '8000000000103').foto, null);
  assert.equal(modello('catalogo', '8000000000104').foto, null);
});

test('denominazione: scelta della tipologia', () => {
  const m = modello('den', 'terre-di-chieti');
  assert.deepEqual(m.scelte, ['rosso', 'bianco']);
  assert.equal(m.tipologia.id, 'rosso');
  assert.equal(modello('den', 'terre-di-chieti', 'bianco').profilo.parole, 'Scheda Terre bianco');
  assert.equal(modello('den', 'terre-di-chieti', 'dolce').tipologia.id, 'rosso');
  assert.deepEqual(modello('den', 'chianti').scelte, []);
});

test('uve della denominazione: quelle del colore scelto', () => {
  const uve = (...p) => modello(...p).uve.map((v) => v.id);
  assert.deepEqual(uve('den', 'terre-di-chieti', 'bianco'), ['pecorino']);
  assert.deepEqual(uve('den', 'terre-di-chieti', 'rosso'), ['montepulciano']);
  // se del colore non ce n'è nessuna, o la tipologia è tirata a indovinare, tutte
  assert.deepEqual(uve('den', 'prosecco'), ['glera']);
  assert.deepEqual(uve('catalogo', '8000000000106'), ['pecorino', 'montepulciano']);
  assert.deepEqual(uve('catalogo', '8000000000105'), []);
});

test('tipologia tirata a indovinare: le altre possibili', () => {
  assert.deepEqual(modello('catalogo', '8000000000106').altreTipologie, ['bianco']);
  assert.deepEqual(modello('catalogo', CODICE_PECORINO).altreTipologie, []);
  assert.deepEqual(modello('den', 'terre-di-chieti').altreTipologie, []);
});

test('vitigno: riga generica, o scheda in arrivo se non ha righe', () => {
  assert.equal(modello('vit', 'pecorino').profilo.parole, 'Pecorino generico');
  assert.equal(modello('vit', 'minore').profilo.stato, 'in-arrivo');
});

test('quello che non esiste è null', () => {
  for (const p of [['catalogo', '1'], ['casa', 'x'], ['den', 'boh'], ['vit', 'boh'], ['den', '__proto__']]) assert.equal(modello(...p), null, p.join('/'));
});
