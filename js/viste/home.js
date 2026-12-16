// La prima schermata.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { iniziale, nomeDi } from '../persone.js';
import { goccia, rigaVino } from './parti.js';

const piastrella = (vista, testo) => el('a', { class: 'piastrella', href: rotta(vista) }, icona(vista, 'g'), testo);
const nelPiede = (vista, testo) => el('a', { href: rotta(vista) }, icona(vista, 'm'), testo);

function persona({ utente, casa }) {
  const nome = nomeDi(casa, utente.uid) ?? utente.email;
  return el('a', { class: 'persona', href: rotta('accesso'), 'aria-label': 'Il tuo account' }, nome ? iniziale(nome) : icona('da-solo'));
}

const accedi = () => el('ul', { class: 'elenco' }, rigaVino({
  href: rotta('accesso'), segno: icona('da-solo', 'm'), nome: 'Accedi', meta: 'Per la lista e i vostri voti',
}));

const daVotare = (vini) => el('section', { 'aria-labelledby': 't-da-votare' },
  el('h2', { id: 't-da-votare' }, icona('da-votare'), 'Da votare ', el('span', { class: 'conteggio' }, vini.length)),
  el('ul', { class: 'elenco' }, vini.map((v) => rigaVino({
    href: rotta('assaggio', v.id), segno: goccia(v.tipologia), nome: v.nome, meta: v.produttore, azione: 'Vota',
  }))));

export const personali = ['utente', 'casa', 'accesso'];

/** `ctx.daVotare`: i vini assaggiati dall'altro "con te" che non hai ancora votato; senza, la sezione non c'è. */
export function disegna(contenitore, ctx) {
  contenitore.replaceChildren(...[
    el('header', { class: 'testata-home' }, el('h1', {}, icona('assaggiato', 'g'), 'Cantina'), ctx.utente && persona(ctx)),
    el('a', { class: 'scansiona', href: rotta('scansiona') }, icona('scansiona', 'xg'), 'Scansiona'),
    el('nav', { class: 'piastrelle', 'aria-label': 'Sezioni' },
      piastrella('stasera', 'Stasera'), piastrella('insieme', 'Insieme'),
      piastrella('lista', 'La nostra lista'), piastrella('gusto', 'Il mio gusto')),
    el('a', { class: 'cerca', href: rotta('cerca') }, icona('cerca'), 'Cerca'),
    // Finché Firebase si carica non si sa se c'è qualcuno: la riga comparirebbe per un attimo anche a chi è già entrato.
    ctx.accesso && ctx.accesso.stato !== 'in-arrivo' && !ctx.utente && accedi(),
    ctx.daVotare?.length > 0 && daVotare(ctx.daVotare),
    el('nav', { class: 'piede', 'aria-label': 'Altro' }, nelPiede('impara', 'Impara'), nelPiede('info', 'Info')),
  ].filter(Boolean));
}
