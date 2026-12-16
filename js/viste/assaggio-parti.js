// I pezzi dell'assaggio: le scelte a un tocco, una domanda con la sua spiegazione, il confronto con la scheda.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { confronta, dataBreve } from '../assaggio.js';
import { delVino } from '../italiano.js';
import { avviso, goccia } from './parti.js';

/**
 * Bottoni tra cui scegliere: { nodo, segna(scelti, pieno) }. `voci`: [valore, testo, segno()]; senza segno, quello scelto prende la spunta.
 * `segna` accende i valori dati; con `pieno` gli altri si spengono, perché non se ne possono aggiungere.
 */
export function scelte(domanda, nome, voci, tocca, { gruppo = 'scelte', tasto = 'scelta' } = {}) {
  const tasti = voci.map(([valore]) => el('button', {
    type: 'button', class: valore === 'non-so' ? `${tasto} non-so` : tasto, 'data-valore': valore, onclick: () => tocca(valore),
  }));
  const segna = (scelti, pieno = false) => voci.forEach(([valore, testo, segno], i) => {
    const si = scelti.includes(valore);
    tasti[i].setAttribute('aria-pressed', String(si));
    tasti[i].setAttribute('aria-disabled', String(pieno && !si));
    tasti[i].replaceChildren(...[segno ? segno() : si && icona('spunta', 'p'), testo, ' '].filter(Boolean));
  });
  return { nodo: el('div', { class: gruppo, role: 'group', 'aria-label': nome, 'data-domanda': domanda }, tasti), segna };
}

/** Una domanda: il nome apre la spiegazione, sotto ci sono le risposte. */
export const domanda = (segno, nome, chiede, spiegazione, risposte) => el('div', { class: 'domanda' },
  spiegazione
    ? el('details', {}, el('summary', { class: 'cosa' }, icona(segno), el('span', {}, nome), icona('apri', 'm')), el('p', { class: 'spiega' }, spiegazione))
    : el('p', { class: 'cosa' }, icona(segno), nome),
  chiede && el('p', { class: 'chiede' }, chiede), risposte);

export const passo = (n, titolo, ...altro) => el('div', { class: 'passo' }, el('span', { class: 'n', 'aria-hidden': 'true' }, n), el('h2', {}, titolo, ...altro));

/** Di che vino si parla, sotto il titolo. `m`: modelloVino. `data`: quella dell'assaggio, se c'è già. */
export function vinoInTesta({ nome, produttore, tipologia }, data) {
  const meta = [produttore, data && dataBreve(data)].filter(Boolean).join(' · ');
  return el('div', { class: 'vino-in-testa' }, goccia(tipologia?.sicura ? tipologia.id : null),
    el('span', {}, el('span', { class: 'nome' }, nome), ' ', meta && el('span', { class: 'meta' }, meta)));
}

const ESITI = { uguale: ['uguale', 'Uguale'], diverso: ['diverso', 'Diverso'], manca: ['non-so', 'Non so'] };
const segmenti = (quanti, classe) => el('span', { class: `segmenti ${classe}`, 'aria-hidden': 'true' },
  [1, 2, 3, 4, 5].map((n) => el('i', { class: n <= quanti && 'pieno' })));

function riga({ domanda: d, valore, sentito, livello, scheda, esito, consiglio }) {
  const [segno, nome] = ESITI[esito];
  return el('li', {},
    el('div', { class: 'capo' }, icona(d.id), el('b', {}, d.nome), ' ', el('span', { class: `esito ${esito}` }, icona(segno), nome), ' '),
    el('div', { class: 'paragone' },
      el('span', {}, sentito ? 'Tu hai sentito ' : 'Tu hai detto ', el('b', {}, sentito ?? 'Non so')), ' ', segmenti(valore ?? 0, valore ? '' : 'vuoti'), ' ',
      el('span', {}, 'La scheda dice ', el('b', {}, scheda)), ' ', segmenti(livello, 'neutri')),
    consiglio && el('p', { class: 'consiglio' }, consiglio));
}

/** Il confronto tra le risposte e la scheda. `tipologia`: quella delle domande fatte, null se non si sa. */
export function confronto(m, risposte, tipologia) {
  const { profilo } = m;
  if (profilo.stato !== 'completo') return [el('p', { class: 'nota' }, 'Per questo vino la scheda non c’è ancora.')];
  return [
    el('p', { class: 'nota' }, 'Non è un esame: la scheda dice com’è di solito.'),
    el('section', { class: 'riquadro paragoni', 'aria-label': 'Il confronto' },
      m.dipendeDa && avviso('avviso', `Vale solo se è davvero ${m.dipendeDa}.`),
      !tipologia && m.tipologia && avviso('tipologia', `Non so che vino era: qui lo confronto con un ${m.tipologia.id}.`),
      profilo.avviso && avviso('avviso', `${profilo.avviso}.`),
      el('ul', { class: 'confronto' }, confronta(risposte, profilo.palato, tipologia).map(riga)),
      el('p', { class: 'origine in-fondo' }, icona('avviso'),
        el('span', {}, 'La scheda: ', el('b', {}, `profilo tipico ${delVino(profilo.origine.nome)}`), '.'))),
  ];
}

/** Il tasto per eliminare, che prima chiede. `fai()`: lo elimina; se lancia si può riprovare. */
export function elimina(fai) {
  const nodo = el('div', { class: 'elimina' });
  const bottone = (classe, onclick, ...dentro) => el('button', { type: 'button', class: `tasto ${classe}`.trim(), onclick }, dentro);
  function chiedi() {
    const tieni = bottone('', () => { riposo(); nodo.querySelector('button').focus({ preventScroll: true }); }, 'Tienilo');
    const via = bottone('tonale', async () => {
      if (via.disabled) return;
      via.disabled = true;
      if (!await fai()) via.disabled = false;
    }, 'Elimina');
    nodo.replaceChildren(el('p', { role: 'alert' }, 'Elimini questo assaggio? Non si può recuperare.'), el('div', { class: 'tasti' }, via, tieni));
    tieni.focus({ preventScroll: true });
  }
  const riposo = () => nodo.replaceChildren(bottone('', chiedi, icona('elimina'), 'Elimina l’assaggio'));
  riposo();
  return nodo;
}
