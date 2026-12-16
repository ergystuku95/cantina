// "Il mio gusto": cosa dicono i tuoi voti, le zone e le uve che preferisci, quante cose hai già scoperto.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { frasiGusto, preferiti, quantiMancano, scoperte, SOGLIE } from '../gusto.js';
import { servono, VINO } from '../gusto-parole.js';
import { gustiCasa } from '../gusti-casa.js';
import { ETICHETTE_VOTO, TIPOLOGIE } from '../vocabolario.js';
import { apribile } from './aperti.js';
import { coloreUva, goccia, gruppo, iconaVoto, indietro, riquadro, rigaVino, tastoScansiona } from './parti.js';
import { primaLaCasa } from './casa-parti.js';

export const personali = ['utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

const TITOLO = 'Il mio gusto';
const elenco = (righe) => el('ul', { class: 'elenco' }, righe);

const nessuno = () => el('section', { class: 'vuota' }, icona('gusto', 'xg'),
  el('p', {}, `Ancora nessun assaggio. Vota ${SOGLIE.minimoTotale} vini, almeno ${SOGLIE.minimoTipologia} dello stesso tipo: qui trovi cosa ti piace.`),
  el('div', { class: 'tasti' }, tastoScansiona()));

/** Quanti assaggi mancano per la tipologia a cui ne mancano meno; null se di una si può già parlare. */
function ancoraPochi(voci) {
  const quante = (t) => voci.filter((v) => v.tipologia === t).length;
  const [prima] = TIPOLOGIE.map((t) => ({ t, ...quantiMancano(voci, t) })).sort((a, b) => a.mancano - b.mancano || quante(b.t) - quante(a.t));
  return prima.mancano ? riquadro('pochi', 'assaggiato', 'Ancora pochi assaggi', el('p', {}, `${servono(prima, prima.t)} Poi ti dico cosa ti piace.`), tastoScansiona()) : null;
}

/** Una frase, e a un tocco i vini da cui viene. */
function frase(voci, { testo, tipologia, piaciuti, nonPiaciuti }) {
  const riga = (v) => {
    const { voto } = voci.find((x) => x.vino.id === v.id).assaggio;
    return rigaVino({ href: rotta('scheda', 'casa', v.id), segno: goccia(tipologia), nome: v.nome, sotto: el('span', { class: 'sotto' }, el('span', {}, iconaVoto(voto), ETICHETTE_VOTO[voto])) });
  };
  return el('li', { class: 'frase' }, el('p', { class: 'detta' }, goccia(tipologia), el('span', {}, testo)), ' ',
    apribile(`vini-${tipologia}`, `Lo dicono ${piaciuti.length + nonPiaciuti.length} ${VINO[tipologia].tanti}`, el('div', {},
      piaciuti.length > 0 && gruppo('Ti sono piaciuti', elenco(piaciuti.map(riga))), nonPiaciuti.length > 0 && gruppo('Ti hanno convinto meno', elenco(nonPiaciuti.map(riga))))));
}

function cosaTiPiace(voci, pochi) {
  const frasi = frasiGusto(voci);
  if (frasi.length) return riquadro('piace', 'gusto', 'Cosa ti piace', el('ul', { class: 'frasi' }, frasi.map((f) => frase(voci, f))));
  return pochi ? null : riquadro('piace', 'gusto', 'Cosa ti piace',
    el('p', {}, 'Dai tuoi voti non esce ancora una preferenza chiara. Prova vini diversi tra loro: più ne voti, più si capisce.'), tastoScansiona());
}

function preferite(voci, dati) {
  const { denominazioni, vitigni } = preferiti(voci);
  if (!denominazioni.length && !vitigni.length) return null;
  const quanti = (vini) => `${vini.length} ${vini.length === 1 ? 'vino' : 'vini'}`;
  return riquadro('preferite', 'sicuri', 'Le tue preferite',
    denominazioni.length > 0 && gruppo('Denominazioni', elenco(denominazioni.map(({ id, nome, vini }) => {
      const { tipo, regione } = dati.mappaDen.get(id);
      return rigaVino({ href: rotta('scheda', 'den', id), segno: icona('denominazione', 'm'), nome, meta: `${tipo} · ${regione} · ${quanti(vini)}` });
    }))),
    vitigni.length > 0 && gruppo('Vitigni', elenco(vitigni.map(({ id, nome, vini }) => {
      const { colore } = dati.mappaVit.get(id);
      return rigaVino({ href: rotta('scheda', 'vit', id), segno: goccia(colore), nome, meta: `${coloreUva(colore)} · ${quanti(vini)}` });
    }))));
}

function leScoperte(voci) {
  const { denominazioni, regioni, vitigni } = scoperte(voci);
  const riga = (segno, cosa, quanti) => el('li', {}, icona(segno), el('span', { class: 'cosa' }, cosa), ' ', el('span', { class: 'quanto' }, quanti), ' ');
  return riquadro('scoperte', 'esplora', 'Le tue scoperte', el('ul', { class: 'righe' },
    riga('assaggiato', 'Vini', voci.length), riga('denominazione', 'Denominazioni', denominazioni), riga('regione', 'Regioni', regioni), riga('vitigno', 'Vitigni', vitigni)));
}

export function disegna(contenitore, ctx) {
  const prima = primaLaCasa(ctx, TITOLO);
  if (prima) { contenitore.replaceChildren(...prima); return; }
  const { vociIo } = gustiCasa(ctx);
  const pochi = vociIo.length ? ancoraPochi(vociIo) : null;
  contenitore.replaceChildren(...[
    indietro(ctx), el('h1', {}, TITOLO),
    ...(vociIo.length ? [pochi, cosaTiPiace(vociIo, pochi), preferite(vociIo, ctx.dati), leScoperte(vociIo)] : [nessuno()]),
  ].filter(Boolean));
}
