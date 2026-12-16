import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casaFinta, disegnaVista, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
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
  const toccaTutto = () => { for (const b of azioni(doc).querySelectorAll('button')) b.click(); };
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

test('nomi e produttori salvati restano testo', async () => {
  const doc = await scheda(casaFinta({ vini: [vinoProva('x', { nome: '<img src=x onerror=alert(1)>', produttore: '<b>Zio</b>' })] }), 'casa', 'x');
  assert.equal(doc.querySelector('main h1 img, main .produttore b'), null);
});
