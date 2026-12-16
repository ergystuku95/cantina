// La scheda di un vino, di una denominazione o di un vitigno.
import { el, elSvg, soloHttps } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { modelloScheda } from '../modello-scheda.js';
import { cifraGiusta } from '../codici.js';
import { cercaCodice } from '../off.js';
import { ricorda, trovato } from '../trovati.js';
import { spiegaCodice } from '../esiti-codice.js';
import { avviso, daOpenFoodFacts, elencoO, indietro, maiuscola, pagina, rigaVitigno, tastoCerca, tastoHome } from './parti.js';
import { palato, profumiEAbbinamenti, provaAnche, temperaturaEPrezzi } from './profilo-vino.js';

const SPIEGA_TIPO = {
  IGT: 'IGT: vino di una zona ampia, con regole più libere di DOC e DOCG.',
  DOC: 'DOC: vino di una zona precisa, fatto seguendo regole scritte.',
  DOCG: 'DOCG: vino di una zona precisa, con le regole più severe e più controlli.',
};
const NON_TROVO = {
  catalogo: ['Non trovo questo vino', 'Nel catalogo non c’è, o non c’è più. Prova a cercarlo per nome.'],
  casa: ['Non trovo questo vino', 'Non è tra i vini della casa.'],
  den: ['Non trovo questa denominazione', 'Forse il link è vecchio. Prova a cercarla per nome.'],
  vit: ['Non trovo questo vitigno', 'Forse il link è vecchio. Prova a cercarlo per nome.'],
};

// Colore solo quando la tipologia è sicura.
const iconaTipologia = ({ id, sicura }) => icona(id === 'spumante' ? 'spumante' : 'tipologia', sicura ? `t-${id}` : '');

const bottiglia = (tinta) => elSvg('svg', { viewBox: '0 0 48 124', 'aria-hidden': 'true', class: tinta },
  elSvg('path', { class: 'bottiglia-vetro', d: 'M19 3h10v30c0 5 11 9 11 22v62a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V55c0-13 11-17 11-22Z' }),
  elSvg('path', { class: 'bottiglia-vino', d: 'M9 70h30v47a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z' }),
  elSvg('rect', { class: 'bottiglia-carta', x: 11, y: 76, width: 26, height: 30, rx: 2 }),
  elSvg('path', { class: 'bottiglia-segno', d: 'M15 85h18M17 91h14M19 97h10' }));

function foto({ foto: indirizzo, tipologia }) {
  const disegno = bottiglia(tipologia?.sicura ? `t-${tipologia.id}` : null);
  if (!indirizzo) return el('div', { class: 'foto' }, disegno);
  // Il disegno c'è da subito: la foto prende il suo posto solo quando è arrivata, e può anche non arrivare mai.
  const img = el('img', { alt: 'Foto della bottiglia', hidden: true, src: indirizzo, referrerpolicy: 'no-referrer', decoding: 'async' });
  const cornice = el('div', { class: 'foto' }, disegno, img);
  img.addEventListener('load', () => { img.hidden = false; cornice.className = 'foto vera'; cornice.replaceChildren(img); });
  img.addEventListener('error', () => img.remove());
  return cornice;
}

// "Bianco" se è sicuro, "Probabilmente bianco" se lo dice un indizio, "Rosso o bianco?" se non lo dice niente.
function nomeTipologia({ tipologia: { id, sicura, indovinata }, altreTipologie }) {
  if (sicura) return maiuscola(id);
  return el('span', { class: 'dedotto' }, indovinata ? `${maiuscola(elencoO([id, ...altreTipologie]))}?` : `Probabilmente ${id}`);
}

// Qui solo dati certi, o la tipologia coi suoi dubbi: i collegamenti probabili stanno negli avvisi.
function datiVino(m) {
  const { fonte, den, vit, tipologia, uve, profilo } = m;
  const voce = (nome, segno, valore, intera = false) => el('li', { title: nome, class: intera && 'intera' },
    segno, el('span', { class: 'nascosto' }, `${nome}: `), valore, ' ');
  const voci = [];
  if (den?.sicura) {
    const sigla = el('span', { class: 'sigla' }, den.voce.tipo);
    voci.push(voce('Denominazione', icona('denominazione'), fonte === 'den' ? sigla : el('span', {}, den.voce.nome, ' ', sigla), fonte !== 'den'));
  }
  if (fonte === 'vit') voci.push(voce('Colore', iconaTipologia(tipologia), tipologia.id === 'bianco' ? 'Uva bianca' : 'Uva rossa'));
  else if (tipologia) voci.push(voce('Tipologia', iconaTipologia(tipologia), nomeTipologia(m)));
  if (den?.sicura) voci.push(voce('Regione', icona('regione'), den.voce.regione));
  if (vit?.sicura && fonte !== 'vit') voci.push(voce('Vitigno', icona('vitigno'), vit.voce.nome));
  // Se la scheda è in arrivo le uve stanno lì sotto, coi loro link.
  if (fonte === 'den' && uve.length && profilo.stato !== 'in-arrivo') voci.push(voce('Vitigni', icona('vitigno'), el('span', {}, uve.map((v) => v.nome).join(', ')), true));
  return voci.length > 0 && el('ul', { class: 'dati-vino' }, voci);
}

function testata(m) {
  const { den, vit } = m;
  const incerti = [
    den && !den.sicura && avviso('denominazione', 'Probabilmente: ', el('b', {}, den.voce.nome), ' ', el('span', { class: 'sigla' }, den.voce.tipo), ` · ${den.voce.regione}`),
    vit && !vit.sicura && avviso('vitigno', 'Probabilmente: ', el('b', {}, vit.voce.nome)),
  ].filter(Boolean);
  return el('section', { class: 'riquadro etichetta', 'aria-label': 'Il vino' },
    el('div', { class: 'testata-vino' }, foto(m), el('div', { class: 'titoli' },
      el('h1', { class: 'nome-vino' }, m.nome), ' ',
      m.produttore && el('p', { class: 'produttore' }, m.produttore), ' ',
      m.misura && el('p', { class: 'formato' }, m.misura), ' ',
      m.fonte === 'vit' && el('p', { class: 'formato' }, 'Vitigno, cioè un tipo d’uva'))), ' ',
    datiVino(m),
    incerti,
    incerti.length > 0 && el('p', { class: 'spiega-breve' }, 'L’ho dedotto dai dati della bottiglia: non è sicuro.'),
    den && el('p', { class: 'spiega-breve' }, SPIEGA_TIPO[den.voce.tipo]));
}

const scelta = ({ den, scelte, tipologia }, ctx) => el('div', { class: 'chips scelta-tipologia', role: 'group', 'aria-label': 'Quale tipologia' },
  scelte.map((t) => el('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(t === tipologia.id),
    onclick: () => ctx.vai(rotta('scheda', 'den', den.voce.id, t), { sostituisci: true }),
  }, iconaTipologia({ id: t, sicura: true }), maiuscola(t))));

function inArrivo({ uve, dipendeDa }) {
  return el('section', { class: 'riquadro', 'aria-labelledby': 't-arrivo' },
    el('h2', { id: 't-arrivo' }, 'Scheda in arrivo'),
    el('p', {}, 'Com’è al palato, i profumi e i prezzi non ci sono ancora.'),
    uve.length > 0 && [
      el('p', { class: 'nota' }, dipendeDa ? `Se è davvero ${dipendeDa}, si fa di solito con queste uve:` : 'Intanto guarda le uve con cui si fa di solito:'),
      el('ul', { class: 'elenco' }, uve.map((v) => rigaVitigno(v, rotta('scheda', 'vit', v.id)))),
    ]);
}

const sconosciuto = () => el('section', { class: 'riquadro' },
  el('p', {}, 'Non so ancora com’è questo vino.'),
  el('p', { class: 'nota' }, 'Cerca la zona o l’uva che leggi sull’etichetta: ti dico com’è di solito.'),
  tastoCerca());

function fonti({ profilo, fonte }) {
  const link = (profilo.fonti ?? []).filter((f) => soloHttps(f.url));
  if (!link.length && fonte !== 'catalogo') return null;
  return el('section', { class: 'fonti', 'aria-labelledby': 't-fonti' },
    el('h2', { id: 't-fonti' }, icona('fonti'), 'Fonti'),
    link.length > 0 && el('ul', {}, link.map((f) => el('li', {}, el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.titolo)))),
    fonte === 'catalogo' && el('p', {}, 'Bottiglia: Open Food Facts (ODbL).'));
}

// Un codice che non è nel catalogo né tra quelli già trovati (un link, o la pagina ricaricata): si chiede in diretta.
async function inDiretta(contenitore, ctx) {
  const [, codice] = ctx.parametri;
  contenitore.replaceChildren(indietro(ctx), el('h1', { role: 'status' }, 'Cerco questa bottiglia…'));
  const cerca = ctx.strumenti?.cercaCodice ?? cercaCodice;
  const esito = await cerca(codice, { ctx: ctx.dati, segnale: ctx.segnale }).catch((errore) => ({ errore }));
  if (ctx.segnale.aborted) return;
  if (esito.esito === 'vino') {
    ricorda(esito.voce);
    mostra(contenitore, ctx, modelloScheda(ctx.parametri, { ...ctx, trovato: () => esito.voce }));
    return;
  }
  const { titolo, testo, riprova, daOff } = spiegaCodice(esito);
  const riprovaQui = () => el('button', { type: 'button', class: 'tasto primario', onclick: () => inDiretta(contenitore, ctx) }, 'Riprova');
  contenitore.replaceChildren(...pagina(ctx, titolo, testo, riprova ? riprovaQui() : tastoHome(), tastoCerca()));
  if (daOff) contenitore.append(daOpenFoodFacts());
}

export function disegna(contenitore, ctx) {
  const m = modelloScheda(ctx.parametri, { ...ctx, trovato });
  if (m) return mostra(contenitore, ctx, m);
  const [fonte, id] = ctx.parametri;
  if (fonte === 'catalogo' && cifraGiusta(id)) return inDiretta(contenitore, ctx);
  contenitore.replaceChildren(...pagina(ctx, ...NON_TROVO[fonte], tastoHome(), tastoCerca()));
}

function mostra(contenitore, ctx, m) {
  const { dati } = ctx;
  const { stato } = m.profilo;
  contenitore.replaceChildren(...[
    indietro(ctx),
    testata(m),
    m.scelte.length > 0 && scelta(m, ctx),
    ...(stato === 'completo' ? [palato(m), profumiEAbbinamenti(m), temperaturaEPrezzi(m), provaAnche(m, dati)] : []),
    stato === 'in-arrivo' && inArrivo(m),
    stato === 'sconosciuto' && sconosciuto(),
    fonti(m),
  ].filter(Boolean));
}
