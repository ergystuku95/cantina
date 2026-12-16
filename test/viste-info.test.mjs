import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oggi } from '../js/assaggio.js';
import { appFinta, casaFinta, datiProva, disegnaVista, finche, tasto, testoDi } from './aiuti-dom.mjs';

const CODICE = 'AbCdEfGhIjKlMnOpQrStUvWxYz12';
const daSola = (cambia = {}, altro = {}) => casaFinta({ membri: ['io'], nomi: { io: 'Anna' }, cambia, ...altro });
const rifiuta = (codice) => async () => { throw Object.assign(new Error('dettagli interni'), { code: codice }); };
const zona = (doc) => doc.querySelector('[data-aggiungi-membro]');
function scrivi(doc, testo) {
  const campo = zona(doc).querySelector('input');
  campo.value = testo;
  campo.dispatchEvent(new window.Event('input', { bubbles: true }));
}
/** Il navigatore finto con cui un telefono condivide i file, o no. */
const navigatore = (altro = {}) => Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, ...altro }, configurable: true, writable: true });

test('info: con una persona sola si aggiunge l’altra; le fonti ci sono, parola per parola', async () => {
  const info = await disegnaVista('info', [], daSola());
  assert.ok(info.querySelector('[data-aggiungi-membro]'));
  assert.match(info.body.textContent, /Big Data Cogn\. Comput\. 2023, 7, 20/);
  assert.match(info.body.textContent, /ODbL/);
  assert.ok(testoDi(info.body).includes('de Azambuja, R.X.; Morais, A.J.; Filipe, V. X-Wines: A Wine Dataset for Recommender Systems and Machine Learning. Big Data Cogn. Comput. 2023, 7, 20'));
  assert.ok(info.querySelector('a[href="https://world.openfoodfacts.org/"]'));
  assert.ok(info.querySelector('a[href="https://opendatacommons.org/licenses/odbl/1-0/"]'));
  assert.match(info.body.textContent, /MASAF/);
  for (const a of info.querySelectorAll('a[href^="http"]')) assert.match(a.getAttribute('rel'), /noopener/);
});

test('info: in due non si aggiunge nessuno; senza accesso ci sono le fonti, non i dati di qualcuno', async () => {
  const due = await disegnaVista('info', [], casaFinta());
  assert.equal(zona(due), null);
  assert.ok(tasto(due, /^Scarica i miei dati$/));
  assert.equal(tasto(due, /^Il tuo account$/).getAttribute('href'), '#accesso');
  for (const opzioni of [{ accesso: { stato: 'pronto' } }, { accesso: { stato: 'in-arrivo' } }, { accesso: null }]) {
    const fuori = await disegnaVista('info', [], opzioni);
    assert.equal(testoDi(fuori.querySelector('h1')), 'Info');
    assert.equal(zona(fuori), null);
    assert.equal(tasto(fuori, /Scarica/), undefined);
    assert.match(fuori.body.textContent, /ODbL/);
  }
});

test('info: quanto è nuovo il catalogo, per esteso; prima che arrivi non si dice', async () => {
  const dati = datiProva((g) => { g.meta = { ...g.meta, aggiornato: '2026-12-16', controllato: '2026-12-20', vini: 3686 }; });
  assert.match(testoDi((await disegnaVista('info', [], { dati })).body), /3\.686 vini.*aggiornat\S* il 16 dicembre 2026/);
  let arriva;
  const doc = await (async () => {
    const avviata = appFinta('#info', casaFinta(), { carica: () => new Promise((r) => { arriva = r; }) });
    await finche(() => document.querySelector('h1')?.textContent === 'Info');
    return avviata;
  })();
  assert.doesNotMatch(testoDi(doc.body), /aggiornat\S* il/);
  arriva(dati);
  await finche(() => /16 dicembre 2026/.test(testoDi(doc.body)));
});

test('info: un codice sbagliato si dice subito, senza chiedere al server', async () => {
  const c = daSola();
  const doc = await disegnaVista('info', [], c);
  for (const [scritto, detto] of [['', /28 lettere e numeri/], ['abc', /28 lettere e numeri/], [`${CODICE.slice(0, 27)}-`, /28 lettere e numeri/]]) {
    scrivi(doc, scritto);
    tasto(zona(doc), /^Aggiungi alla casa$/).click();
    assert.match(testoDi(zona(doc).querySelector('[role=alert]')), detto);
    assert.equal(doc.activeElement, zona(doc).querySelector('input'));
  }
  const suo = await disegnaVista('info', [], daSola({}, { utente: { uid: CODICE, email: 'anna@example.com' } }));
  scrivi(suo, CODICE);
  tasto(zona(suo), /^Aggiungi alla casa$/).click();
  assert.match(testoDi(zona(suo).querySelector('[role=alert]')), /È il tuo codice/);
  assert.equal(c.scritto.length, 0);
});

test('info: si aggiunge dopo una conferma che dice cosa vedrà; ci si può ripensare', async () => {
  const c = daSola({ aggiungiMembro: async () => {} });
  const doc = await disegnaVista('info', [], c);
  scrivi(doc, `  ${CODICE.slice(0, 10)} ${CODICE.slice(10)}\n`); // incollato con degli spazi
  tasto(zona(doc), /^Aggiungi alla casa$/).click();
  assert.match(testoDi(zona(doc)), /Vedrà la lista e i tuoi voti/);
  assert.equal(doc.activeElement.tagName, 'H2');
  assert.equal(c.scritto.length, 0);
  tasto(zona(doc), /^Annulla$/).click();
  assert.equal(zona(doc).querySelector('input').value.replace(/\s/g, ''), CODICE, 'il codice resta scritto');
  tasto(zona(doc), /^Aggiungi alla casa$/).click();
  tasto(zona(doc), /^Sì, aggiungi$/).click();
  await finche(() => /Fatto: ora siete in due\./.test(testoDi(zona(doc))));
  assert.deepEqual(c.scritto, [['aggiungiMembro', 'c', CODICE]]);
  assert.equal(zona(doc).querySelector('input'), null);
});

test('info: se il server dice di no, solo che il codice non è autorizzato; per il resto si riprova', async () => {
  for (const [codice, detto] of [['permission-denied', 'Questo codice non è ancora autorizzato.'], ['unavailable', 'Non ci sono riuscito. Controlla la rete e riprova.']]) {
    const doc = await disegnaVista('info', [], daSola({ aggiungiMembro: rifiuta(codice) }));
    scrivi(doc, CODICE);
    tasto(zona(doc), /^Aggiungi alla casa$/).click();
    tasto(zona(doc), /^Sì, aggiungi$/).click();
    await finche(() => zona(doc).querySelector('[role=alert]')?.textContent);
    assert.equal(testoDi(zona(doc).querySelector('[role=alert]')), detto);
    assert.doesNotMatch(testoDi(doc.body), /dettagli interni|denied/);
    assert.equal(zona(doc).querySelector('input').value, CODICE);
  }
});

test('info: "Fatto" resta anche quando arriva la casa con due persone, e alla visita dopo non c’è più', async () => {
  for (const primaLaCasaNuova of [true, false]) {
    const c = daSola({ aggiungiMembro: async (casaId, uid) => {
      const arriva = () => { c.casa = Object.assign(c.casa, { membri: ['io', uid] }); document.entra(); };
      if (primaLaCasaNuova) arriva(); else setTimeout(arriva, 20);
    } });
    const doc = await appFinta('#info', c);
    await finche(() => zona(doc));
    scrivi(doc, CODICE);
    tasto(zona(doc), /^Aggiungi alla casa$/).click();
    tasto(zona(doc), /^Sì, aggiungi$/).click();
    await finche(() => /Fatto: ora siete in due\./.test(testoDi(doc.body)));
    await new Promise((r) => setTimeout(r, 50));
    assert.match(testoDi(doc.body), /Fatto: ora siete in due\./);
    assert.equal(zona(doc)?.querySelector('input') ?? null, null);
    location.hash = '#home';
    await finche(() => doc.querySelector('.scansiona'));
    location.hash = '#info';
    await finche(() => testoDi(doc.querySelector('h1')) === 'Info');
    assert.equal(zona(doc), null);
  }
});

const COPIA = { esportato: '2026-12-16T10:00:00.000Z', casa: { id: 'c' }, vini: [{ nome: 'Verdicchio' }], assaggi: [{ voto: 'adoro' }] };
const conCopia = (esporta = async () => COPIA) => casaFinta({ cambia: { esporta } });

test('info: i miei dati passano dalla condivisione del telefono, se sa condividere un file', async () => {
  const dati = [];
  const doc = await disegnaVista('info', [], conCopia());
  navigatore({ canShare: ({ files }) => files.length === 1, share: async (x) => { dati.push(x); } });
  tasto(doc, /^Scarica i miei dati$/).click();
  await finche(() => /Fatto/.test(testoDi(doc.querySelector('.miei-dati'))));
  const [{ files: [file] }] = dati;
  assert.deepEqual(Object.keys(dati[0]), ['files'], 'un titolo diventerebbe un secondo file');
  assert.equal(file.name, `cantina-${oggi()}.json`);
  assert.equal(file.type, 'application/json');
  assert.deepEqual(JSON.parse(await file.text()), COPIA);
  navigatore();
});

test('info: chi chiude la condivisione non vede né "Fatto" né un errore', async () => {
  const doc = await disegnaVista('info', [], conCopia());
  navigatore({ canShare: () => true, share: async () => { throw Object.assign(new Error(), { name: 'AbortError' }); } });
  const giu = tasto(doc, /^Scarica i miei dati$/);
  giu.click();
  assert.ok(giu.disabled, 'un tocco solo alla volta');
  await finche(() => !tasto(doc, /^Scarica i miei dati$/)?.disabled);
  assert.doesNotMatch(testoDi(doc.querySelector('.miei-dati')), /Fatto|Non/);
  navigatore();
});

test('info: se il telefono vuole un tocco nuovo, il file aspetta pronto', async () => {
  const doc = await disegnaVista('info', [], conCopia());
  let volte = 0;
  navigatore({ canShare: () => true, share: async () => { if (++volte === 1) throw Object.assign(new Error(), { name: 'NotAllowedError' }); } });
  tasto(doc, /^Scarica i miei dati$/).click();
  await finche(() => tasto(doc, /^Salva il file$/));
  assert.match(testoDi(doc.querySelector('.miei-dati')), /Il file è pronto/);
  tasto(doc, /^Salva il file$/).click();
  await finche(() => /Fatto/.test(testoDi(doc.querySelector('.miei-dati'))));
  assert.equal(volte, 2);
  navigatore();
});

test('info: se il telefono non lascia condividere neanche al tocco dopo, il file si scarica', async () => {
  const doc = await disegnaVista('info', [], conCopia());
  navigatore({ canShare: () => true, share: async () => { throw Object.assign(new Error(), { name: 'NotAllowedError' }); } });
  const scaricati = [];
  const vero = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () { scaricati.push(this.download); };
  tasto(doc, /^Scarica i miei dati$/).click();
  await finche(() => tasto(doc, /^Salva il file$/));
  tasto(doc, /^Salva il file$/).click();
  await finche(() => /Fatto/.test(testoDi(doc.querySelector('.miei-dati'))));
  window.HTMLAnchorElement.prototype.click = vero;
  assert.deepEqual(scaricati, [`cantina-${oggi()}.json`]);
  assert.ok(tasto(doc, /^Scarica i miei dati$/), 'si può rifare');
  navigatore();
});

test('info: senza condivisione il file si scarica da un link; se non si riesce si dice', async () => {
  const doc = await disegnaVista('info', [], conCopia());
  navigatore();
  const scaricati = [];
  const vero = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () { scaricati.push([this.download, this.href.slice(0, 5)]); };
  tasto(doc, /^Scarica i miei dati$/).click();
  await finche(() => /Fatto/.test(testoDi(doc.querySelector('.miei-dati'))));
  window.HTMLAnchorElement.prototype.click = vero;
  assert.deepEqual(scaricati, [[`cantina-${oggi()}.json`, 'blob:']]);

  const senza = await disegnaVista('info', [], conCopia(rifiuta('unavailable')));
  tasto(senza, /^Scarica i miei dati$/).click();
  await finche(() => senza.querySelector('.miei-dati [role=alert]')?.textContent);
  assert.equal(testoDi(senza.querySelector('.miei-dati [role=alert]')), 'Non ci sono riuscito. Controlla la rete e riprova.');
  assert.ok(!tasto(senza, /^Scarica i miei dati$/).disabled);
});

test('info: la versione, corta, dalla copia dell’app; se non c’è non si dice', async () => {
  const versione = async (nomi) => {
    if (nomi) globalThis.caches = { keys: async () => nomi };
    try {
      const doc = await disegnaVista('info', [], {});
      await new Promise((r) => setTimeout(r, 10));
      return testoDi(doc.body).match(/Versione (\S+)/)?.[1] ?? null;
    } finally { delete globalThis.caches; }
  };
  assert.equal(await versione(['altro', 'cantina-ocr-7.0.0-7.0.0', 'cantina-1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d']), '1a2b3c4');
  assert.equal(await versione(['cantina-sviluppo']), 'sviluppo');
  assert.equal(await versione(['cantina-ocr-7.0.0-7.0.0']), null);
  assert.equal(await versione(null), null);
});
