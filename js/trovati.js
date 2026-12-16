// I vini trovati in diretta su Open Food Facts: in memoria, e nella sessione se la pagina si ricarica.
// Restano qui finché l'app è aperta; nella raccolta della casa ci vanno con i tasti della scheda.
import { forme, trovaPerCodice } from './codici.js';

const CHIAVE = 'cantina-trovati';
const MASSIMO = 50;

function leggi() {
  try {
    const voci = JSON.parse(globalThis.sessionStorage.getItem(CHIAVE));
    return voci.filter((v) => typeof v?.codice === 'string' && typeof v.nome === 'string').map((v) => [v.codice, v]);
  } catch {
    return []; // vuota, rovinata o vietata
  }
}

const trovati = new Map(leggi());

export function ricorda(voce) {
  const [codice] = forme(voce.codice);
  trovati.delete(codice);
  trovati.set(codice, voce);
  try {
    globalThis.sessionStorage.setItem(CHIAVE, JSON.stringify([...trovati.values()].slice(-MASSIMO)));
  } catch { /* piena o vietata: resta in memoria */ }
}

/** La voce, o undefined. */
export const trovato = (codice) => trovaPerCodice(codice, trovati);
