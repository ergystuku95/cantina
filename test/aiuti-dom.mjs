// Prova le viste senza browser: jsdom e dati finti (quelli di dati/ cambiano ogni mese).
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { componiDati } from '../js/dati-vini.js';
import { montaIcone } from '../js/icone.js';
import { VISTE } from '../js/guscio.js';

const leggi = (f) => JSON.parse(readFileSync(new URL(`./fixture/${f}`, import.meta.url), 'utf8'));

export const CODICE_PECORINO = '8000000000101';

/** Dati finti nuovi a ogni chiamata; `cambia(grezzi)` può modificarli prima che diventino indici e mappe. */
export function datiProva(cambia = () => {}) {
  const grezzi = {
    denominazioni: leggi('profilo-den.json'),
    vitigni: leggi('profilo-vit.json'),
    catalogo: leggi('viste-catalogo.json'),
    meta: { aggiornato: '2026-12-01', controllato: '2026-12-01', vini: 6, nuovi: 0, tolti: 0 },
  };
  cambia(grezzi);
  return componiDati(grezzi);
}

/** Una pagina vuota come index.html, messa al posto dei nomi globali del browser. */
export function apriPagina(hash = '') {
  const finestra = new JSDOM('<!doctype html><html lang="it"><body><main id="vista"></main></body></html>',
    { url: `http://localhost/${hash}` }).window;
  // jsdom non ha una pagina da scorrere: basta ricordare dove si è.
  let altezza = 0;
  Object.defineProperty(finestra, 'scrollY', { get: () => altezza });
  finestra.scrollTo = (x, y) => { altezza = y; };
  Object.assign(globalThis, {
    window: finestra, document: finestra.document, location: finestra.location, history: finestra.history,
    localStorage: finestra.localStorage,
  });
  return finestra;
}

/**
 * Disegna una vista e restituisce il documento. `opzioni` sostituisce i campi del Contesto;
 * `senzaMediaDevices: true` è un telefono senza fotocamera dal vivo, `strumenti` mette al posto di quelli veri degli attrezzi finti.
 */
export async function disegnaVista(nome, parametri = [], { senzaMediaDevices = false, ...opzioni } = {}) {
  const { document: doc } = apriPagina();
  if (senzaMediaDevices) Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
  montaIcone(doc);
  const ctx = {
    dati: opzioni.dati ?? datiProva(), vai() {}, indietro() {},
    utente: null, casa: null, vini: [], assaggi: [], archivio: null, accesso: null, segnale: new AbortController().signal,
    ...opzioni, vista: nome, parametri,
  };
  await VISTE[nome].disegna(doc.getElementById('vista'), ctx);
  return doc;
}

export const testoDi = (nodo) => nodo.textContent.replace(/\s+/g, ' ').trim();
