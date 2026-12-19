import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cercaBottiglia, correzione, daSalvare, rinomina, scelta, unione } from '../js/vini-casa.js';
import { unisciVino, vinoDaSalvare } from '../js/dati-casa.js';
import { voceDaProdotto } from '../js/catalogo.js';
import { datiProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { datiVeri } from './aiuti-gusto.mjs';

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
    den: { id: 'chianti', sicurezza: 'certo', manuale: true }, vit: { id: 'sangiovese', sicurezza: 'certo' }, tipologia: 'rosso' }, 'l’uva principale del Chianti; il nome dice rosso');
  assert.equal(correzione({ ...VERD, nome: 'Riserva', tipologia: 'bianco' }, 'den', { den: 'chianti' }, dati).tipologia, null, 'bianco non può essere');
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

test('"Non lo so" sulla zona: l’uva che fa parte del nome di una denominazione non conta', () => {
  const veri = datiVeri();
  const NOBILE = { nome: 'Vino Nobile di Montepulciano', den: { id: 'vino-nobile-di-montepulciano', sicurezza: 'certo' }, vit: { id: 'sangiovese', sicurezza: 'certo' }, tipologia: 'rosso' };
  assert.deepEqual(correzione(NOBILE, 'den', null, veri), { den: NESSUNA, vit: null });
  assert.deepEqual(correzione({ ...VERD, nome: 'Verdicchio dei Castelli di Jesi' }, 'den', null, datiProva()), { den: NESSUNA, vit: null });
  assert.equal(rinomina({ ...NOBILE, den: NESSUNA, vit: null }, 'Nobile di Montepulciano Riserva', veri).vit, null, 'anche cambiando il nome');
  assert.deepEqual(correzione({ ...NOBILE, nome: 'Montepulciano, Vino Nobile di Montepulciano' }, 'den', null, veri).vit, { id: 'montepulciano', sicurezza: 'certo' },
    'fuori dal nome della zona sì');
});

test('scelta: den e vit di un vino nuovo, presi dalla scheda che si guardava', () => {
  const dati = datiProva();
  assert.deepEqual(scelta('Il mio Pecorino', { den: 'terre-di-chieti', tipologia: 'bianco' }, dati),
    { den: { id: 'terre-di-chieti', sicurezza: 'certo', manuale: true }, vit: { id: 'pecorino', sicurezza: 'certo' }, tipologia: 'bianco' });
  assert.equal(scelta('Boh', { den: 'terre-di-chieti' }, dati).tipologia, null, 'sono due: non si tira a indovinare');
  assert.equal(scelta('Boh', { den: 'chianti' }, dati).tipologia, 'rosso', 'ce n’è una sola');
  assert.deepEqual(scelta('Boh', { vit: 'pecorino' }, dati), { den: null, vit: { id: 'pecorino', sicurezza: 'certo', manuale: true }, tipologia: null });
});

// Con i dati veri: la zona scelta a mano, il nome com'è scritto sull'etichetta.
const aMano = (nome, den, tipologia = null) => { const v = scelta(nome, { den, tipologia }, datiVeri()); return [v.tipologia, v.vit?.id ?? null]; };
const corretto = (nome, den, altro = {}) => { const v = correzione({ nome, den: null, vit: null, tipologia: null, ...altro }, null, { den }, datiVeri()); return [v.tipologia, v.vit?.id ?? null]; };

test('a mano: il nome chiaro vince sulla zona', () => {
  for (const nota of [null, 'rosso']) assert.deepEqual(aMano('Barolo Rosé', 'barolo', nota), ['rosato', 'nebbiolo'], `guardava ${nota}`);
  assert.deepEqual(aMano('Barolo', 'barolo'), ['rosso', 'nebbiolo']);
  assert.deepEqual(aMano('Franciacorta rosé', 'franciacorta'), ['spumante', null], 'in una zona di spumanti il colore non dice che è fermo');
  assert.equal(aMano('Etna spumante', 'etna', 'rosso')[0], 'spumante');
  assert.equal(aMano('Etna Vigna Rossa', 'etna', 'bianco')[0], 'bianco', '"rossa" è un nome: vale la scheda che si guardava');
  assert.equal(aMano('Riserva di Dora', 'etna', 'rosato')[0], 'rosato');
  assert.deepEqual(corretto('Barolo Rosé', 'barolo', { tipologia: 'rosso' }), ['rosato', 'nebbiolo']);
  assert.deepEqual(corretto('Barolo', 'barolo'), [null, 'nebbiolo'], 'la zona ne fa uno solo: lo dice già la scheda');
  assert.equal(corretto('Riserva di Dora', 'etna', { tipologia: 'rosato' })[0], 'rosato', 'possibile: resta');
  assert.equal(corretto('Riserva di Dora', 'barolo', { tipologia: 'bianco' })[0], null, 'il Barolo bianco non c’è');
});

test('a mano: l’uva della zona non si mette se è dell’altro colore', () => {
  for (const fai of [aMano, corretto]) {
    assert.deepEqual(fai('Etna bianco', 'etna'), ['bianco', null]);
    assert.deepEqual(fai('Etna rosso', 'etna'), ['rosso', 'nerello-mascalese']);
    assert.deepEqual(fai('Etna rosato', 'etna'), ['rosato', 'nerello-mascalese']);
    assert.deepEqual(fai('Etna bianco Carricante', 'etna'), ['bianco', 'carricante']);
    assert.deepEqual(fai('Nerello Mascalese bianco', 'etna'), ['bianco', 'nerello-mascalese'], 'scritta nel nome: si può fare');
  }
  assert.deepEqual(aMano('Riserva di Dora', 'etna', 'bianco'), ['bianco', null], 'guardava l’Etna bianco');
  assert.deepEqual(corretto('Riserva di Dora', 'etna', { tipologia: 'bianco' }), ['bianco', null]);
  const mia = { id: 'nerello-mascalese', sicurezza: 'certo', manuale: true };
  assert.deepEqual(correzione({ nome: 'Etna bianco', den: null, vit: mia, tipologia: null }, null, { den: 'etna' }, datiVeri()).vit, mia, 'scelta a mano: resta');
});

test('a mano: il nome della zona non dice l’uva', () => {
  for (const fai of [aMano, corretto]) {
    for (const [nome, den, uva] of [['Vino Nobile di Montepulciano', 'vino-nobile-di-montepulciano', 'sangiovese'], ['Rosso di Montepulciano', 'rosso-di-montepulciano', 'sangiovese'],
      ['Montepulciano d’Abruzzo', 'montepulciano-d-abruzzo', 'montepulciano'], ['Montepulciano della casa', 'terre-di-chieti', 'montepulciano']]) assert.equal(fai(nome, den)[1], uva, nome);
  }
});

test('a mano come nel catalogo: stesso nome e stessa zona, stesso tipo e stessa uva', () => {
  const dati = datiVeri();
  const diversi = [];
  let provati = 0;
  for (const { codice, nome, den } of dati.catalogo) {
    const voce = voceDaProdotto({ code: codice, product_name: nome, categories_tags: ['en:wines'] }, dati);
    if (voce?.den?.sicurezza !== 'certo' || voce.den.id !== den?.id) continue;
    provati++;
    const { tipologie } = dati.mappaDen.get(den.id);
    const atteso = [voce.tipologia ?? (tipologie.length === 1 ? tipologie[0] : null), voce.vit?.id ?? null];
    if (String(aMano(nome, den.id)) !== String(atteso)) diversi.push(`${nome}: ${aMano(nome, den.id)}, nel catalogo ${atteso}`);
  }
  assert.ok(provati > 1000, String(provati));
  assert.deepEqual(diversi, []);
});

// ── Un nome nuovo ──

test('un nome nuovo: zona, uva e tipo si rifanno dal nome, come per un vino del catalogo', () => {
  const dati = datiVeri();
  assert.deepEqual(rinomina({ nome: 'Rosso Conreo', den: null, vit: null, tipologia: 'rosso' }, 'Rosso Conero', dati),
    { den: { id: 'rosso-conero', sicurezza: 'certo' }, vit: { id: 'montepulciano', sicurezza: 'certo' }, tipologia: 'rosso' });
  assert.deepEqual(rinomina({ nome: 'Rosso Conero', den: { id: 'rosso-conero', sicurezza: 'certo' }, vit: { id: 'montepulciano', sicurezza: 'certo' }, tipologia: 'rosso' },
    'Vino di casa', dati), { den: null, vit: null, tipologia: 'rosso' }, 'il tipo che si sapeva resta, se il nome non dice un altro colore');
  assert.equal(rinomina({ nome: 'Vino di casa', den: null, vit: null, tipologia: 'rosso' }, 'Bianco di casa', dati).tipologia, 'bianco', 'il nome chiaro vince');
});

test('un nome nuovo: quello che è scelto a mano resta', () => {
  const dati = datiVeri();
  const zona = { id: 'rosso-conero', sicurezza: 'certo', manuale: true };
  assert.deepEqual(rinomina({ nome: 'Rosso Conreo', den: zona, vit: { id: 'montepulciano', sicurezza: 'certo' }, tipologia: 'rosso' }, 'Il nostro rosso', dati),
    { den: zona, vit: { id: 'montepulciano', sicurezza: 'certo' }, tipologia: 'rosso' }, 'come quando si sceglie la zona: scelta()');
  assert.deepEqual(rinomina({ nome: 'X', den: NESSUNA, vit: null, tipologia: 'rosso' }, 'Chianti Classico', dati).den, NESSUNA, '"Non lo so" resta');
  const uva = { id: 'pecorino', sicurezza: 'certo', manuale: true };
  const v = rinomina({ nome: 'Bianco', den: null, vit: uva, tipologia: 'bianco' }, 'Offida Pecorino', dati);
  assert.deepEqual([v.den, v.vit], [{ id: 'offida', sicurezza: 'certo' }, uva], 'la zona no: non era scelta a mano');
});
