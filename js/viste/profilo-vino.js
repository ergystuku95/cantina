// Le sezioni della scheda che raccontano il vino: palato, profumi, abbinamenti, prezzi, prova anche.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { delVino } from '../italiano.js';
import { DOMANDE, PROFUMI, ABBINAMENTI } from '../vocabolario.js';
import { avviso, elencoO, euroDaA, goccia, rigaVino, testoSpiegato } from './parti.js';

// 1–2 → prima etichetta, 3 → seconda, 4–5 → terza.
const etichetta = (d, valore) => d.etichette[valore <= 2 ? 0 : valore === 3 ? 1 : 2];

function barra(d, valore) {
  return el('details', { class: 'barra' },
    el('summary', {}, icona(d.id, 'm'), el('span', { class: 'cosa' }, d.nome), ' ',
      el('span', { class: 'livello' }, etichetta(d, valore)), icona('apri', 'apri'),
      el('span', { class: 'segmenti', role: 'img', 'aria-label': `${valore} su 5` },
        [1, 2, 3, 4, 5].map((n) => el('i', { class: n <= valore && 'pieno' })))),
    el('p', { class: 'spiega' }, d.spiegazione));
}

// Tipologia tirata a indovinare: la bottiglia in mano ce l'ha chi legge, e da qui trova la scheda giusta.
const avvisoTipologia = ({ den, tipologia, altreTipologie }) => avviso('tipologia',
  `Non so se è ${elencoO([tipologia.id, ...altreTipologie])}: qui lo descrivo come ${tipologia.id}. `,
  el('span', { class: 'strade' }, altreTipologie.map((t) => el('a', {
    class: 'collegamento', href: rotta('scheda', 'den', den.voce.id, t),
  }, `Se è ${t}`, icona('avanti', 'm')))));

export function palato(m) {
  const { profilo, tipologia } = m;
  const domande = DOMANDE.filter((d) => profilo.palato[d.id] != null && (!d.soloRossi || tipologia.id === 'rosso'));
  return el('section', { class: 'riquadro', 'aria-labelledby': 't-palato' },
    el('h2', { id: 't-palato' }, 'Com’è al palato'),
    m.altreTipologie.length > 0 && avvisoTipologia(m),
    testoSpiegato(profilo.parole, 'parole'),
    el('p', { class: 'origine' }, icona('avviso'),
      el('span', {}, 'Di solito è così: ', el('b', {}, `profilo tipico ${delVino(profilo.origine.nome)}`), '.')),
    m.dipendeDa && avviso('avviso', `Vale solo se è davvero ${m.dipendeDa}.`),
    profilo.avviso && avviso('avviso', `${profilo.avviso}.`, /vitigno/.test(profilo.avviso) && ' Il vitigno è il tipo d’uva.'),
    el('div', { class: 'palato' }, domande.map((d) => barra(d, profilo.palato[d.id]))),
    tipologia.id === 'bianco' && el('p', { class: 'nota' }, 'Niente tannino: nei bianchi quasi non c’è.'));
}

// Un id che questa versione dell'app non conosce si salta: i dati possono essere più nuovi del codice.
function conIcone(titolo, nomeIcona, ids, vocabolario) {
  const voci = ids.map((id) => vocabolario.find((x) => x.id === id)).filter(Boolean);
  return el('div', { class: 'blocco' }, el('h2', {}, icona(nomeIcona), titolo),
    el('ul', { class: 'con-icone' }, voci.map((x) => el('li', {}, icona(x.id), x.nome, ' '))));
}

export const profumiEAbbinamenti = ({ profilo }) => el('section', { class: 'riquadro', 'aria-label': 'Profumi e abbinamenti' },
  conIcone('Profumi tipici', 'profumi', profilo.profumi, PROFUMI),
  conIcone('Abbinamenti', 'abbinamenti', profilo.abbinamenti, ABBINAMENTI));

/** Una riga dell'elenco: icona, cosa, quanto, e sotto, in piccolo, il resto. */
export const riga = (nomeIcona, cosa, quanto, sotto) => el('li', {},
  icona(nomeIcona), el('span', { class: 'cosa' }, cosa), ' ', el('span', { class: 'quanto' }, quanto), ' ', sotto && el('span', { class: 'sotto-riga' }, sotto));

export function temperaturaEPrezzi({ profilo }) {
  return el('section', { class: 'riquadro', 'aria-label': 'Temperatura e prezzo' },
    el('ul', { class: 'righe' },
      riga('temperatura', 'Temperatura', profilo.temperatura),
      riga('supermercato', 'Supermercato', euroDaA(profilo.prezzo.supermercato)),
      riga('enoteca', 'Enoteca', euroDaA(profilo.prezzo.enoteca))),
    el('p', { class: 'nota' }, 'Prezzi indicativi, 2026.'));
}

export function provaAnche({ profilo, tipologia }, dati) {
  const den = profilo.provaAnche.map((id) => dati.mappaDen.get(id)).filter(Boolean);
  if (!den.length) return null;
  return el('section', { class: 'riquadro', 'aria-labelledby': 't-prova' },
    el('h2', { id: 't-prova' }, icona('prova-anche'), 'Se ti piace, prova anche'),
    el('ul', { class: 'elenco' }, den.map((d) => {
      const simile = d.tipologie.includes(tipologia.id) ? tipologia.id : d.tipologie[0];
      return rigaVino({
        href: rotta('scheda', 'den', d.id, ...(d.tipologie.length > 1 ? [simile] : [])),
        segno: goccia(simile), nome: d.nome, meta: `${d.tipo} · ${d.regione}`,
      });
    })));
}
