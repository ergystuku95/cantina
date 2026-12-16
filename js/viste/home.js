// La prima schermata.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { dataBreve } from '../assaggio.js';
import { daVotare } from '../insieme.js';
import { ultimoAssaggio } from '../lista.js';
import { tipoSicuro } from '../modello-scheda.js';
import { altro, conAltro, iniziale, nomeDi } from '../persone.js';
import { trovato } from '../trovati.js';
import { intero } from '../vini-casa.js';
import { goccia, maiuscola, rigaVino } from './parti.js';

const piastrella = (vista, testo) => el('a', { class: 'piastrella', href: rotta(vista) }, icona(vista, 'g'), testo);
const nelPiede = (vista, testo) => el('a', { href: rotta(vista) }, icona(vista, 'm'), testo);

function persona({ utente, casa }) {
  const nome = nomeDi(casa, utente.uid) ?? utente.email;
  return el('a', { class: 'persona', href: rotta('accesso'), 'aria-label': 'Il tuo account' }, nome ? iniziale(nome) : icona('da-solo'));
}

const accedi = () => el('ul', { class: 'elenco' }, rigaVino({
  href: rotta('accesso'), segno: icona('da-solo', 'm'), nome: 'Accedi', meta: 'Per la lista e i vostri voti',
}));

/** I vini che l'altra persona ha assaggiato con te e che non hai ancora votato; null se non ce ne sono. */
function ancoraDaVotare({ dati, utente, casa, vini, assaggi, caricati }) {
  const lei = casa?.id && caricati && altro(casa, utente.uid);
  const quali = lei ? daVotare(assaggi, vini, utente.uid) : [];
  if (!quali.length) return null;
  // Il catalogo può arrivare dopo: intanto la goccia resta vuota.
  const tipologia = (v) => (dati ? tipoSicuro(intero(v, { dati, trovato }), dati) : v.tipologia);
  return el('section', { 'aria-labelledby': 't-da-votare' },
    el('h2', { id: 't-da-votare' }, icona('da-votare'), 'Da votare ', el('span', { class: 'conteggio' }, quali.length)),
    el('ul', { class: 'elenco' }, quali.map((v) => rigaVino({
      href: rotta('assaggio', v.id), segno: goccia(tipologia(v)), nome: v.nome, azione: 'Vota',
      meta: `${maiuscola(conAltro(lei))}, ${dataBreve(ultimoAssaggio(assaggi, v.id, lei.uid).data)}`,
    }))));
}

export const personali = ['dati', 'utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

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
    ancoraDaVotare(ctx),
    el('nav', { class: 'piede', 'aria-label': 'Altro' }, nelPiede('impara', 'Impara'), nelPiede('info', 'Info')),
  ].filter(Boolean));
}
