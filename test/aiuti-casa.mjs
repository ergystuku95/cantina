// Una casa con tanti voti, per le viste che mostrano i gusti: vini e persone inventati, sui dati veri dell'app.
import { assaggioProva, casaFinta, vinoProva } from './aiuti-dom.mjs';
import { datiVeri } from './aiuti-gusto.mjs';

/**
 * Le opzioni di disegnaVista per una casa dove `io` e `lei` hanno votato così: { 'vit:pinot-nero': 'adoro', 'den:offida:rosso': 'no' }, come
 * in PERSONE. Un vino votato da tutti e due è lo stesso. `inCasa`: quante bottiglie ce ne sono; il resto va a casaFinta.
 */
export function casaConVoti({ io = {}, lei = {}, inCasa = {}, vini: altri = [], assaggi = [], ...altro } = {}) {
  const dati = datiVeri();
  const vini = new Map();
  const voti = [['io', io], ['lei', lei]].flatMap(([autore, suoi]) => Object.entries(suoi).map(([chiave, detto], i) => {
    const [tipo, id, tipologia] = chiave.split(':');
    const voce = (tipo === 'den' ? dati.mappaDen : dati.mappaVit).get(id);
    vini.set(chiave, vinoProva(chiave, {
      nome: voce.nome, [tipo]: { id, sicurezza: 'certo' }, tipologia: tipologia ?? voce.colore ?? voce.tipologie[0], inCasa: inCasa[chiave] ?? 0,
    }));
    return assaggioProva(chiave, { autore, voto: [detto].flat()[0], data: `2026-11-${String(28 - i).padStart(2, '0')}` });
  }));
  return casaFinta({ dati, vini: [...vini.values(), ...altri], assaggi: [...voti, ...assaggi], ...altro });
}
