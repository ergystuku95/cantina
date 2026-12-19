import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelloScheda, modelloVino, tipologiaDi } from '../js/modello-scheda.js';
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

// Le denominazioni vere con più tipologie, ridotte a quello che serve qui.
const ZONE = { chianti: ['rosso', 'rosato'], bardolino: ['rosso', 'rosato', 'spumante'], custoza: ['bianco', 'spumante', 'dolce'], bolgheri: ['rosso', 'bianco', 'rosato'],
  asti: ['spumante', 'dolce'], prosecco: ['spumante', 'bianco', 'rosato'], pantelleria: ['dolce', 'bianco', 'spumante'], 'malvasia-di-bosa': ['dolce', 'bianco', 'spumante'],
  noto: ['dolce', 'rosso', 'spumante'], frascati: ['bianco', 'spumante'], copertino: ['rosso', 'rosato'], barolo: ['rosso'], franciacorta: ['spumante'] };
const UVE = { corvina: 'rosso', 'moscato-bianco': 'bianco', 'pinot-grigio': 'bianco', sangiovese: 'rosso', glera: 'bianco', zibibbo: 'bianco', malvasia: 'bianco', 'nero-d-avola': 'rosso' };
// Le uve delle zone di spumanti e di dolci: la prima è quella del loro vino.
const UVE_DI = { prosecco: ['glera'], asti: ['moscato-bianco'], pantelleria: ['zibibbo'], 'malvasia-di-bosa': ['malvasia'], noto: ['moscato-bianco', 'nero-d-avola'] };
const zone = { mappaDen: new Map(Object.entries(ZONE).map(([id, tipologie]) => [id, { id, nome: id, tipo: 'DOC', regione: 'Veneto', tipologie, vitigni: UVE_DI[id] ?? Object.keys(UVE).slice(0, 4) }])),
  mappaVit: new Map(Object.entries(UVE).map(([id, colore]) => [id, { id, nome: id, colore }])) };
const inZona = (nome, den, altro = {}) => ({ nome, den: c(den), vit: null, tipologia: null, ...altro });

test('tipologia: se la zona fa un solo vino fermo, è quello; gli altri sull’etichetta si scrivono', () => {
  const di = (...x) => { const t = tipologiaDi(inZona(...x), zone); return [t.id, t.sicura, t.indovinata]; };
  for (const [nome, den, id] of [['Chianti', 'chianti', 'rosso'], ['Bardolino Classico', 'bardolino', 'rosso'], ['Custoza', 'custoza', 'bianco'], ['La mia bottiglia', 'custoza', 'bianco']]) {
    assert.deepEqual(di(nome, den), [id, false, false], nome);
  }
  assert.deepEqual(di('Chianti', 'chianti', { vit: c('moscato-bianco') }), ['rosso', false, false], 'un’uva del colore sbagliato non c’entra');
  // Due vini fermi, o nessuno: non si può dire.
  assert.deepEqual(di('Bolgheri', 'bolgheri'), ['rosso', false, true]);
  assert.deepEqual(di('Asti', 'asti', { vit: c('moscato-bianco') }), ['spumante', false, true]);
  assert.deepEqual(di('Moscato d’Asti', 'asti', { vit: c('moscato-bianco') }), ['dolce', false, false]);
});

test('tipologia: nelle zone di spumanti e di dolci l’uva non basta a dire bianco o rosso', () => {
  const di = (...x) => { const t = tipologiaDi(inZona(...x), zone); return [t.id, t.sicura, t.indovinata]; };
  for (const nome of ['VALDO CUVÉE', 'Proseco', 'Bottega gold', 'Secco Bianco']) assert.deepEqual(di(nome, 'prosecco', { vit: c('glera') }), ['spumante', false, false], nome);
  assert.deepEqual(di('Bollicine', 'prosecco'), ['spumante', false, false]);
  assert.deepEqual(di('Prosecco Tranquillo', 'prosecco', { vit: c('glera') }), ['bianco', false, false]);
  assert.deepEqual(di('Moscato di Pantelleria', 'pantelleria', { vit: c('zibibbo') }), ['dolce', false, false]);
  assert.deepEqual(di('Zibibbo secco', 'pantelleria', { vit: c('zibibbo') }), ['bianco', true, false], 'secco: non è il passito');
  assert.deepEqual(di('Malvasia di bosa', 'malvasia-di-bosa', { vit: c('malvasia') }), ['dolce', false, false]);
  // Il dolce di Noto è di Moscato: l'altra uva della zona dice ancora il suo colore.
  assert.deepEqual(di('Noto Nero d’Avola', 'noto', { vit: c('nero-d-avola') }), ['rosso', false, false]);
  assert.deepEqual(di('Noto', 'noto', { vit: c('moscato-bianco') }), ['dolce', false, false]);
});

test('tipologia: vale il nome anche se la zona quel vino non lo fa', () => {
  const di = (...x) => { const t = tipologiaDi(inZona(...x), zone); return [t.id, t.sicura, t.indovinata]; };
  for (const [nome, den, id] of [['Chianti Spumante', 'chianti', 'spumante'], ['Frascati Rosato', 'frascati', 'rosato'], ['Copertino Passito', 'copertino', 'dolce'], ['Bolgheri bianco', 'bolgheri', 'bianco'],
    ['Barolo Rosé', 'barolo', 'rosato']]) assert.deepEqual(di(nome, den), [id, false, false], nome);
  assert.deepEqual(di('Barolo', 'barolo'), ['rosso', true, false]);
  assert.deepEqual(di('franciacorta rosé', 'franciacorta'), ['spumante', true, false], 'è uno spumante rosato');
  assert.deepEqual(tipologiaDi({ nome: 'Negroamaro rosato', den: null, vit: c('corvina'), tipologia: null }, zone), { id: 'rosato', sicura: false, indovinata: false });
  // "Rossa" è la marca: l'uva ne sa di più.
  assert.deepEqual(tipologiaDi({ nome: 'Notte Rossa Fiano', den: null, vit: c('malvasia'), tipologia: null }, zone), { id: 'bianco', sicura: true, indovinata: false });
});

test('tipologia: rosato, spumante e dolce valgono se lo dice il nome, e se la zona li fa', () => {
  const di = (...x) => { const t = tipologiaDi(inZona(...x), zone); return [t.id, t.sicura, t.indovinata]; };
  for (const [nome, den, id] of [['Chianti Rosato', 'chianti', 'rosato'], ['Bardolino Chiaretto', 'bardolino', 'rosato'], ['Bardolino Rosé', 'bardolino', 'rosato'], ['Custoza Brut', 'custoza', 'spumante'],
    ['Custoza Spumante', 'custoza', 'spumante'], ['Custoza Passito', 'custoza', 'dolce'], ['Custoza dolce', 'custoza', 'dolce'], ['Bolgheri rosato', 'bolgheri', 'rosato'], ['Prosecco di zia', 'prosecco', 'spumante']]) {
    assert.deepEqual(di(nome, den), [id, false, false], nome);
  }
  assert.deepEqual(di('Bardolino Chiaretto', 'bardolino', { vit: c('corvina') }), ['rosato', false, false], 'anche se l’uva è rossa');
  assert.deepEqual(di('Chianti Dolce Vita', 'chianti'), ['rosso', false, false], 'un Chianti dolce non c’è');
  assert.deepEqual(di('Bardolino Chiaretto', 'bardolino', { tipologia: 'rosso' }), ['rosso', true, false], 'quello che è scritto nei dati vince');
});

test('tipologia probabile: nessuna alternativa, solo le uve del suo colore, e lo stesso profilo', () => {
  const m = modelloVino(inZona('Bardolino', 'bardolino'), zone);
  assert.deepEqual([m.altreTipologie, m.uve.map((v) => v.id)], [[], ['corvina', 'sangiovese']]);
  assert.deepEqual(modelloVino(inZona('Bolgheri', 'bolgheri'), zone).altreTipologie, ['bianco', 'rosato']);
  const schede = { rosso: { parole: 'Rosso' }, rosato: { parole: 'Rosato' }, spumante: { parole: 'Spumante' } };
  const conSchede = { ...zone, mappaDen: new Map([['bardolino', { ...zone.mappaDen.get('bardolino'), schede }]]) };
  for (const [nome, id] of [['Bardolino', 'rosso'], ['Bardolino Chiaretto', 'rosato'], ['Bardolino Brut', 'spumante']]) {
    const x = modelloVino(inZona(nome, 'bardolino'), conSchede);
    assert.deepEqual([x.tipologia.id, x.profilo.tipologia, x.profilo.parole.toLowerCase()], [id, id, id], nome);
  }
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

test('la quantità: solo un numero con ml, cl, dl o litri, scritta bene; se no niente', () => {
  const misura = (formato, gradi = null) => modelloVino({ nome: 'X', den: null, vit: null, tipologia: null, formato, gradi }, dati).misura;
  for (const [scritto, giusto] of [['750 ml', '750 ml'], ['750ml', '750 ml'], ['750 mL', '750 ml'], ['75 cl e', '75 cl'], ['750 ml ℮', '750 ml'],
    ['0.75l', '0,75 l'], ['0,75 Liter', '0,75 l'], ['0.7500 l', '0,75 l'], ['1 l.', '1 l'], ['1,5 litri', '1,5 l'], ['37,5 cl', '37,5 cl'], ['5 dl', '5 dl'],
    ['3 x 20 cl', '3 × 20 cl'], ['3 x 20 cL', '3 × 20 cl'], [' 1500 ml ', '1500 ml']]) assert.equal(misura(scritto), giusto, scritto);
  for (const x of ['75unknown', '1pcs', 'bbghk', '75', '0,75', '750 g', 'Flasche 0,75 l', 'litri 1,5', '0;75', '1 l\n14,4% vol.', '75 cl / 750 ml / 0,75 l']) {
    assert.equal(misura(x), null, x);
  }
  assert.equal(misura('1pcs', 12), '12 % vol');
  const inDiretta = { codice: '4011112222330', nome: 'Trovato ora', formato: '75unknown', gradi: 12, den: null, vit: null, tipologia: null };
  assert.equal(modelloScheda(['catalogo', inDiretta.codice], { dati, vini: [], trovato: () => inDiretta }).misura, '12 % vol', 'anche trovato in diretta');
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
  // Da un'uva bianca non si fa un rosso, da una rossa un bianco sì.
  const diVino = (den, tipologia) => modelloVino({ nome: 'x', den: c(den), vit: null, tipologia }, dati).uve.map((v) => v.id);
  assert.deepEqual([diVino('prosecco', 'rosso'), diVino('prosecco', 'rosato'), diVino('chianti', 'bianco')], [[], ['glera'], ['sangiovese']]);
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
