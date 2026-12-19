// Prova le viste senza browser: jsdom e dati finti (quelli di dati/ cambiano ogni mese).
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { componiDati } from '../js/dati-vini.js';
import { montaIcone } from '../js/icone.js';
import { avvia, VISTE } from '../js/guscio.js';
import { ricorda } from '../js/ridisegna.js';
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
    rinfresca() { const rimetti = ricorda(contenitore); VISTE[nome].disegna(contenitore, ctx); rimetti(); }, ...opzioni, vista: nome, parametri,
  };
  const contenitore = doc.getElementById('vista');
  doc.ridisegna = () => VISTE[nome].disegna(contenitore, ctx); // come fa il guscio quando cambiano i dati
  await doc.ridisegna();
  return doc;
}

export const quando = (ms) => ({ toMillis: () => ms });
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
  // Come l'archivio vero: le bottiglie sono una differenza, e si segna quando lo stato cambia davvero.
  function cambiaVino(v, { bottiglie = 0, ...campi }) {
    if (campi.stato && campi.stato !== v.stato) v.statoDal = quando(1000 + ++numero);
    Object.assign(v, campi);
    v.inCasa = Math.max(0, v.inCasa + bottiglie);
  }
  const funzioni = {
    salvaVino: async (casaId, v) => {
      const dati = vinoDaSalvare(v);
      const indicato = trova(vini, v.id);
      const vecchio = dati.codice ? vini.find((x) => x.codice === dati.codice) ?? (indicato?.codice === null ? indicato : null) : indicato;
      if (vecchio) { cambiaVino(vecchio, unisciVino(vecchio, dati)); return vecchio.id; }
      const id = dati.codice ?? v.id ?? `nuovo-${++numero}`;
      vini.push({ ...dati, id, aggiunto: quando(1000 + ++numero) });
      return id;
    },
    aggiornaVino: async (casaId, id, campi) => { cambiaVino(trova(vini, id), campiVino(campi)); return id; },
    salvaAssaggio: async (casaId, a) => { const id = `assaggio-${++numero}`; assaggi.push({ ...assaggioDaSalvare(a), id, creato: quando(1000 + numero) }); return id; },
    aggiornaAssaggio: async (casaId, id, campi) => { Object.assign(trova(assaggi, id), campiAssaggio(campi)); return id; },
    eliminaAssaggio: async (casaId, id) => { assaggi.splice(assaggi.indexOf(trova(assaggi, id)), 1); },
    eliminaVino: async (casaId, id) => { vini.splice(vini.indexOf(trova(vini, id)), 1); },
    salvaNome: async () => {},
    ...cambia,
  };
  const archivio = Object.fromEntries(Object.entries(funzioni).map(([nome, f]) => [nome, (...a) => { scritto.push([nome, ...a]); return f(...a); }]));
  return { utente: { uid: 'io', email: 'anna@example.com' }, casa: { id: 'c', membri, nomi }, vini, assaggi, caricati: true, accesso: { stato: 'pronto' }, archivio, scritto, ...altro };
}

export const passa = (ms = 5) => new Promise((r) => setTimeout(r, ms));
export async function finche(condizione) {
  for (let i = 0; i < 200; i++) { if (condizione()) return; await passa(); }
  throw new Error(`non è successo: ${condizione}`);
}

/**
 * L'app intera con la casa finta. Come con l'archivio vero, gli elenchi nuovi arrivano un attimo dopo la scrittura, con oggetti nuovi, e
 * la pagina si ridisegna. `prima` e `dopo`: quanti ms ci mette ogni funzione a scrivere nella copia, e poi a rispondere; `elenco`: quanti
 * ne passano prima che arrivi l'elenco nuovo; `carica`: da dove viene il catalogo.
 * `doc.altra(id, cambia)`: l'altra persona cambia quel vino, e qui arriva. `doc.esci()` e `doc.entra()`: come dall'account.
 */
export async function appFinta(hash, casa, { prima = {}, dopo = {}, elenco = 0, carica = async () => casa.dati ?? datiProva() } = {}) {
  apriPagina(hash);
  const { archivio: finto, scritto, vini, assaggi, dati, ...resto } = casa;
  const elenchi = () => ({ vini: vini.map((v) => ({ ...v })), assaggi: assaggi.map((a) => ({ ...a })) });
  let manda;
  const archivio = Object.fromEntries(Object.entries(finto).map(([nome, f]) => [nome, async (...a) => {
    if (prima[nome]) await passa(prima[nome]);
    const id = await f(...a);
    setTimeout(() => manda(elenchi()), elenco);
    await passa(dopo[nome] ?? 0);
    return id;
  }]));
  const entra = () => manda({ ...resto, archivio, ...elenchi() });
  await avvia({ carica, apriSessione: async ({ alCambio }) => { manda = alCambio; entra(); } });
  Object.assign(document, { entra, esci: () => manda({ utente: null, casa: null, vini: [], assaggi: [], caricati: false, archivio: null }) });
  document.altra = (id, cambia) => { cambia(vini.find((v) => v.id === id)); manda(elenchi()); };
  return document;
}
/** Un tocco col dito: giù, `ms`, su. Restituisce false se intanto il tasto è stato cambiato: su un telefono quel tocco va perso. */
export async function dito(nodo, ms = 40) {
  const evento = (tipo, dove) => dove.dispatchEvent(new window.Event(tipo, { bubbles: true }));
  evento('pointerdown', nodo);
  await passa(ms);
  const ancoraLi = nodo.isConnected;
  evento('pointerup', ancoraLi ? nodo : document.body);
  if (ancoraLi) nodo.click();
  return ancoraLi;
}
/** Il tasto, bottone o link, con quel testo o quell'etichetta. */
export const tasto = (nodo, re) => [...nodo.querySelectorAll('button, a')].find((b) => re.test(b.getAttribute('aria-label') ?? testoDi(b)));

export const testoDi = (nodo) => nodo.textContent.replace(/\s+/g, ' ').trim();
