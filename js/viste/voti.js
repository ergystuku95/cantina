// I voti già dati a un vino, nella sua scheda: l'ultimo di ciascuno, e quelli di prima a un tocco.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { dataBreve } from '../assaggio.js';
import { assaggiDi } from '../lista.js';
import { altro, chi } from '../persone.js';
import { ETICHETTE_VOTO } from '../vocabolario.js';
import { iconaVoto } from './parti.js';

/** Il riquadro, o null se nessuno l'ha assaggiato. `vino`: quello della casa, se c'è. */
export function voti({ casa, utente, assaggi }, vino) {
  const tutti = vino ? assaggiDi(assaggi, vino.id) : [];
  if (!tutti.length) return null;
  const lei = altro(casa, utente.uid);
  const nome = (uid) => el('span', { class: 'chi' }, chi(casa, utente.uid, uid));
  const riga = (a) => el('li', {}, el('a', { class: 'voto', href: rotta('assaggio', vino.id, a.id) },
    nome(a.autore), ' ', iconaVoto(a.voto), el('span', { class: 'quale' }, ETICHETTE_VOTO[a.voto], ' ', el('span', { class: 'nota' }, `· ${dataBreve(a.data)}`)),
    icona('avanti', 'm')), ' ');
  const senza = (uid) => el('li', { class: 'senza' }, nome(uid), ' ',
    el('span', { class: 'nota' }, uid === utente.uid ? 'Non l’hai ancora assaggiato' : 'Non l’ha ancora assaggiato'), ' ');
  const persone = [utente.uid, lei?.uid].filter(Boolean).map((uid) => [uid, tutti.find((a) => a.autore === uid)]);
  const diPrima = tutti.filter((a) => !persone.some(([, ultimo]) => ultimo === a));
  return el('section', { class: 'riquadro voti', 'aria-labelledby': 't-voti' },
    el('h2', { id: 't-voti' }, icona('da-votare'), lei ? 'I vostri voti' : 'I tuoi voti'), ' ',
    el('ul', { class: 'persone' }, persone.map(([uid, a]) => (a ? riga(a) : senza(uid)))),
    diPrima.length > 0 && el('details', { class: 'altro' },
      el('summary', {}, `Assaggi di prima (${diPrima.length})`, icona('apri', 'm')), el('ul', { class: 'persone' }, diPrima.map(riga))));
}
