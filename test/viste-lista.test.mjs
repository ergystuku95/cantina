import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, casaFinta, disegnaVista, dito, finche, passa, quando, tasto, testoDi, vinoProva } from './aiuti-dom.mjs';

const lista = (opzioni, ...parametri) => disegnaVista('lista', parametri, opzioni);
const righe = (doc) => [...doc.querySelectorAll('.riga-lista')].map(testoDi);
const nomi = (doc) => [...doc.querySelectorAll('.riga-lista .nome')].map(testoDi);
const schede = (doc) => [...doc.querySelectorAll('.schede button')].map(testoDi);
const riga = (doc, nome) => [...doc.querySelectorAll('.riga-lista')].find((r) => testoDi(r).includes(nome));
const annulla = (doc) => tasto(doc.querySelector('.striscia.annulla'), /Annulla/);

const VINI = () => [
  vinoProva('a', { nome: 'Rosso da comprare', produttore: 'Zio', stato: 'in-lista', prezzo: 8.5, negozio: 'Bottega', tipologia: 'rosso', aggiuntoDa: 'lei' }),
  vinoProva('b', { nome: 'Bianco comprato', stato: 'comprato', inCasa: 2, tipologia: 'bianco' }),
  vinoProva('c', { nome: 'Rosso bevuto', stato: 'comprato', tipologia: 'rosso' }),
  vinoProva('d', { nome: 'Bianco bevuto', inCasa: 1, tipologia: 'bianco' }),
];
const ASSAGGI = () => [assaggioProva('c', { voto: 'adoro' }), assaggioProva('c', { autore: 'lei', voto: 'no' }), assaggioProva('d', { autore: 'lei', voto: 'adoro', data: '2026-11-20' })];
const piena = () => casaFinta({ vini: VINI(), assaggi: ASSAGGI() });

test('quattro schede con quanti sono; la prima è "Da comprare"', async () => {
  const doc = await lista(piena());
  assert.equal(testoDi(doc.querySelector('h1')), 'La nostra lista');
  assert.deepEqual(schede(doc), ['Da comprare 1', 'Comprati 1', 'Assaggiati 2', 'In casa 2']);
  assert.equal(testoDi(doc.querySelector('.schede [aria-pressed="true"]')), 'Da comprare 1');
  assert.deepEqual(nomi(doc), ['Rosso da comprare']);
  assert.equal(doc.querySelector('.riga-lista a.vino').getAttribute('href'), '#scheda/casa/a');
  assert.ok(doc.querySelector('.riga-lista .goccia.t-rosso'));
  for (const x of ['Zio', '8,50 €', 'Bottega', 'Aggiunto da Dora']) assert.ok(righe(doc)[0].includes(x), x);
  assert.deepEqual(nomi(await lista(piena(), 'boh')), ['Rosso da comprare'], 'una scheda che non esiste');
});

test('cambiare scheda cambia l’indirizzo senza riempire la cronologia', async () => {
  const andati = [];
  const doc = await lista({ ...piena(), vai: (...x) => andati.push(x) });
  tasto(doc, /In casa/).click();
  assert.deepEqual(andati, [['#lista/in-casa', { sostituisci: true }]]);
});

test('comprati: da assaggiare o da rimettere in lista', async () => {
  const c = piena();
  const doc = await lista(c, 'comprati');
  assert.deepEqual(nomi(doc), ['Bianco comprato']);
  assert.match(righe(doc)[0], /2 in casa/);
  assert.equal(tasto(riga(doc, 'Bianco'), /assaggiato/).getAttribute('href'), '#assaggio/b');
  tasto(riga(doc, 'Bianco'), /Rimetti in lista/).click();
  await passa();
  assert.equal(c.vini[1].stato, 'in-lista');
});

test('assaggiati: i due voti, e gli ultimi in alto', async () => {
  const doc = await lista(piena(), 'assaggiati');
  assert.deepEqual(nomi(doc), ['Bianco bevuto', 'Rosso bevuto']);
  assert.match(righe(doc)[1], /Tu: Lo adoro.*Dora: Non mi piace/);
  assert.match(righe(doc)[0], /Dora: Lo adoro/);
  assert.doesNotMatch(righe(doc)[0], /Tu:/);
  const senza = casaFinta({ vini: VINI(), assaggi: ASSAGGI(), nomi: {} });
  assert.match(righe(await lista(senza, 'assaggiati'))[0], /L’altra persona: Lo adoro/);
});

test('in casa: il contatore, e finire l’ultima si annulla', async () => {
  const c = piena();
  const doc = await lista(c, 'in-casa');
  assert.equal(testoDi(riga(doc, 'Bianco bevuto').querySelector('output')), '1');
  tasto(riga(doc, 'Bianco bevuto'), /Una in meno/).click();
  await passa();
  assert.equal(c.vini[3].inCasa, 0);
  await doc.ridisegna();
  assert.deepEqual(nomi(doc), ['Bianco comprato']);
  annulla(doc).click();
  await passa();
  assert.equal(c.vini[3].inCasa, 1);
  await doc.ridisegna();
  tasto(riga(doc, 'Bianco comprato'), /Una in più/).click();
  await passa();
  assert.equal(c.vini[1].inCasa, 3);
});

test('da comprare: "Comprato" e "Togli", con "Annulla"', async () => {
  const c = piena();
  const doc = await lista(c);
  tasto(riga(doc, 'Rosso'), /comprato/).click();
  await passa();
  assert.deepEqual([c.vini[0].stato, c.vini[0].inCasa], ['comprato', 1]);
  annulla(doc).click();
  await passa();
  assert.deepEqual([c.vini[0].stato, c.vini[0].inCasa], ['in-lista', 0]);
  await doc.ridisegna();
  tasto(riga(doc, 'Rosso'), /^Togli/).click();
  await passa();
  assert.equal(c.vini[0].stato, 'visto');
});

test('un salvataggio che fallisce si vede', async () => {
  const c = casaFinta({ vini: VINI(), cambia: { aggiornaVino: async () => { throw Object.assign(new Error('x'), { code: 'x' }); } } });
  const doc = await lista(c);
  const vera = console.error;
  console.error = () => {};
  try { tasto(riga(doc, 'Rosso'), /comprato/).click(); await passa(); } finally { console.error = vera; }
  assert.match(testoDi(doc.querySelector('main [role="alert"]')), /Non sono riuscito a salvare/);
});

test('filtri degli assaggiati: voto, vino, di chi; si vede che sono accesi, e restano tornando indietro', async () => {
  const doc = await lista(piena(), 'assaggiati');
  const filtri = () => doc.querySelector('details.filtri');
  const tocca = (re) => tasto(filtri(), re).click();
  assert.equal(filtri().open, false);
  assert.equal(filtri().querySelector('[aria-pressed="true"]'), null);
  tocca(/^Lo adoro$/);
  assert.deepEqual(nomi(doc), ['Bianco bevuto', 'Rosso bevuto']);
  tocca(/^Tu$/);
  assert.deepEqual(nomi(doc), ['Rosso bevuto']);
  assert.match(testoDi(filtri().querySelector('summary')), /Lo adoro.*Tu/);
  assert.deepEqual(schede(doc)[2], 'Assaggiati 2', 'quanti sono in tutto');
  await doc.ridisegna();
  assert.deepEqual(nomi(doc), ['Rosso bevuto']);
  tocca(/^Bianco$/);
  assert.deepEqual(nomi(doc), []);
  assert.match(testoDi(doc.body), /Nessun vino con questi filtri/);
  tasto(doc, /Togli i filtri/).click();
  assert.deepEqual(nomi(doc), ['Bianco bevuto', 'Rosso bevuto']);
  tocca(/^Dora$/);
  tocca(/^Dora$/);
  assert.equal(filtri().querySelector('[aria-pressed="true"]'), null, 'un secondo tocco lo spegne');
  tocca(/Tutti e due/);
  assert.deepEqual(nomi(doc), ['Rosso bevuto']);
  assert.equal((await lista(piena(), 'in-casa')).querySelector('details.filtri'), null);
  const sola = await lista(casaFinta({ membri: ['io'], vini: VINI(), assaggi: [assaggioProva('c')] }), 'assaggiati');
  assert.equal(tasto(sola, /Tutti e due/), undefined, 'da soli non serve');
});

test('scheda vuota: una frase e un tasto utile', async () => {
  for (const s of ['da-comprare', 'comprati', 'assaggiati', 'in-casa']) {
    const doc = await lista(casaFinta(), s);
    assert.deepEqual(righe(doc), []);
    assert.ok(doc.querySelector('.vuota p'), s);
    assert.ok(doc.querySelector('.vuota a.tasto'), s);
    assert.equal(doc.querySelector('details.filtri'), null);
  }
  const doc = await lista(casaFinta({ vini: [vinoProva('a', { stato: 'in-lista' })] }), 'comprati');
  assert.equal(tasto(doc.querySelector('.vuota'), /da comprare/i).getAttribute('href'), '#lista/da-comprare');
});

test('senza accesso, senza casa, o mentre arriva: mai una lista vuota che non è vera', async () => {
  const testo = async (opzioni) => testoDi((await lista(opzioni)).body);
  assert.match(await testo({}), /arriva presto/);
  const fuori = await lista({ accesso: { stato: 'pronto' } });
  assert.ok(fuori.querySelector('a.tasto[href="#accesso"]'));
  assert.match(await testo({ accesso: { stato: 'in-arrivo' } }), /Un attimo/);
  assert.match(await testo({ ...casaFinta(), caricati: false }), /Un attimo/);
  assert.match(await testo({ ...casaFinta(), casa: null }), /serve la casa/);
  assert.match(await testo({ ...casaFinta(), casa: { attesa: true }, accesso: { stato: 'guasto' } }), /account/);
  for (const o of [{}, { ...casaFinta(), caricati: false }]) assert.equal((await lista(o)).querySelector('.schede, .vuota'), null);
});

test('nomi, negozi e produttori restano testo; i collegamenti probabili non colorano la goccia', async () => {
  const vini = [vinoProva('a', { nome: '<img src=x>', produttore: '<b>x</b>', negozio: '<i>x</i>', stato: 'in-lista', aggiuntoDa: 'lei', vit: { id: 'pecorino', sicurezza: 'probabile' } })];
  const doc = await lista(casaFinta({ vini, nomi: { lei: '<u>lei</u>' } }));
  assert.equal(doc.querySelector('.riga-lista img, .riga-lista b, .riga-lista i, .riga-lista u'), null);
  assert.equal(doc.querySelector('.riga-lista .goccia').className, 'goccia');
});

test('i più recenti in alto: conta quando un vino è arrivato in lista, non quando è entrato nella casa', async () => {
  const c = casaFinta({ vini: [vinoProva('vecchio', { aggiunto: quando(1) }), vinoProva('nuovo', { stato: 'in-lista', aggiunto: quando(9) })] });
  await c.archivio.aggiornaVino('c', 'vecchio', { stato: 'in-lista' }); // lo mette in lista l'altra persona, adesso
  assert.deepEqual(nomi(await lista(c)), ['vecchio', 'nuovo']);
});

test('in lista un tocco si vede subito: il vino cambia scheda, e il contatore tiene il fuoco', async () => {
  const c = piena();
  const doc = await appFinta('#lista', c, { prima: { aggiornaVino: 30 } });
  await finche(() => doc.querySelector('.riga-lista'));
  tasto(riga(doc, 'Rosso'), /comprato/).click();
  assert.deepEqual(schede(doc), ['Da comprare 0', 'Comprati 2', 'Assaggiati 2', 'In casa 3']);
  doc.altra('a', (v) => { v.inCasa++; });
  await finche(() => c.vini[0].stato === 'comprato');
  assert.equal(c.vini[0].inCasa, 2);
  location.hash = '#lista/in-casa';
  await finche(() => riga(doc, 'Bianco bevuto'));
  const piu = () => tasto(riga(doc, 'Bianco bevuto'), /Una in più/);
  piu().focus();
  piu().click();
  assert.equal(testoDi(riga(doc, 'Bianco bevuto').querySelector('output')), '2');
  assert.equal(document.activeElement, piu());
  await passa(50);
});

// ── Sotto il dito ── Se la lista si ridisegna tra "giù" e "su", quel tocco va perso.
const piuDi = (doc, nome) => tasto(riga(doc, nome), /Una in più/);
async function inCasa(tempi) {
  const c = piena();
  const doc = await appFinta('#lista/in-casa', c, tempi);
  await finche(() => riga(doc, 'Bianco bevuto'));
  return { c, doc, v: c.vini[3], quante: () => testoDi(riga(doc, 'Bianco bevuto').querySelector('output')) };
}

test('la lista non si ridisegna sotto il dito quando finisce l’attesa dell’elenco nuovo, arrivato o no', async () => {
  for (const elenco of [20, 600]) {
    const { doc, v, quante } = await inCasa({ elenco });
    assert.ok(await dito(piuDi(doc, 'Bianco bevuto'), 5));
    await passa(240);
    assert.ok(await dito(piuDi(doc, 'Bianco bevuto'), 120), `il tasto è ancora quello, elenco dopo ${elenco} ms`);
    await finche(() => v.inCasa === 3);
    await finche(() => quante() === '3');
  }
});

test('sei tocchi veloci col dito nella lista fanno sei, anche se intanto l’altra persona ne toglie una', async () => {
  for (const tempi of [{ prima: { aggiornaVino: 30 } }, { elenco: 15 }, { prima: { aggiornaVino: 10 }, dopo: { aggiornaVino: 25 } }]) {
    const { doc, v, quante } = await inCasa(tempi);
    for (let i = 0; i < 6; i++) {
      assert.ok(await dito(piuDi(doc, 'Bianco bevuto'), 40), `tocco ${i + 1}, ${JSON.stringify(tempi)}`);
      if (i === 2) doc.altra('d', (x) => { x.inCasa--; });
      await passa(20);
    }
    await finche(() => v.inCasa === 6);
    await finche(() => quante() === '6');
  }
});
