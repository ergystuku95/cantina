// L'assaggio di un vino: #assaggio/<vino> ne comincia uno, #assaggio/<vino>/<assaggio> apre quello. Qui si sceglie quale pagina mostrare.
import { el } from '../dom.js';
import { rotta } from '../rotte.js';
import { tipologiaDi } from '../modello-scheda.js';
import { trovato } from '../trovati.js';
import { cercaBottiglia } from '../vini-casa.js';
import { appenaSalvato, fatto, leggi } from './assaggio-dopo.js';
import { modulo, TITOLO } from './assaggio-modulo.js';
import { primaLaCasa } from './casa-parti.js';
import { indietro, pagina, tastoCerca, tastoHome } from './parti.js';

export const personali = ['utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

// L'elenco degli assaggi può arrivare un attimo dopo aver salvato o eliminato: intanto valgono questi.
let ultimo = null;
let eliminato = null;
const avvisi = { quandoSalvato: (a) => { ultimo = a; }, quandoEliminato: (id) => { eliminato = id; ultimo = null; } };

export function disegna(contenitore, ctx) {
  const { dati, utente, parametri: [vinoId, id] } = ctx;
  const mostra = (...nodi) => contenitore.replaceChildren(...nodi);
  const prima = primaLaCasa(ctx, TITOLO);
  if (prima) return mostra(...prima);
  const cerca = () => cercaBottiglia(vinoId, { dati, vini: ctx.vini, trovato });
  const b = cerca();
  if (!b) return mostra(...pagina(ctx, 'Non trovo questo vino', 'Non è tra i vini della casa né nel catalogo.', tastoHome(), tastoCerca()));
  if (!id) return modulo(contenitore, ctx, cerca, null, avvisi);
  if (id === eliminato) return mostra(indietro(ctx), el('h1', {}, 'Assaggio eliminato'));
  const salvato = appenaSalvato(id) && ultimo?.id === id && ultimo.autore === utente.uid ? ultimo : null;
  const a = salvato ?? ctx.assaggi.find((x) => x.id === id);
  if (!a) {
    return mostra(...pagina(ctx, 'Non trovo questo assaggio', 'Forse è stato eliminato.',
      el('a', { class: 'tasto primario', href: rotta('scheda', 'casa', vinoId) }, 'Vai alla scheda')));
  }
  if (a.autore === utente.uid && !appenaSalvato(id)) return modulo(contenitore, ctx, cerca, a, avvisi);
  const t = tipologiaDi(b.vino, dati);
  const tipologia = a.tipologia ?? (t?.sicura ? t.id : null);
  return a.autore === utente.uid ? fatto(contenitore, ctx, cerca, a, tipologia) : leggi(contenitore, ctx, b, a, tipologia);
}
