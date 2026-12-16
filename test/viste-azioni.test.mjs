import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, casaFinta, disegnaVista, finche, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { ricorda } from '../js/trovati.js';

const VERDICCHIO = '8000000000102'; // zona e uva probabili
const scheda = (opzioni, ...parametri) => disegnaVista('scheda', parametri.length ? parametri : ['catalogo', CODICE_PECORINO], opzioni);
const azioni = (doc) => doc.querySelector('.azioni');
const quante = (doc) => testoDi(azioni(doc).querySelector('output'));
const annulla = (doc) => doc.querySelector('body > .striscia.annulla');
const zitta = async (fai) => {
  const vera = console.error;
  const detti = [];
  console.error = (...a) => detti.push(a.join(' '));
  try { await fai(); await passa(); } finally { console.error = vera; }
  return detti.join('\n');
};

test('i tasti ci sono solo nella casa; senza progetto niente, senza accesso una riga sola', async () => {
  assert.equal(azioni(await scheda({})), null);
  const fuori = await scheda({ accesso: { stato: 'pronto' } });
  assert.equal(azioni(fuori), null);
  assert.equal(testoDi(fuori.querySelector('a.invito[href="#accesso"]')), 'Entra per salvare i vini');
  assert.equal((await scheda({ accesso: { stato: 'in-arrivo' } })).querySelector('.invito'), null, 'non si sa ancora');
  assert.equal((await scheda({ accesso: { stato: 'pronto' }, utente: { uid: 'io' }, casa: { attesa: true } })).querySelector('.invito'), null);
  assert.match(testoDi((await scheda({ accesso: { stato: 'pronto' }, utente: { uid: 'io' }, casa: null })).querySelector('.invito')), /Apri la casa/);
  const dentro = await scheda(casaFinta());
  assert.equal(dentro.querySelector('.invito'), null);
  const t = testoDi(azioni(dentro));
  for (const x of ['Aggiungi alla lista', 'L’abbiamo comprato', 'L’ho assaggiato', 'In casa']) assert.ok(t.includes(x), x);
  assert.equal(tasto(azioni(dentro), /assaggiato/).getAttribute('href'), `#assaggio/${CODICE_PECORINO}`);
  assert.equal(quante(dentro), '0');
  const sezioni = [...dentro.querySelectorAll('main section')].map((s) => s.className);
  assert.equal(sezioni.indexOf('azioni'), 1, 'subito sotto il vino');
  assert.doesNotMatch(testoDi(dentro.body), /Per te|Per voi/, 'arrivano al Task 22');
});

test('aggiungi alla lista: si vede subito, un tocco solo, e "In lista" solo quando è salvato', async () => {
  let finisci;
  let chiamate = 0;
  const c = casaFinta();
  const vera = c.archivio.salvaVino;
  c.archivio.salvaVino = (...a) => { chiamate++; return new Promise((r) => { finisci = () => r(vera(...a)); }); };
  const doc = await scheda(c);
  const toccaTutto = () => { for (const b of azioni(doc).querySelectorAll('button:not([aria-label])')) b.click(); }; // il contatore invece conta sempre
  tasto(azioni(doc), /Aggiungi alla lista/).click();
  assert.match(testoDi(azioni(doc)), /Salvo…/);
  assert.doesNotMatch(testoDi(azioni(doc)), /In lista/);
  assert.equal(quante(doc), '0');
  toccaTutto();
  await doc.ridisegna(); // intanto è cambiato altro: il tasto resta fermo
  assert.match(testoDi(azioni(doc)), /Salvo…/);
  toccaTutto();
  assert.equal(chiamate, 1, 'nessun altro salvataggio');
  finisci();
  await passa();
  assert.deepEqual([c.vini[0].id, c.vini[0].stato, c.vini[0].inCasa, c.vini[0].aggiuntoDa], [CODICE_PECORINO, 'in-lista', 0, 'io']);
  assert.match(testoDi(azioni(doc)), /In lista/);
  assert.doesNotMatch(testoDi(azioni(doc)), /Salvo|Aggiungi alla lista/);
});

test('se non si salva lo si dice, e si può riprovare', async () => {
  let prove = 0;
  const doc = await scheda(casaFinta({ cambia: { salvaVino: async () => { prove++; throw Object.assign(new Error('segreto'), { code: 'invalid-argument' }); } } }));
  const detti = await zitta(() => tasto(azioni(doc), /comprato/).click());
  assert.match(testoDi(azioni(doc).querySelector('[role="alert"]')), /Non sono riuscito a salvare/);
  assert.doesNotMatch(detti, /segreto/);
  assert.equal(quante(doc), '0');
  await zitta(() => tasto(azioni(doc), /comprato/).click());
  assert.equal(prove, 2);
});

test('comprato: una bottiglia in più; si annulla, e poi si rimette in lista', async () => {
  const c = casaFinta({ vini: [vinoProva(CODICE_PECORINO, { codice: CODICE_PECORINO, stato: 'in-lista', inCasa: 1 })] });
  const doc = await scheda(c);
  const ora = () => [c.vini[0].stato, c.vini[0].inCasa];
  tasto(azioni(doc), /comprato/).click();
  await passa();
  assert.deepEqual(ora(), ['comprato', 2]);
  assert.equal(quante(doc), '2');
  assert.equal(tasto(azioni(doc), /abbiamo comprato/), undefined, 'un secondo tocco non ne conta un’altra');
  tasto(annulla(doc), /Annulla/).click();
  await passa();
  assert.deepEqual(ora(), ['in-lista', 1]);
  assert.equal(annulla(doc), null);
  assert.equal(quante(doc), '1');
  tasto(azioni(doc), /comprato/).click();
  await passa();
  tasto(azioni(doc), /Rimetti in lista/).click();
  await passa();
  assert.deepEqual(ora(), ['in-lista', 2]);
  assert.ok(c.scritto.every(([f]) => f === 'aggiornaVino'), 'salvaVino non riporta indietro lo stato');
});

test('togli dalla lista: torna "visto", e per qualche secondo si annulla', async () => {
  const c = casaFinta({ vini: [vinoProva(CODICE_PECORINO, { codice: CODICE_PECORINO, stato: 'in-lista' })] });
  const doc = await scheda(c);
  tasto(azioni(doc), /Togli dalla lista/).click();
  await passa();
  assert.equal(c.vini[0].stato, 'visto');
  assert.ok(tasto(azioni(doc), /Aggiungi alla lista/));
  assert.ok(annulla(doc).querySelector('[role="status"]'));
  tasto(annulla(doc), /Annulla/).click();
  await passa();
  assert.equal(c.vini[0].stato, 'in-lista');
});

test('in casa: più e meno, mai sotto zero; anche per un vino non ancora salvato', async () => {
  const c = casaFinta();
  const doc = await scheda(c);
  const piu = () => tasto(azioni(doc), /Una in più/);
  const meno = () => tasto(azioni(doc), /Una in meno/);
  assert.equal(meno().disabled, true);
  piu().focus();
  piu().click();
  await passa();
  assert.deepEqual([c.vini[0].stato, c.vini[0].inCasa, quante(doc)], ['visto', 1, '1']);
  assert.equal(document.activeElement, piu(), 'il fuoco resta sul tasto');
  piu().click();
  await passa();
  assert.equal(quante(doc), '2');
  for (let i = 0; i < 2; i++) { meno().click(); await passa(); }
  assert.deepEqual([c.vini[0].inCasa, quante(doc), meno().disabled], [0, '0', true]);
});

test('un vino solo, una scheda sola: il codice del catalogo mostra quello della casa', async () => {
  const mio = vinoProva(CODICE_PECORINO, { codice: CODICE_PECORINO, nome: 'Nome corretto', produttore: 'Zio', inCasa: 3, den: { id: 'prosecco', sicurezza: 'certo', manuale: true } });
  for (const p of [['catalogo', CODICE_PECORINO], ['casa', CODICE_PECORINO]]) {
    const doc = await scheda(casaFinta({ vini: [mio] }), ...p);
    assert.equal(testoDi(doc.querySelector('h1')), 'Nome corretto');
    assert.equal(testoDi(doc.querySelector('.produttore')), 'Zio');
    assert.match(testoDi(doc.querySelector('.dati-vino')), /Prosecco/);
    assert.match(testoDi(doc.body), /13,5 % vol/, 'i gradi li sa il catalogo');
    assert.match(testoDi(doc.querySelector('.fonti')), /Open Food Facts/);
    assert.equal(quante(doc), '3');
    assert.ok(doc.querySelector('.foto img'));
  }
});

test('collegamento probabile: "Non è questo"; scelto a mano: certo, e si dice che l’avete scelto voi', async () => {
  const doc = await scheda(casaFinta(), 'catalogo', VERDICCHIO);
  const link = [...doc.querySelectorAll('.etichetta .avviso a')].map((a) => a.getAttribute('href'));
  assert.deepEqual(link, [`#correggi/catalogo/${VERDICCHIO}/den`, `#correggi/catalogo/${VERDICCHIO}/vit`]);
  assert.equal((await scheda({}, 'catalogo', VERDICCHIO)).querySelector('a[href^="#correggi"]'), null, 'senza casa non si può salvare');
  const manuale = { id: 'prosecco', sicurezza: 'certo', manuale: true };
  const mio = await scheda(casaFinta({ vini: [vinoProva(VERDICCHIO, { codice: VERDICCHIO, den: manuale, vit: { id: null, manuale: true } })] }), 'catalogo', VERDICCHIO);
  assert.equal(mio.querySelector('.etichetta .avviso'), null);
  assert.match(testoDi(mio.querySelector('.fonti')), /Denominazione: scelta da voi/);
  assert.match(testoDi(mio.querySelector('.fonti')), /Vitigno: tolto da voi/);
  const certo = await scheda(casaFinta());
  assert.ok(certo.querySelector(`.fonti a[href="#correggi/catalogo/${CODICE_PECORINO}/den"]`), 'anche il certo può essere sbagliato');
});

test('vino sconosciuto, nella casa: si sceglie la zona o l’uva', async () => {
  const doc = await scheda(casaFinta({ vini: [vinoProva('x', { nome: 'Boh' })] }), 'casa', 'x');
  assert.ok(doc.querySelector('a.tasto[href="#correggi/casa/x"]'));
});

test('miniatura: al posto della bottiglia disegnata quando non c’è la foto; solo se è un’immagine', async () => {
  const con = async (miniatura, codice = null) => (await scheda(casaFinta({ vini: [vinoProva('x', { codice, miniatura: null, tipologia: 'rosso' })].map((v) => ({ ...v, miniatura })) }), 'casa', 'x')).querySelector('.foto');
  const foto = await con('data:image/jpeg;base64,AAAA');
  assert.equal(foto.querySelector('img').getAttribute('src'), 'data:image/jpeg;base64,AAAA');
  assert.equal(foto.querySelector('svg'), null);
  assert.equal(foto.querySelector('img').hidden, false);
  assert.ok((await con(null)).querySelector('svg'));
  assert.equal((await con('javascript:alert(1)')).querySelector('img'), null);
  const due = [...(await con('data:image/jpeg;base64,AAAA', CODICE_PECORINO)).querySelectorAll('img')];
  assert.deepEqual(due.map((i) => [i.src.slice(0, 5), i.hidden]), [['data:', false], ['https', true]], 'finché non arriva quella del catalogo');
  due[1].dispatchEvent(new window.Event('load'));
  assert.equal(document.querySelector('.foto img'), due[1]);
  assert.equal(document.querySelectorAll('.foto img').length, 1);
});

test('denominazione o vitigno: "Aggiungi alla lista" passa dal modulo', async () => {
  const den = await scheda(casaFinta(), 'den', 'terre-di-chieti', 'bianco');
  assert.equal(tasto(azioni(den), /Aggiungi alla lista/).getAttribute('href'), '#nuovo/scheda/den/terre-di-chieti/bianco');
  assert.equal(azioni(den).querySelector('.contatore'), null);
  assert.equal(tasto(azioni(await scheda(casaFinta(), 'vit', 'pecorino')), /Aggiungi/).getAttribute('href'), '#nuovo/scheda/vit/pecorino');
  assert.equal(azioni(await scheda({}, 'den', 'chianti')), null);
});

test('un vino trovato in diretta si salva da solo, in sottofondo e una volta sola', async () => {
  const voce = { codice: '4006381333931', nome: 'Trovato', marca: 'Prova', formato: null, gradi: null, tipologia: 'bianco', den: null, vit: null, foto: null };
  ricorda(voce);
  const c = casaFinta();
  const doc = await scheda(c, 'catalogo', voce.codice);
  await doc.ridisegna();
  await passa();
  assert.deepEqual(c.scritto.map(([f, casaId, v]) => [f, casaId, v.codice, v.stato, v.produttore]), [['salvaVino', 'c', voce.codice, 'visto', 'Prova']]);
  const inAttesa = casaFinta({ caricati: false, casa: { id: 'seconda', membri: ['io'], nomi: {} } });
  await scheda(inAttesa, 'catalogo', voce.codice);
  assert.deepEqual(inAttesa.scritto, [], 'non si sa ancora se c’è già');
  await scheda({ accesso: { stato: 'pronto' } }, 'catalogo', voce.codice);
  const delCatalogo = casaFinta();
  await scheda(delCatalogo);
  assert.deepEqual(delCatalogo.scritto, [], 'quelli del catalogo solo con un tasto');
  const fallita = casaFinta({ cambia: { salvaVino: async () => { throw Object.assign(new Error('x'), { code: 'x' }); } }, casa: { id: 'terza', membri: ['io'], nomi: {} } });
  await zitta(async () => assert.doesNotMatch(testoDi((await scheda(fallita, 'catalogo', voce.codice)).body), /Non sono riuscito/));
  assert.equal(fallita.scritto.length, 1);
});

test('se il salvataggio in sottofondo non riesce, riaprendo la scheda si riprova', async () => {
  const voce = { codice: '4006381333931', nome: 'Trovato', marca: 'Prova', formato: null, gradi: null, tipologia: 'bianco', den: null, vit: null, foto: null };
  ricorda(voce);
  let rotto = true;
  const c = casaFinta({ casa: { id: 'quarta', membri: ['io', 'lei'], nomi: {} } });
  const vera = c.archivio.salvaVino;
  c.archivio.salvaVino = (...a) => (rotto ? Promise.reject(Object.assign(new Error('x'), { code: 'x' })) : vera(...a));
  await zitta(() => scheda(c, 'catalogo', voce.codice));
  assert.equal(c.vini.length, 0);
  rotto = false;
  const doc = await scheda(c, 'catalogo', voce.codice);
  await passa();
  assert.deepEqual(c.vini.map((v) => v.codice), [voce.codice]);
  await doc.ridisegna();
  assert.equal(c.scritto.length, 1, 'poi basta');
});

// ── In due sullo stesso vino ── Un tocco cambia solo quello che si è toccato, partendo dai dati di adesso.

/** La scheda di un vino della casa nell'app intera; `lei` è l'altra persona. */
async function inDue(altro, tempi) {
  const c = casaFinta({ vini: [vinoProva('rosso', { tipologia: 'rosso', ...altro })] });
  const doc = await appFinta('#scheda/casa/rosso', c, tempi);
  await finche(() => azioni(doc));
  const [v] = c.vini;
  return { c, doc, v, ora: () => [v.stato, v.inCasa], lei: (cambia) => doc.altra('rosso', cambia), tocca: (re) => tasto(azioni(doc), re).click(), annullo: () => tasto(annulla(doc), /Annulla/).click() };
}

test('contatore: sei tocchi veloci fanno sei, si vedono subito, e la bottiglia che intanto toglie l’altra persona conta', async () => {
  const { c, doc, v, lei, tocca } = await inDue({ stato: 'comprato', inCasa: 1 }, { prima: { aggiornaVino: 40 }, dopo: { aggiornaVino: 20 } });
  for (let i = 1; i <= 6; i++) {
    tocca(/Una in più/);
    assert.equal(quante(doc), String(1 + i));
    await passa(10);
  }
  lei((x) => { x.inCasa--; });
  await passa(150);
  assert.equal(v.inCasa, 6);
  await finche(() => quante(doc) === '6');
  assert.ok(c.scritto.every(([, , , campi]) => !('inCasa' in campi)), 'mai il numero intero');
});

test('contatore: anche per un vino che nella casa non c’è ancora nessun tocco si perde; meno si ferma a zero', async () => {
  const c = casaFinta();
  const doc = await appFinta(`#scheda/catalogo/${CODICE_PECORINO}`, c, { prima: { salvaVino: 40 } });
  await finche(() => azioni(doc));
  for (let i = 1; i <= 6; i++) { tasto(azioni(doc), /Una in più/).click(); assert.equal(quante(doc), String(i)); await passa(5); }
  await finche(() => c.vini[0]?.inCasa === 6);
  await passa(60);
  assert.deepEqual([c.vini.length, c.vini[0].inCasa, quante(doc)], [1, 6, '6']);
  for (let i = 0; i < 8; i++) tasto(azioni(doc), /Una in meno/).click();
  await passa(60);
  assert.deepEqual([c.vini[0].inCasa, quante(doc)], [0, '0']);
});

test('lo stato nuovo si vede subito, e il tocco dopo conta anche se si sta ancora salvando', async () => {
  const { doc, ora, lei, tocca } = await inDue({ stato: 'in-lista' }, { prima: { aggiornaVino: 40 } });
  tocca(/Togli dalla lista/);
  assert.ok(tasto(azioni(doc), /Aggiungi alla lista/), 'subito');
  tocca(/abbiamo comprato/);
  assert.ok(tasto(azioni(doc), /Rimetti in lista/));
  assert.equal(quante(doc), '1');
  lei((v) => { v.inCasa += 2; });
  await passa(120);
  assert.deepEqual(ora(), ['comprato', 3]);
  await finche(() => quante(doc) === '3');
});

test('se non si salva, lo stato torna quello di prima e lo si dice', async () => {
  const c = casaFinta({ vini: [vinoProva('rosso', { stato: 'in-lista', inCasa: 1 })], cambia: { aggiornaVino: async () => { throw Object.assign(new Error('x'), { code: 'x' }); } } });
  const doc = await appFinta('#scheda/casa/rosso', c, { prima: { aggiornaVino: 20 } });
  await finche(() => azioni(doc));
  await zitta(async () => {
    tasto(azioni(doc), /abbiamo comprato/).click();
    assert.ok(tasto(azioni(doc), /Rimetti in lista/));
    await passa(50);
  });
  assert.match(testoDi(azioni(doc).querySelector('[role="alert"]')), /Non sono riuscito a salvare/);
  assert.match(testoDi(azioni(doc)), /In lista/);
  assert.equal(quante(doc), '1');
  assert.equal(annulla(doc), null, 'non c’è niente da annullare');
});

test('"Annulla": lo stato torna solo se è ancora quello messo da me; le bottiglie si disfano comunque', async () => {
  // Tolgo dalla lista, lei lo compra: il suo acquisto resta.
  const a = await inDue({ stato: 'in-lista' });
  a.tocca(/Togli dalla lista/);
  await passa(20);
  a.lei((v) => Object.assign(v, { stato: 'comprato', inCasa: 1 }));
  a.annullo();
  await passa(20);
  assert.deepEqual(a.ora(), ['comprato', 1]);
  // Lo compro, lei lo rimette in lista: resta in lista, e la mia bottiglia si toglie.
  const b = await inDue({ stato: 'visto' });
  b.tocca(/abbiamo comprato/);
  await passa(20);
  b.lei((v) => { v.stato = 'in-lista'; });
  b.annullo();
  await passa(20);
  assert.deepEqual(b.ora(), ['in-lista', 0]);
  // Lo compriamo tutti e due: annullo il mio, il suo resta.
  const e = await inDue({ stato: 'in-lista' });
  e.tocca(/abbiamo comprato/);
  await passa(20);
  e.lei((v) => Object.assign(v, { stato: 'comprato', inCasa: 2 }));
  e.annullo();
  await passa(20);
  assert.deepEqual(e.ora(), ['comprato', 1]);
  // Lo compro, lei ne aggiunge due: tolgo solo la mia, e le sue sono comprate davvero.
  const d = await inDue({ stato: 'in-lista' });
  d.tocca(/abbiamo comprato/);
  await passa(20);
  d.lei((v) => { v.inCasa += 2; });
  d.annullo();
  await passa(20);
  assert.deepEqual(d.ora(), ['comprato', 2]);
});

test('"Togli dalla lista" con una bottiglia in casa, anche se l’ha appena messa l’altra persona: resta tra i comprati', async () => {
  const { doc, ora, lei, tocca, annullo } = await inDue({ stato: 'in-lista' });
  lei((v) => { v.inCasa = 1; });
  tocca(/Togli dalla lista/);
  await passa(20);
  assert.deepEqual(ora(), ['comprato', 1]);
  assert.match(testoDi(annulla(doc)), /Tolto dalla lista/);
  annullo();
  await passa(20);
  assert.deepEqual(ora(), ['in-lista', 1]);
});

test('un "Annulla" che finisce non porta via quello di un’altra mossa', async () => {
  const dopo = { aggiornaVino: 0 };
  const { doc, ora, tocca, annullo } = await inDue({ stato: 'in-lista' }, { dopo });
  const striscia = () => testoDi(annulla(doc) ?? document.createElement('p'));
  tocca(/abbiamo comprato/);
  await finche(() => annulla(doc));
  await passa(20);
  dopo.aggiornaVino = 60;
  annullo(); // questo ci mette un po'
  await passa(15);
  dopo.aggiornaVino = 0;
  tocca(/Togli dalla lista/);
  await finche(() => /Tolto dalla lista/.test(striscia()));
  await passa(80);
  assert.match(striscia(), /Tolto dalla lista/);
  assert.deepEqual(ora(), ['visto', 0]);
});
