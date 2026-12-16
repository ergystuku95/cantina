// "Impara": come si assaggia, le cinque cose da sentire, le parole delle schede. Due minuti, niente da studiare.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { maiuscola } from '../italiano.js';
import { GLOSSARIO } from '../glossario.js';
import { DOMANDE } from '../vocabolario.js';
import { indietro, riquadro } from './parti.js';

const PASSI = [
  ['vedi', 'Guarda', 'Guarda il colore: di solito, più è intenso, più il vino è deciso.'],
  ['profumi', 'Annusa', 'Fai girare il vino nel bicchiere e avvicina il naso: cerca un profumo che conosci, come un frutto o un fiore.'],
  ['assaggiato', 'Assaggia', 'Tieni un piccolo sorso in bocca per qualche secondo, e senti le cinque cose qui sotto.'],
  ['gusto', 'Decidi', 'Chiediti se ne vorresti un altro bicchiere: conta solo se piace a te.'],
];

export function disegna(contenitore, ctx) {
  const voce = (segno, nome, ...figli) => [icona(segno, 'm'), el('div', {}, el('h3', {}, nome), ' ', figli), ' '];
  contenitore.replaceChildren(
    indietro(ctx), el('h1', {}, 'Impara'),
    riquadro('passi', 'assaggiato', 'Come si assaggia', el('ol', { class: 'lezione' }, PASSI.map(([segno, nome, frase]) => el('li', {}, voce(segno, nome, el('p', {}, frase)))))),
    riquadro('cinque', 'impara', 'Cinque cose da sentire', el('ul', { class: 'lezione' }, DOMANDE.map((d) => el('li', {},
      voce(d.id, d.nome, el('p', {}, d.spiegazione), ' ', el('p', { class: 'nota' }, d.etichette.join(' · '))))))),
    riquadro('parole', 'note', 'Le parole delle schede', el('dl', { class: 'glossario' }, GLOSSARIO.map((v) => [el('dt', {}, v.nome), ' ', el('dd', {}, maiuscola(v.spiegazione)), ' ']))));
}
