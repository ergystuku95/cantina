// Prova le viste senza browser: jsdom e dati finti (quelli di dati/ cambiano ogni mese).
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { componiDati } from '../js/dati-vini.js';
import { montaIcone } from '../js/icone.js';
import { VISTE } from '../js/guscio.js';
import { assaggioDaSalvare, campiAssaggio, campiVino, unisciVino, vinoDaSalvare } from '../js/dati-casa.js';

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
    localStorage: finestra.localStorage, sessionStorage: finestra.sessionStorage,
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
    utente: null, casa: null, vini: [], assaggi: [], archivio: null, accesso: null, caricati: false, segnale: new AbortController().signal,
    ...opzioni, vista: nome, parametri,
  };
  const contenitore = doc.getElementById('vista');
  doc.ridisegna = () => VISTE[nome].disegna(contenitore, ctx); // come fa il guscio quando cambiano i dati
  await doc.ridisegna();
  return doc;
}

const quando = (ms) => ({ toMillis: () => ms });
/** Un vino e un assaggio come li dà l'archivio. */
export const vinoProva = (id, altro = {}) => ({ ...vinoDaSalvare({ nome: id, stato: 'visto', aggiuntoDa: 'io', ...altro }), id, aggiunto: quando(1), ...altro });
export const assaggioProva = (vinoId, altro = {}) => ({
  ...assaggioDaSalvare({ autore: 'io', vinoId, data: '2026-11-14', voto: 'mi-piace', ...altro }), id: `${vinoId}-${altro.autore ?? 'io'}`, creato: quando(1),
});

/**
 * Le opzioni di disegnaVista per chi è nella casa: `io`, con `lei`. L'archivio è finto ma scrive in `vini` e `assaggi` con le regole
 * vere; `scritto` raccoglie le chiamate, `cambia` sostituisce qualche funzione.
 */
export function casaFinta({ vini = [], assaggi = [], nomi = { io: 'Anna', lei: 'Dora' }, membri = ['io', 'lei'], cambia = {}, ...altro } = {}) {
  const scritto = [];
  let numero = 0;
  const trova = (elenco, id) => elenco.find((x) => x.id === id);
  const funzioni = {
    salvaVino: async (casaId, v) => {
      const dati = vinoDaSalvare(v);
      const id = dati.codice ?? v.id ?? `nuovo-${++numero}`;
      const vecchio = trova(vini, id);
      if (vecchio) Object.assign(vecchio, unisciVino(vecchio, dati)); else vini.push({ ...dati, id, aggiunto: quando(1000 + numero) });
      return id;
    },
    aggiornaVino: async (casaId, id, campi) => { Object.assign(trova(vini, id), campiVino(campi)); return id; },
    salvaAssaggio: async (casaId, a) => { const id = `assaggio-${++numero}`; assaggi.push({ ...assaggioDaSalvare(a), id, creato: quando(1000 + numero) }); return id; },
    aggiornaAssaggio: async (casaId, id, campi) => { Object.assign(trova(assaggi, id), campiAssaggio(campi)); return id; },
    eliminaAssaggio: async (casaId, id) => { assaggi.splice(assaggi.indexOf(trova(assaggi, id)), 1); },
    salvaNome: async () => {},
    ...cambia,
  };
  const archivio = Object.fromEntries(Object.entries(funzioni).map(([nome, f]) => [nome, (...a) => { scritto.push([nome, ...a]); return f(...a); }]));
  return { utente: { uid: 'io', email: 'anna@example.com' }, casa: { id: 'c', membri, nomi }, vini, assaggi, caricati: true, accesso: { stato: 'pronto' }, archivio, scritto, ...altro };
}

export const passa = (ms = 5) => new Promise((r) => setTimeout(r, ms));
/** Il tasto, bottone o link, con quel testo o quell'etichetta. */
export const tasto = (nodo, re) => [...nodo.querySelectorAll('button, a')].find((b) => re.test(b.getAttribute('aria-label') ?? testoDi(b)));

export const testoDi = (nodo) => nodo.textContent.replace(/\s+/g, ' ').trim();
