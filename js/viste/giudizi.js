// Quanto un vino somiglia ai gusti di una persona, come si vede: il pallino pieno, mezzo o vuoto, sempre con la sua parola.
import { el, elSvg } from '../dom.js';

const orlo = () => elSvg('circle', { cx: 8, cy: 8, r: 6.2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 });
const FORME = {
  vicino: () => [elSvg('circle', { cx: 8, cy: 8, r: 7, fill: 'currentColor' })],
  'da-provare': () => [orlo(), elSvg('path', { d: 'M8 1.8a6.2 6.2 0 0 1 0 12.4Z', fill: 'currentColor' })],
  lontano: () => [orlo()],
};
const pallino = (livello) => elSvg('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, FORME[livello]());

const BREVI = { vicino: 'Vicino', 'da-provare': 'Da provare', lontano: 'Lontano', pochi: 'Ancora pochi assaggi', sconosciuto: 'Non si sa ancora' };
const gusti = (di) => ({ ...BREVI, vicino: `Vicino ai ${di} gusti`, lontano: `Lontano dai ${di} gusti` });
const INTERI = { tuoi: gusti('tuoi'), suoi: gusti('suoi') };

/** La pillola di "Per te". */
export const pillola = (livello) => el('span', { class: `giudizio ${livello}` }, pallino(livello), INTERI.tuoi[livello]);

/**
 * Il giudizio in una riga, col pallino se si può dire. `di`: 'tuoi' o 'suoi' per dirlo intero ('Vicino ai suoi gusti'); `chi`: il nome da
 * mettere davanti; `soloPallino`: la parola la sente chi usa VoiceOver, gli altri hanno la legenda.
 */
export function giudizio({ livello }, { di = null, chi = null, soloPallino = false } = {}) {
  const parola = (di ? INTERI[di] : BREVI)[livello];
  const segno = livello in FORME && pallino(livello);
  return el('span', { class: segno ? 'giudizio in-riga' : 'nota' }, chi && el('b', {}, `${chi}: `), segno,
    segno && soloPallino ? el('span', { class: 'nascosto' }, parola) : parola);
}

/** Un giudizio che viene dai conti sul profilo del vino: non un voto già dato, e non "non si sa". */
export const calcolato = (g) => !!g?.perche && !g.assaggiato;
/** Il profilo può venire da una zona o da un'uva solo probabili: quello che lo usa (`usato`) vale solo se sono quelle. */
export const seDavvero = (m, usato) => (usato && m.dipendeDa ? `Vale solo se è davvero ${m.dipendeDa}.` : null);

/** Cosa vogliono dire i tre pallini. */
export const legenda = () => el('p', { class: 'legenda legenda-giudizi' }, Object.keys(FORME).map((livello) => [giudizio({ livello }), ' ']));
