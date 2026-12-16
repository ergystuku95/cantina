// Salvare un assaggio. Nel vino si scrive solo quello che si è toccato nel modulo: il resto può averlo cambiato intanto l'altra persona.
import { leggiPrezzo } from '../assaggio.js';
import { diversi } from '../dati-casa.js';
import { daSalvare } from '../vini-casa.js';

/** I campi del vino toccati, come si salvano. `bozza`: solo quello che si è toccato, com'è scritto nel modulo. */
const delVino = ({ tipologia, prezzo, negozio }) => ({
  ...(tipologia && { tipologia }), ...(prezzo !== undefined && { prezzo: leggiPrezzo(prezzo) }), ...(negozio !== undefined && { negozio: negozio.trim() || null }),
});

/**
 * Prima il vino, poi l'assaggio. Restituisce l'assaggio salvato, col suo id. `bottiglia`: da cercaBottiglia, com'è adesso; `id`: quello
 * dell'assaggio da cambiare, se non è nuovo; `campi`: l'assaggio, senza autore e vinoId.
 */
export async function salvaAssaggio({ archivio, casa, utente }, { vino, casa: nostro }, { id, bozza, campi }) {
  const toccati = delVino(bozza);
  let vinoId = nostro?.id;
  if (nostro) {
    const cambiati = diversi(nostro, toccati);
    if (Object.keys(cambiati).length) await archivio.aggiornaVino(casa.id, vinoId, cambiati);
  } else {
    vinoId = await archivio.salvaVino(casa.id, daSalvare(vino, utente.uid, toccati));
  }
  const assaggio = { ...campi, autore: utente.uid, vinoId };
  if (id) await archivio.aggiornaAssaggio(casa.id, id, campi);
  return { ...assaggio, id: id ?? await archivio.salvaAssaggio(casa.id, assaggio) };
}
