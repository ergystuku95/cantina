// I gusti di chi è nella casa, calcolati una volta sola a ogni disegno: ogni vista che li usa li prende da qui. Pura.
import { profiloCerto, vociDi } from './gusto.js';
import { modelloVino } from './modello-scheda.js';
import { altro } from './persone.js';

/**
 * Da chi è nella casa, col catalogo già caricato: { lei, vociIo, vociAltro, profiloDi }. `lei`: l'altra persona { uid, nome }, o null se non
 * c'è: allora le sue voci sono un elenco vuoto. `profiloDi(vino)`: il profilo da usare nei conti, per un vino già unito al catalogo.
 */
export function gustiCasa({ dati, utente, casa, vini, assaggi }) {
  const lei = altro(casa, utente.uid);
  return {
    lei, vociIo: vociDi(utente.uid, assaggi, vini, dati), vociAltro: lei ? vociDi(lei.uid, assaggi, vini, dati) : [],
    profiloDi: (vino) => profiloCerto(modelloVino(vino, dati)),
  };
}
