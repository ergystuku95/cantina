// La scheda di un vino, di una denominazione o di un vitigno.
import { el, elSvg, soloHttps } from '../dom.js';
import { icona } from '../icone.js';
import { conCodice, rotta } from '../rotte.js';
import { modelloScheda } from '../modello-scheda.js';
import { cifraGiusta } from '../codici.js';
import { cercaCodice } from '../off.js';
import { ricorda, trovato } from '../trovati.js';
import { spiegaCodice } from '../esiti-codice.js';
import { daSalvare, nellaCasa } from '../vini-casa.js';
import { azioni } from './azioni.js';
import { perTePerVoi } from './per-te.js';
import { mettiVotoAltri } from './altri.js';
import { invito, NON_SALVATO, primaLaCasa, segnaGuasto } from './casa-parti.js';
import { avviso, bottone, coloreUva, daOpenFoodFacts, elencoO, iconaTipologia, indietro, maiuscola, pagina, rigaVitigno, tastoCerca, tastoHome } from './parti.js';
import { palato, profumiEAbbinamenti, provaAnche, temperaturaEPrezzi } from './profilo-vino.js';

export const personali = ['utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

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

const bottiglia = (tinta) => elSvg('svg', { viewBox: '0 0 48 124', 'aria-hidden': 'true', class: tinta },
  elSvg('path', { class: 'bottiglia-vetro', d: 'M19 3h10v30c0 5 11 9 11 22v62a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V55c0-13 11-17 11-22Z' }),
  elSvg('path', { class: 'bottiglia-vino', d: 'M9 70h30v47a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z' }),
  elSvg('rect', { class: 'bottiglia-carta', x: 11, y: 76, width: 26, height: 30, rx: 2 }),
  elSvg('path', { class: 'bottiglia-segno', d: 'M15 85h18M17 91h14M19 97h10' }));

// L'ultima foto arrivata: se la pagina si ridisegna si rimette quella, senza far lampeggiare il disegno.
let arrivata = null;

function foto({ foto: indirizzo, miniatura, tipologia }) {
  if (indirizzo && arrivata?.indirizzo === indirizzo && arrivata.cornice.ownerDocument === document) return arrivata.cornice;
  // Al suo posto c'è da subito la foto dell'etichetta, o il disegno: quella vera può anche non arrivare mai.
  const intanto = miniatura ? el('img', { alt: 'La foto dell’etichetta', src: miniatura }) : bottiglia(tipologia?.sicura ? `t-${tipologia.id}` : null);
  const cornice = el('div', { class: miniatura ? 'foto vera ritaglio' : 'foto' }, intanto);
  if (!indirizzo) return cornice;
  const img = el('img', { alt: 'Foto della bottiglia', hidden: true, src: indirizzo, referrerpolicy: 'no-referrer', decoding: 'async' });
  cornice.append(img);
  img.addEventListener('load', () => { img.hidden = false; cornice.className = 'foto vera'; cornice.replaceChildren(img); arrivata = { indirizzo, cornice }; });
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
  if (fonte === 'vit') voci.push(voce('Colore', iconaTipologia(tipologia), coloreUva(tipologia.id)));
  else if (tipologia) voci.push(voce('Tipologia', iconaTipologia(tipologia), nomeTipologia(m)));
  if (den?.sicura) voci.push(voce('Regione', icona('regione'), den.voce.regione));
  if (vit?.sicura && fonte !== 'vit') voci.push(voce('Vitigno', icona('vitigno'), vit.voce.nome));
  // Se la scheda è in arrivo le uve stanno lì sotto, coi loro link.
  if (fonte === 'den' && uve.length && profilo.stato !== 'in-arrivo') voci.push(voce('Vitigni', icona('vitigno'), el('span', {}, uve.map((v) => v.nome).join(', ')), true));
  return voci.length > 0 && el('ul', { class: 'dati-vino' }, voci);
}

// Il link per dire la denominazione o il vitigno giusti; solo per una bottiglia, e solo se c'è la casa in cui salvarlo.
const correggi = (m, ctx, campo, testo) => m.bottiglia && ctx.casa?.id && ctx.caricati
  && el('a', { class: 'collegamento', href: rotta('correggi', ctx.parametri[0], ctx.parametri[1], campo) }, testo, icona('avanti', 'm'));

function testata(m, ctx) {
  const { den, vit } = m;
  const nonEQuesto = (campo) => { const l = correggi(m, ctx, campo, 'Non è questo'); return l && el('span', { class: 'strade' }, l); };
  const incerti = [
    den && !den.sicura && avviso('denominazione', 'Probabilmente: ', el('b', {}, den.voce.nome), ' ', el('span', { class: 'sigla' }, den.voce.tipo), ` · ${den.voce.regione}`, nonEQuesto('den')),
    vit && !vit.sicura && avviso('vitigno', 'Probabilmente: ', el('b', {}, vit.voce.nome), nonEQuesto('vit')),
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
    onclick: () => ctx.vai(conCodice(rotta('scheda', 'den', den.voce.id, t), ctx), { sostituisci: true }),
  }, iconaTipologia({ id: t, sicura: true }), maiuscola(t))));

function inArrivo({ uve, dipendeDa }) {
  return el('section', { class: 'riquadro', 'aria-labelledby': 't-arrivo' },
    el('h2', { id: 't-arrivo' }, 'Scheda in arrivo'),
    el('p', {}, 'Com’è al palato, i profumi e i prezzi non ci sono ancora.'),
    uve.length > 0 && [
      el('p', { class: 'nota' }, dipendeDa ? `Se è davvero ${dipendeDa}, si fa di solito con queste uve:` : 'Intanto guarda le uve con cui si fa di solito:'),
      el('ul', { class: 'elenco' }, uve.map((v) => rigaVitigno(v, { href: rotta('scheda', 'vit', v.id) }))),
    ]);
}

function sconosciuto(m, ctx) {
  const scegli = m.bottiglia && ctx.casa?.id && ctx.caricati
    && el('a', { class: 'tasto tonale', href: rotta('correggi', ctx.parametri[0], ctx.parametri[1]) }, icona('cerca'), 'Scegli la zona o l’uva');
  return el('section', { class: 'riquadro' },
    el('p', {}, 'Non so ancora com’è questo vino.'),
    el('p', { class: 'nota' }, `${scegli ? 'Scegli' : 'Cerca'} la zona o l’uva che leggi sull’etichetta: ti dico com’è di solito.`),
    scegli || tastoCerca());
}

// Da dove vengono denominazione e vitigno. Anche quelli certi possono essere sbagliati: il nome può ingannare.
function origini(m, ctx) {
  return [['den', 'Denominazione', 'scelta', 'tolta'], ['vit', 'Vitigno', 'scelto', 'tolto']].map(([campo, nome, scelto, tolto]) => {
    const tolta = m.tolti?.includes(campo);
    const manuale = tolta || m[campo]?.manuale;
    const link = (tolta || m[campo]?.sicura) && correggi(m, ctx, campo, manuale ? 'Cambia' : 'Non è questo');
    return link && el('p', { class: 'da-dove' }, `${nome}: ${manuale ? `${tolta ? tolto : scelto} da voi` : 'dal nome del vino'}. `, link);
  }).filter(Boolean);
}

function fonti(m, ctx) {
  const { profilo, daOff } = m;
  const link = (profilo.fonti ?? []).filter((f) => soloHttps(f.url));
  const daDove = origini(m, ctx);
  if (!link.length && !daOff && !daDove.length) return null;
  return el('section', { class: 'fonti', 'aria-labelledby': 't-fonti' },
    el('h2', { id: 't-fonti' }, icona('fonti'), 'Fonti'),
    link.length > 0 && el('ul', {}, link.map((f) => el('li', {}, el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.titolo)))),
    daOff && el('p', {}, 'Bottiglia: Open Food Facts (ODbL).'), daDove);
}

// In fondo, per cambiare nome, produttore, prezzo e negozio di un vino della casa, o toglierlo.
const modifica = ({ bottiglia: b }, ctx) => b?.casa && ctx.casa?.id && ctx.caricati
  && el('p', { class: 'modifica' }, el('a', { class: 'collegamento', href: rotta('modifica', b.casa.id) }, icona('note'), 'Modifica'));

// Una bottiglia trovata in diretta nel catalogo non c'è: nella casa si salva da sola, per ritrovarla anche senza rete.
const salvate = new Set();
function salvaDaSola({ bottiglia: b }, { casa, caricati, archivio, utente }) {
  const k = `${casa?.id}/${b?.voce?.codice}`;
  if (!b?.inDiretta || b.casa || !casa?.id || !caricati || salvate.has(k)) return;
  salvate.add(k);
  archivio.salvaVino(casa.id, daSalvare(b.vino, utente.uid)).catch((e) => { salvate.delete(k); segnaGuasto(e); }); // riaprendo la scheda si riprova
}

/** Cercando il codice che nessuno conosce si è arrivati a un vostro vino che un codice non ce l'ha: se è la stessa bottiglia lo prende. */
function suoCodice({ bottiglia: b }, ctx) {
  const { casa, caricati, vini, archivio, utente, codice } = ctx;
  if (!codice || !caricati || !b?.casa || b.casa.codice || nellaCasa(codice, vini)) return null;
  const guasto = el('p', { class: 'errore', role: 'alert' });
  const si = bottone('Sì, collegalo', 'spunta', 'tonale', async () => {
    guasto.replaceChildren();
    si.disabled = true;
    try {
      await archivio.salvaVino(casa.id, daSalvare(b.casa, utente.uid, { id: b.casa.id, codice })); // il vino nuovo arriva da solo, e la domanda sparisce
    } catch (e) {
      segnaGuasto(e);
      guasto.replaceChildren(icona('attenzione'), NON_SALVATO);
      si.disabled = false;
    }
  });
  return el('section', { class: 'riquadro' }, el('p', {}, `Il codice che hai ${ctx.digitato ? 'scritto' : 'scansionato'} è di questo vino?`), guasto, si);
}

// Se la pagina si ridisegna mentre si aspetta, la domanda resta quella di prima.
const domande = new Map();
function chiedi(codice, ctx) {
  if (!domande.has(codice)) {
    const cerca = ctx.strumenti?.cercaCodice ?? cercaCodice;
    domande.set(codice, cerca(codice, { ctx: ctx.dati }).catch((errore) => ({ errore })).finally(() => domande.delete(codice)));
  }
  return domande.get(codice);
}

// Un codice che non è nel catalogo né tra quelli già trovati (un link, o la pagina ricaricata): si chiede in diretta.
async function inDiretta(contenitore, ctx) {
  const [, codice] = ctx.parametri;
  contenitore.replaceChildren(indietro(ctx), el('h1', { role: 'status' }, 'Cerco questa bottiglia…'));
  const esito = await chiedi(codice, ctx);
  if (ctx.segnale.aborted) return;
  if (esito.esito === 'vino') {
    ricorda(esito.voce);
    mostra(contenitore, ctx, modelloScheda(ctx.parametri, { ...ctx, trovato: () => esito.voce }));
    return;
  }
  const { titolo, testo, riprova, daOff } = spiegaCodice(esito);
  const riprovaQui = () => el('button', { type: 'button', class: 'tasto primario', onclick: () => inDiretta(contenitore, ctx) }, 'Riprova');
  contenitore.replaceChildren(...pagina(ctx, titolo, testo, riprova ? riprovaQui() : tastoHome(),
    tastoCerca(conCodice(rotta('cerca'), { codice: esito.esito !== 'non-vino' && codice, digitato: true }))));
  if (daOff) contenitore.append(daOpenFoodFacts());
}

export function disegna(contenitore, ctx) {
  const m = modelloScheda(ctx.parametri, { ...ctx, trovato });
  if (m) return mostra(contenitore, ctx, m);
  const [fonte, id] = ctx.parametri;
  const prima = fonte === 'casa' && ctx.accesso && primaLaCasa(ctx, 'Il vino');
  if (prima) { contenitore.replaceChildren(...prima); return; }
  if (fonte === 'catalogo' && cifraGiusta(id)) return inDiretta(contenitore, ctx);
  contenitore.replaceChildren(...pagina(ctx, ...NON_TROVO[fonte], tastoHome(), tastoCerca()));
}

function mostra(contenitore, ctx, m) {
  const { dati } = ctx;
  const { stato } = m.profilo;
  contenitore.replaceChildren(...[
    indietro(ctx),
    testata(m, ctx),
    suoCodice(m, ctx),
    m.scelte.length > 0 && scelta(m, ctx),
    perTePerVoi(ctx, m),
    azioni(ctx) ?? invito(ctx),
    ...(stato === 'completo' ? [palato(m), profumiEAbbinamenti(m), temperaturaEPrezzi(m), provaAnche(m, dati)] : []),
    stato === 'in-arrivo' && inArrivo(m),
    stato === 'sconosciuto' && sconosciuto(m, ctx),
    fonti(m, ctx),
    modifica(m, ctx),
  ].filter(Boolean));
  mettiVotoAltri(contenitore, ctx, m);
  salvaDaSola(m, ctx);
}
