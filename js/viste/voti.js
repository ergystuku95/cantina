// I voti già dati a un vino, nel riquadro dei gusti della sua scheda: l'ultimo di ciascuno, e quelli di prima a un tocco.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { dataBreve } from '../assaggio.js';
import { assaggiDi, ultimoAssaggio } from '../lista.js';
import { chi } from '../persone.js';
import { ETICHETTE_VOTO } from '../vocabolario.js';
import { iconaVoto } from './parti.js';

/** Il voto di un assaggio, che porta lì. `prima`: quello che nella riga sta davanti, se fa parte del link. */
function voto({ casa, utente }, vino, a, prima = null) {
  const [quale, quando] = [ETICHETTE_VOTO[a.voto], dataBreve(a.data)];
  return el('a', { class: 'voto', href: rotta('assaggio', vino.id, a.id), 'aria-label': `${chi(casa, utente.uid, a.autore)}: ${quale} · ${quando}` },
    prima, iconaVoto(a.voto), el('span', { class: 'quale' }, quale, ' ', el('span', { class: 'nota' }, `· ${quando}`)), icona('avanti', 'm'));
}

/** Il voto di adesso di chi ha già assaggiato quel vino della casa. */
export const votoUltimo = (ctx, vino, uid) => voto(ctx, vino, ultimoAssaggio(ctx.assaggi, vino.id, uid));

/**
 * null se non c'è niente da dire in più. `vino`: quello della casa, se c'è; `lei`: l'altra persona, o null: se c'è, i voti di adesso stanno
 * già in "Per voi" e qui restano solo quelli di prima.
 */
export function voti(ctx, vino, lei) {
  const { casa, utente, assaggi } = ctx;
  const tutti = vino ? assaggiDi(assaggi, vino.id) : [];
  const persone = [utente.uid, lei?.uid].filter(Boolean);
  const ultimi = persone.map((uid) => tutti.find((a) => a.autore === uid));
  const diPrima = tutti.filter((a) => !ultimi.includes(a));
  if (!tutti.length || (lei && !diPrima.length)) return null;
  const nome = (uid) => el('span', { class: 'chi' }, chi(casa, utente.uid, uid));
  const riga = (a) => el('li', {}, voto(ctx, vino, a, [nome(a.autore), ' ']), ' ');
  return el('div', { class: 'voti' },
    el('h3', { class: 'voti-titolo' }, icona('da-votare'), lei ? 'I vostri voti' : 'I tuoi voti'), ' ',
    !lei && el('ul', { class: 'persone' }, ultimi[0] ? riga(ultimi[0]) : el('li', { class: 'senza' }, nome(utente.uid), ' ', el('span', { class: 'nota' }, 'Non l’hai ancora assaggiato'), ' ')),
    diPrima.length > 0 && el('details', { class: 'altro' },
      el('summary', {}, `Assaggi di prima (${diPrima.length})`, icona('apri', 'm')), ' ', el('ul', { class: 'persone' }, diPrima.map(riga))));
}
