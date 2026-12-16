// La lista della casa: da comprare, comprati da assaggiare, assaggiati, in casa.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { filtra, SCHEDE, schede, ultimoAssaggio } from '../lista.js';
import { altro, chi, daChi } from '../persone.js';
import { intero } from '../vini-casa.js';
import { tipologiaDi } from '../modello-scheda.js';
import { trovato } from '../trovati.js';
import { ETICHETTE_VOTO, TIPOLOGIE } from '../vocabolario.js';
import { bottone, euro, goccia, iconaVoto, indietro, maiuscola, rigaVino } from './parti.js';
import { primaLaCasa } from './casa-parti.js';
import { adesso, contatore, guasto, muovi, quandoSiMuove } from './azioni.js';

export const personali = ['utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

const TITOLO = 'La nostra lista';
const NOMI = {
  'da-comprare': ['Da comprare', 'supermercato'], comprati: ['Comprati', 'comprato'], assaggiati: ['Assaggiati', 'assaggiato'], 'in-casa': ['In casa', 'in-casa'],
};

const link = (vista, parametri, segno, testo, classe) => el('a', { class: `tasto ${classe}`, href: rotta(vista, ...parametri) }, icona(segno), testo);
const scansiona = () => link('scansiona', [], 'scansiona', 'Scansiona', 'primario');
/** Una scheda senza vini: cosa ci finisce, e da dove si comincia. */
const VUOTE = {
  'da-comprare': () => ['Niente da comprare. Quando un vino vi incuriosisce, apri la sua scheda e tocca «Aggiungi alla lista».', scansiona(), link('cerca', [], 'cerca', 'Cerca', 'tonale')],
  comprati: (s) => ['Nessuna bottiglia da assaggiare. Qui trovi quelle comprate, finché uno dei due non le assaggia.',
    s['da-comprare'].length ? link('lista', ['da-comprare'], 'supermercato', 'Vedi da comprare', 'primario') : scansiona()],
  assaggiati: (s) => ['Ancora nessun assaggio. Dopo il primo sorso tocca «L’ho assaggiato»: qui restano i vostri voti.',
    s.comprati.length ? link('lista', ['comprati'], 'comprato', 'Vedi i comprati', 'primario') : scansiona()],
  'in-casa': (s) => ['Nessuna bottiglia in casa. Si aggiungono da sole quando tocchi «L’abbiamo comprato».',
    s['da-comprare'].length ? link('lista', ['da-comprare'], 'supermercato', 'Vedi da comprare', 'primario') : scansiona()],
};

// I filtri restano con la pagina: si ritrovano tornando indietro da una scheda.
const leggiFiltri = () => history.state?.filtri ?? {};
const segnaFiltri = (filtri) => history.replaceState({ ...history.state, filtri }, '');

/** I bottoncini dei filtri; un secondo tocco spegne. `titolo`: quelli accesi, anche a riquadro chiuso. */
function filtri(ctx, vini, rifai) {
  const accesi = leggiFiltri();
  const lei = altro(ctx.casa, ctx.utente.uid);
  const presenti = TIPOLOGIE.filter((t) => vini.some((v) => v.tipo === t));
  const gruppi = [
    ['voto', 'Voto', Object.entries(ETICHETTE_VOTO).map(([id, nome]) => [id, nome, iconaVoto(id)])],
    presenti.length > 1 && ['tipologia', 'Vino', presenti.map((t) => [t, maiuscola(t), goccia(t)])],
    lei && ['chi', 'Di chi', [['io', 'Tu', icona('da-solo')], ['altro', chi(ctx.casa, ctx.utente.uid, lei.uid), icona('da-solo')], ['tutti', 'Tutti e due', icona('con-amici')]]],
  ].filter(Boolean);
  const tocca = (campo, valore) => {
    const { [campo]: adesso, ...altri } = leggiFiltri();
    segnaFiltri(adesso === valore ? altri : { ...altri, [campo]: valore });
    rifai();
  };
  const detti = gruppi.flatMap(([campo, , voci]) => voci.filter(([id]) => accesi[campo] === id).map(([, nome]) => nome));
  return el('details', { class: 'riquadro altro filtri' },
    el('summary', { 'aria-label': detti.length ? `Filtri accesi: ${detti.join(', ')}` : 'Filtri' },
      el('span', { class: 'cosa' }, icona('filtri', 'm'), 'Filtri', detti.length > 0 && el('span', { class: 'accesi' }, detti.join(' · '))), icona('apri', 'm')),
    el('div', {}, gruppi.map(([campo, titolo, voci]) => el('div', { class: 'gruppo', role: 'group', 'aria-label': titolo },
      el('p', { class: 'etichetta-campo' }, titolo),
      el('div', { class: 'chips' }, voci.map(([id, nome, segno]) => el('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(accesi[campo] === id), onclick: () => tocca(campo, id),
      }, segno, nome)))))));
}

function dettagli(ctx, v, scheda) {
  const { casa, utente, assaggi } = ctx;
  const voce = (segno, testo, classe) => el('span', { class: classe }, segno && icona(segno), testo);
  const spesa = (v.prezzo !== null || v.negozio) && voce('prezzo', [v.prezzo !== null && euro(v.prezzo), v.negozio].filter(Boolean).join(' · '));
  const voti = () => casa.membri.map((uid) => [uid, ultimoAssaggio(assaggi, v.id, uid)]).filter(([, a]) => a)
    .sort(([a]) => (a === utente.uid ? -1 : 1))
    .map(([uid, a]) => el('span', {}, el('b', {}, `${chi(casa, utente.uid, uid)}: `), iconaVoto(a.voto), ETICHETTE_VOTO[a.voto]));
  const bottiglie = v.inCasa > 0 && voce('in-casa', `${v.inCasa} in casa`);
  const da = daChi(casa, utente.uid, v.aggiuntoDa);
  const aggiunto = da && voce(null, `Aggiunto ${da}`, 'chi');
  return { 'da-comprare': [spesa, aggiunto], comprati: [bottiglie, spesa], assaggiati: [...voti(), bottiglie], 'in-casa': voti() }[scheda].filter(Boolean);
}

function tasti(ctx, v, scheda) {
  const mossa = (nome, segno, testo) => el('button', { type: 'button', class: 'tasto piccolo', name: `${nome}-${v.id}`, onclick: () => muovi(ctx, v.id, nome) }, icona(segno), testo);
  if (scheda === 'da-comprare') return el('div', { class: 'in-fila' }, mossa('comprato', 'comprato', 'L’abbiamo comprato'), mossa('togli', 'togli-lista', 'Togli'));
  if (scheda === 'comprati') return el('div', { class: 'in-fila' }, link('assaggio', [v.id], 'assaggiato', 'L’ho assaggiato', 'piccolo'), mossa('lista', 'aggiungi-lista', 'Rimetti in lista'));
  return scheda === 'in-casa' ? contatore(ctx, v.id, 'Bottiglie').nodo : null;
}

function riga(ctx, v, scheda) {
  const sotto = dettagli(ctx, v, scheda);
  const li = rigaVino({
    href: rotta('scheda', 'casa', v.id), segno: goccia(v.tipo), nome: v.nome, meta: v.produttore, sotto: sotto.length > 0 && el('span', { class: 'sotto' }, sotto),
  });
  li.className = `riga-lista ${scheda}`;
  li.append(...[tasti(ctx, v, scheda), guasto(ctx, v.id)].filter(Boolean));
  return li;
}

function riempi(contenitore, ctx) {
  const scheda = SCHEDE.includes(ctx.parametri[0]) ? ctx.parametri[0] : SCHEDE[0];
  // `tipo`: la tipologia solo quando è sicura; quella dedotta non colora la goccia e non passa il filtro.
  const vini = ctx.vini.map((v) => {
    const t = tipologiaDi(intero(v, { dati: ctx.dati, trovato }), ctx.dati);
    return { ...v, ...adesso(ctx, v.id), tipo: t?.sicura ? t.id : null };
  });
  const tutte = schede(vini, ctx.assaggi);
  const qui = tutte[scheda];
  const aperto = contenitore.querySelector('details.filtri')?.open;
  const rifai = () => riempi(contenitore, ctx);
  const conFiltri = scheda === 'assaggiati' && qui.length > 0;
  const riquadro = conFiltri && filtri(ctx, qui, rifai);
  if (riquadro && aperto) riquadro.open = true;
  const lei = altro(ctx.casa, ctx.utente.uid)?.uid ?? null;
  const visti = conFiltri ? filtra(qui, ctx.assaggi, leggiFiltri(), { io: ctx.utente.uid, altro: lei, tipologia: (v) => v.tipo }) : qui;

  const segno = (b) => b.name || b.textContent;
  const fuoco = contenitore.contains(document.activeElement) ? segno(document.activeElement) : null;
  contenitore.replaceChildren(...[
    indietro(ctx), el('h1', {}, TITOLO),
    el('div', { class: 'schede', role: 'group', 'aria-label': 'Quali vini' }, SCHEDE.map((s) => el('button', {
      type: 'button', 'aria-pressed': String(s === scheda), onclick: () => ctx.vai(rotta('lista', s), { sostituisci: true }),
    }, icona(NOMI[s][1]), el('span', {}, NOMI[s][0]), ' ', el('span', { class: 'quanti' }, tutte[s].length)))),
    riquadro,
    visti.length > 0 && el('ul', { class: 'elenco vini' }, visti.map((v) => riga(ctx, v, scheda))),
    !qui.length && (([testo, ...dove]) => el('section', { class: 'vuota' }, icona(NOMI[scheda][1], 'xg'), el('p', {}, testo), el('div', { class: 'tasti' }, dove)))(VUOTE[scheda](tutte)),
    qui.length > 0 && !visti.length && el('section', { class: 'vuota' }, el('p', { role: 'status' }, 'Nessun vino con questi filtri.'),
      el('div', { class: 'tasti' }, bottone('Togli i filtri', null, 'tonale', () => { segnaFiltri({}); rifai(); }))),
  ].filter(Boolean));
  if (fuoco && !contenitore.contains(document.activeElement)) [...contenitore.querySelectorAll('button')].find((b) => segno(b) === fuoco)?.focus({ preventScroll: true });
}

export function disegna(contenitore, ctx) {
  const prima = primaLaCasa(ctx, TITOLO);
  if (prima) { contenitore.replaceChildren(...prima); return; }
  quandoSiMuove(ctx, () => riempi(contenitore, ctx));
  riempi(contenitore, ctx);
}
