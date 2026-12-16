// Pezzi comuni alle pagine che salvano nella casa: cosa dire se non ci si è ancora, e l'"Annulla" in fondo allo schermo.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { ultimoAssaggio } from '../lista.js';
import { chi } from '../persone.js';
import { ETICHETTE_VOTO } from '../vocabolario.js';
import { iconaVoto, indietro } from './parti.js';

export const NON_SALVATO = 'Non sono riuscito a salvare. Riprova.';
/** In console solo il codice dell'errore: il resto può contenere dati. */
export const segnaGuasto = (e) => console.error('Non salvato:', e?.code ?? e?.name);

const aspetta = ({ accesso, casa, caricati }) => accesso?.stato !== 'guasto' && (accesso?.stato === 'in-arrivo' || casa?.attesa || (casa?.id && !caricati));

function cosaManca(ctx, invito) {
  if (!ctx.accesso) return [el('p', {}, 'Qui serve l’accesso, che arriva presto.')];
  if (aspetta(ctx)) return [el('p', { class: 'attesa', role: 'status' }, 'Un attimo…')];
  const [testo, tasto] = ctx.utente ? ['Prima serve la casa: nel tuo account c’è scritto cosa manca.', 'Vai al tuo account'] : [invito, 'Accedi'];
  return [el('p', {}, testo), el('a', { class: 'tasto primario', href: rotta('accesso') }, icona('accedi'), tasto)];
}

/** I nodi da mostrare al posto di una pagina della casa, o null se ci si è dentro e i dati ci sono. `invito`: cosa c'è qui per chi entra. */
export const primaLaCasa = (ctx, titolo, invito = 'Entra per vedere la lista e salvare i vini.') => (
  ctx.casa?.id && ctx.caricati ? null : [indietro(ctx), el('h1', {}, titolo), ...cosaManca(ctx, invito)]);

/** La riga al posto dei tasti in una scheda, o null se l'accesso non c'è o non si sa ancora chi c'è. */
export function invito(ctx) {
  if (!ctx.accesso || ctx.accesso.stato === 'in-arrivo' || ctx.casa?.attesa || ctx.casa?.id) return null;
  return el('a', { class: 'tasto tonale invito', href: rotta('accesso') }, icona('accedi'), ctx.utente ? 'Apri la casa per salvare i vini' : 'Entra per salvare i vini');
}

/** 'Tu: Lo adoro', per la riga sotto il nome di un vino. */
export const votoDi = ({ casa, utente }, uid, voto) => el('span', {}, el('b', {}, `${chi(casa, utente.uid, uid)}: `), iconaVoto(voto), ETICHETTE_VOTO[voto]);
/** I voti di adesso di chi è nella casa, il mio per primo. */
export const votiDi = (ctx, vinoId) => ctx.casa.membri.map((uid) => [uid, ultimoAssaggio(ctx.assaggi, vinoId, uid)]).filter(([, a]) => a)
  .sort(([a]) => (a === ctx.utente.uid ? -1 : 1)).map(([uid, a]) => [votoDi(ctx, uid, a.voto), ' ']);

// ── Annulla ── Sta fuori dalla pagina: resta anche se quella si ridisegna o si cambia.
let striscia = null;
let orologio;
export function togliAnnulla() {
  clearTimeout(orologio);
  striscia?.remove();
  striscia = null;
}

/** Dice cosa è successo, con un tasto per tornare indietro che sparisce da solo. `annulla()` può essere asincrona. */
export function proponiAnnulla(testo, annulla, ms = 8000) {
  togliAnnulla();
  const frase = el('p', { role: 'status' }, testo);
  const tasto = el('button', { type: 'button', class: 'tasto', onclick: async () => {
    tasto.remove();
    try {
      await annulla();
      if (striscia === mia) togliAnnulla(); // intanto può esserci già quella di un'altra mossa
    } catch (e) { segnaGuasto(e); frase.replaceChildren(NON_SALVATO); }
  } }, 'Annulla');
  const mia = el('div', { class: 'striscia annulla' }, icona('spunta'), frase, tasto);
  striscia = mia;
  document.body.append(mia);
  orologio = setTimeout(togliAnnulla, ms);
  orologio.unref?.();
}
