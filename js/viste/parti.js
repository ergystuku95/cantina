// Pezzi comuni a più viste.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { spezza } from '../glossario.js';

/** 8,50 € · 8 € */
export const euro = (n) => `${n.toLocaleString('it-IT', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** 4–7 €, o 5 € se gli estremi sono uguali. */
export const euroDaA = ([min, max]) => (min === max ? `${min} €` : `${min}–${max} €`);
export const iconaVoto = (voto) => icona(voto === 'no' ? 'non-mi-piace' : voto);

export const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);

export const coloreUva = (colore) => (colore === 'bianco' ? 'Uva bianca' : 'Uva rossa');

/** 'rosso, bianco o dolce' */
export const elencoO = (voci) => voci.join(', ').replace(/, ([^,]*)$/, ' o $1');

export function indietro(ctx) {
  const torna = (e) => { e.preventDefault(); ctx.indietro(); };
  return el('div', { class: 'su' }, el('a', { class: 'indietro', href: '#home', onclick: torna }, icona('indietro'), 'Indietro'));
}

/** Un bottone con icona e testo; senza icona `segno` è null. */
export const bottone = (testo, segno, classe, fai) => el('button', { type: 'button', class: `tasto ${classe}`.trim(), onclick: fai }, segno && icona(segno), testo);
export const tastoHome = () => el('a', { class: 'tasto primario', href: '#home' }, 'Torna alla home');
export const tastoScansiona = () => el('a', { class: 'tasto primario', href: '#scansiona' }, icona('scansiona'), 'Scansiona');
export const tastoCerca = (verso = '#cerca') => el('a', { class: 'tasto tonale', href: verso }, icona('cerca'), 'Cerca');

/** Una pagina con solo un titolo, una frase e qualche tasto. */
export const pagina = (ctx, titolo, testo, ...tasti) => [
  indietro(ctx), el('h1', {}, titolo), el('p', {}, testo), el('div', { class: 'tasti' }, tasti),
];

/** Una sezione col suo titolo; `id`: unico nella pagina. */
export const riquadro = (id, segno, titolo, ...figli) => el('section', { class: 'riquadro', 'aria-labelledby': `t-${id}` },
  el('h2', { id: `t-${id}` }, icona(segno), titolo), ' ', figli);
/** Una parte di un riquadro, col suo titolo piccolo. */
export const gruppo = (titolo, ...figli) => [el('h3', { class: 'gruppo-titolo' }, titolo), ' ', figli, ' '];

/** L'icona di una tipologia, colorata solo quando è sicura. */
export const iconaTipologia = ({ id, sicura }) => icona(id === 'spumante' ? 'spumante' : 'tipologia', sicura ? `t-${id}` : '');

/** Goccia col colore della tipologia; vuota quando non è sicura. */
export const goccia = (tipologia = null) => el('span', {
  class: `goccia ${tipologia ? `t-${tipologia}` : ''}`.trim(),
  role: tipologia && 'img', 'aria-label': tipologia && maiuscola(tipologia), 'aria-hidden': tipologia ? null : 'true',
});

/** Riga di un elenco di vini: segno (goccia o icona), nome, dettagli e freccia. Con `fai` è un bottone invece di un link. */
export const rigaVino = ({ href, fai, segno, nome, meta, sotto, azione }) => el('li', {}, el(fai ? 'button' : 'a', { class: 'vino', href, type: fai && 'button', onclick: fai },
  segno,
  el('span', { class: 'testo' }, el('span', { class: 'nome' }, nome), ' ', meta && el('span', { class: 'meta' }, meta), sotto),
  azione ? el('span', { class: 'azione' }, azione, icona('avanti', 'm')) : icona('avanti', 'm')));

/** Riga di una denominazione. */
export const rigaDenominazione = (d, verso) => rigaVino({ ...verso, segno: icona('denominazione', 'm'), nome: d.nome, meta: `${d.tipo} · ${d.regione}` });

/** Riga di un vitigno. `verso`: { href } o { fai }. */
export const rigaVitigno = (v, verso) => rigaVino({
  ...verso, segno: goccia(v.colore), nome: v.nome, meta: coloreUva(v.colore),
});

/** Dato dedotto o generico: riquadro tratteggiato, per non sembrare mai certo. */
export const avviso = (nomeIcona, ...figli) => el('div', { class: 'avviso' }, icona(nomeIcona), el('div', {}, figli));

/** Da dove vengono i dati presi in diretta, con le due sigle spiegate a un tocco. */
export const daOpenFoodFacts = () => el('details', { class: 'altro dati-off' },
  el('summary', {}, 'Dati: Open Food Facts, licenza ODbL', icona('apri', 'm')),
  el('p', { class: 'nota' }, 'Open Food Facts è un catalogo di prodotti scritto da volontari: può avere errori. ODbL è la licenza che lascia usare i dati a tutti, dicendo da dove vengono.'));

let contatore = 0;

/** Il testo di una scheda: ogni parola del glossario è un tasto che apre la sua spiegazione qui sotto. Gli apostrofi dei dati diventano tipografici. */
export function testoSpiegato(testo, classe) {
  const spiega = el('p', { class: 'spiega sotto-testo', id: `spiega-${++contatore}`, hidden: true });
  const tasti = [];
  const tocca = (tasto, voce) => {
    const apri = tasto.getAttribute('aria-expanded') !== 'true';
    for (const t of tasti) t.setAttribute('aria-expanded', String(apri && t === tasto));
    spiega.replaceChildren(el('b', {}, `${voce.nome}: `), voce.spiegazione);
    spiega.hidden = !apri;
  };
  const pezzi = spezza(testo?.replaceAll("'", '’'));
  const nodi = [];
  for (let i = 0; i < pezzi.length; i++) {
    if (typeof pezzi[i] === 'string') { nodi.push(pezzi[i]); continue; }
    const { testo: parola, voce } = pezzi[i];
    const tasto = el('button', {
      type: 'button', class: 'termine', 'aria-expanded': 'false', 'aria-controls': spiega.id, onclick: () => tocca(tasto, voce),
    }, parola);
    tasti.push(tasto);
    // La punteggiatura che segue resta attaccata al tasto anche a fine riga.
    const segni = typeof pezzi[i + 1] === 'string' ? pezzi[i + 1].match(/^[^\s\p{L}\p{N}]*/u)[0] : '';
    if (segni) pezzi[i + 1] = pezzi[i + 1].slice(segni.length);
    nodi.push(el('span', { class: 'unito' }, tasto, segni));
  }
  return [el('p', { class: classe }, nodi), spiega];
}
