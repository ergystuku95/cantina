// La prima schermata.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { goccia, rigaVino } from './parti.js';

const piastrella = (vista, testo) => el('a', { class: 'piastrella', href: rotta(vista) }, icona(vista, 'g'), testo);
const nelPiede = (vista, testo) => el('a', { href: rotta(vista) }, icona(vista, 'm'), testo);

const persona = ({ nome }) => el('a', { class: 'persona', href: rotta('info'), 'aria-label': 'Il tuo account' },
  nome ? nome[0].toUpperCase() : icona('da-solo'));

const daVotare = (vini) => el('section', { 'aria-labelledby': 't-da-votare' },
  el('h2', { id: 't-da-votare' }, icona('da-votare'), 'Da votare ', el('span', { class: 'conteggio' }, vini.length)),
  el('ul', { class: 'elenco' }, vini.map((v) => rigaVino({
    href: rotta('assaggio', v.id), segno: goccia(v.tipologia), nome: v.nome, meta: v.produttore, azione: 'Vota',
  }))));

/** `ctx.daVotare`: i vini assaggiati dall'altro "con te" che non hai ancora votato; senza, la sezione non c'è. */
export function disegna(contenitore, ctx) {
  contenitore.replaceChildren(...[
    el('header', { class: 'testata-home' }, el('h1', {}, icona('assaggiato', 'g'), 'Cantina'), ctx.utente && persona(ctx.utente)),
    el('a', { class: 'scansiona', href: rotta('scansiona') }, icona('scansiona', 'xg'), 'Scansiona'),
    el('nav', { class: 'piastrelle', 'aria-label': 'Sezioni' },
      piastrella('stasera', 'Stasera'), piastrella('insieme', 'Insieme'),
      piastrella('lista', 'La nostra lista'), piastrella('gusto', 'Il mio gusto')),
    el('a', { class: 'cerca', href: rotta('cerca') }, icona('cerca'), 'Cerca'),
    ctx.daVotare?.length > 0 && daVotare(ctx.daVotare),
    el('nav', { class: 'piede', 'aria-label': 'Altro' }, nelPiede('impara', 'Impara'), nelPiede('info', 'Info')),
  ].filter(Boolean));
}
