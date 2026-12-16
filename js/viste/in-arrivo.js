// Le sezioni ancora da costruire.
import { el } from '../dom.js';
import { indietro } from './parti.js';

const TITOLI = {
  scansiona: 'Scansiona', assaggio: 'Il tuo assaggio', lista: 'La nostra lista', gusto: 'Il mio gusto', insieme: 'Insieme',
  stasera: 'Stasera', impara: 'Impara', info: 'Info', accesso: 'Accesso',
};

export function disegna(contenitore, ctx) {
  contenitore.replaceChildren(indietro(ctx), el('h1', {}, TITOLI[ctx.vista]), el('p', {}, 'Questa parte arriva presto.'));
}
