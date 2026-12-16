// "Stasera": le domande in alto e tre idee sotto, che si rifanno a ogni tocco.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { candidati, maiAssaggiati } from '../gusto.js';
import { gustiCasa } from '../gusti-casa.js';
import { ultimoAssaggio } from '../lista.js';
import { modelloVino } from '../modello-scheda.js';
import { chi } from '../persone.js';
import { proposteStasera } from '../stasera.js';
import { percheManca } from '../stasera-manca.js';
import { trovato } from '../trovati.js';
import { intero } from '../vini-casa.js';
import { CIBI, SPESE, TIPOLOGIE } from '../vocabolario.js';
import { calcolato, giudizio, seDavvero } from './giudizi.js';
import { avviso, bottone, coloreUva, euro, euroDaA, iconaTipologia, indietro, maiuscola } from './parti.js';
import { primaLaCasa, votoDi } from './casa-parti.js';

export const personali = ['utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

const TITOLO = 'Stasera';
const NOMI_SPESE = { 'fino-10': 'Fino a 10 €', '10-20': '10–20 €', 'oltre-20': 'Oltre 20 €' };
const IDEE = { inCasa: ['in-casa', 'In casa'], sicuro: ['sicuri', 'Un vino sicuro'], esplora: ['esplora', 'Uno da esplorare'] };
const DOVE = { supermercato: 'al supermercato', enoteca: 'in enoteca' };

// Le ultime scelte restano finché l'app è aperta: si ritrovano tornando da una scheda.
const DA_CAPO = Object.freeze({ perChi: 'insieme', tipologia: null, cibo: null, spesa: null });
let scelte = DA_CAPO;
/** Chi esce dall'account non lascia le sue scelte a chi entra dopo. */
export const dimentica = () => { scelte = DA_CAPO; };

const quanto = ({ prezzo, dove }) => prezzo !== null && el('span', {}, icona(dove ?? 'prezzo'), dove ? `${euroDaA(prezzo)} ${DOVE[dove]}` : euro(prezzo));

/** Un candidato: { meta, spesa, verso }, come quelli di un vino della casa. `vociAltro`: per me può essere nuovo e per l'altra persona no. */
function delCandidato({ voce, ...x }, dati, vociAltro) {
  const { tipo, id, tipologia } = voce;
  const den = tipo === 'den' && dati.mappaDen.get(id);
  const nuovo = (o) => (maiAssaggiati([voce], vociAltro).length ? `mai assaggiat${o}` : `nuov${o} per te`);
  return {
    meta: den ? [maiuscola(tipologia), den.tipo, den.regione, nuovo('o')] : [coloreUva(tipologia), nuovo('a')],
    spesa: quanto(x), verso: rotta('scheda', tipo, id, ...(den ? [tipologia] : [])),
  };
}

/** Un vino della casa: { meta, spesa, verso, daSapere }. Quanto costa si dice solo se è da comprare. */
function dellaCasa(quale, { voce, giudizi, ...x }, dati) {
  const m = modelloVino(voce, dati);
  // Cosa viene dal profilo: se va bene col cibo, la fascia di prezzo, un giudizio. Due voti no.
  const usato = scelte.cibo !== 'niente' || (quale === 'sicuro' && !!x.dove) || calcolato(giudizi.io) || calcolato(giudizi.altro);
  const bottiglie = `${voce.inCasa} ${voce.inCasa === 1 ? 'bottiglia' : 'bottiglie'}`;
  const dove = quale === 'inCasa' ? bottiglie : voce.inCasa > 0 ? `${bottiglie} in casa` : voce.stato === 'in-lista' ? 'nella lista' : 'da comprare';
  return {
    meta: [voce.produttore, m.den?.sicura && m.den.voce.tipo, dove], spesa: quale === 'sicuro' && quanto(x), verso: rotta('scheda', 'casa', voce.id),
    daSapere: seDavvero(m, usato) ?? (usato && m.profilo.avviso && `${m.profilo.avviso}.`),
  };
}

/** Una delle tre idee. `manca`: la frase da mettere al suo posto, se non c'è. */
function idea(ctx, quale, x, { lei, vociAltro }, manca) {
  const [segno, titolo] = IDEE[quale];
  const tipo = el('h3', { class: 'tipo' }, icona(segno), titolo);
  if (!x) return el('section', { class: 'riquadro proposta', 'aria-label': titolo }, tipo, ' ', el('p', {}, manca));
  const { meta, spesa, verso, daSapere } = quale === 'esplora' ? delCandidato(x, ctx.dati, vociAltro) : dellaCasa(quale, x, ctx.dati);
  // Chi l'ha già assaggiato ha il suo voto, gli altri il giudizio. Un candidato non è un vino della casa: voti non ne ha.
  const persona = (uid, g) => {
    const suo = quale !== 'esplora' && ultimoAssaggio(ctx.assaggi, x.voce.id, uid);
    return [suo ? votoDi(ctx, uid, suo.voto) : giudizio(g, { chi: chi(ctx.casa, ctx.utente.uid, uid) }), ' '];
  };
  return el('section', { class: 'riquadro proposta', 'aria-label': titolo }, tipo, ' ',
    el('p', { class: 'nome-vino' }, x.voce.nome), ' ', el('p', { class: 'formato' }, meta.filter(Boolean).join(' · ')), ' ',
    el('p', { class: 'sotto' }, persona(ctx.utente.uid, x.giudizi.io), x.giudizi.altro && persona(lei.uid, x.giudizi.altro), spesa), ' ',
    el('p', { class: 'perche' }, x.perche), ' ', daSapere && avviso('avviso', daSapere),
    el('a', { class: 'collegamento', href: verso, 'aria-label': `Apri la scheda di ${x.voce.nome}` }, 'Apri la scheda', icona('avanti', 'm')));
}

/** Se non c'è proprio niente: cosa cambiare. `prove`: [cambio, nome del tasto], solo quelle che portano a qualcosa. */
const nessuna = (prove, scegli) => el('section', { class: 'vuota' }, icona('stasera', 'xg'), el('h2', { tabindex: '-1' }, 'Nessuna idea'), ' ',
  el('p', {}, `Con queste scelte non trovo niente. ${prove.length ? 'Cambiane una:' : 'Prova a cambiare il vino e il cibo.'}`),
  prove.length > 0 && el('div', { class: 'tasti' }, prove.map(([cambio, nome]) => bottone(nome, null, 'tonale', () => scegli(cambio)))));

export function disegna(contenitore, ctx) {
  const prima = primaLaCasa(ctx, TITOLO, 'Entra per avere tre idee per stasera.');
  if (prima) { contenitore.replaceChildren(...prima); return; }
  const { dati } = ctx;
  const gusti = gustiCasa(ctx);
  const { lei } = gusti;
  const conti = { ...gusti, vini: ctx.vini.map((v) => intero(v, { dati, trovato })), candidati: candidati(dati), nomeAltro: lei?.nome ?? null };
  const proponi = (s) => proposteStasera(s, conti);
  const adesso = () => ({ ...scelte, perChi: lei ? scelte.perChi : 'io' });

  const segnaScelte = []; // ogni tasto dice se la sua scelta è quella di adesso
  const mangia = document.createTextNode('');
  const idee = el('div', { class: 'idee' });
  const annuncio = el('p', { class: 'nascosto', role: 'status' }); // VoiceOver legge quante idee ci sono, non le idee intere
  const tasto = (classe, campo, valore, ...figli) => {
    const b = el('button', { type: 'button', class: classe, onclick: () => {
      const prima = scelte.cibo && scelte.spesa;
      scelte = { ...scelte, [campo]: valore };
      aggiorna();
      if (!prima) mostraLe();
    } }, figli);
    segnaScelte.push(() => b.setAttribute('aria-pressed', String(adesso()[campo] === valore)));
    return [b, ' '];
  };
  const domanda = (segno, testo, nome, classe, tasti) => el('div', { class: 'domanda-stasera' },
    el('p', { class: 'etichetta-campo' }, icona(segno), testo), ' ', el('div', { class: classe, role: 'group', 'aria-label': nome }, tasti));

  function prove(s) {
    const tutte = [[{ tipologia: null }, 'Prova con «Scegli tu»'], ...Object.keys(SPESE).map((x) => [{ spesa: x }, `Prova ${NOMI_SPESE[x].toLowerCase()}`])];
    return tutte.filter(([cambio]) => Object.entries(cambio).some(([c, v]) => s[c] !== v) && Object.values(proponi({ ...s, ...cambio })).some(Boolean));
  }
  const cambia = (cambio) => { scelte = { ...scelte, ...cambio }; aggiorna(); idee.querySelector('h2').focus(); };

  function leIdee(s) {
    const trovate = proponi(s);
    const quante = Object.values(trovate).filter(Boolean).length;
    if (!quante) return [nessuna(prove(s), cambia)];
    return [el('h2', { class: 'titolo-risposte', tabindex: '-1' }, `${['Un’idea', 'Due idee', 'Tre idee'][quante - 1]} per ${s.perChi === 'io' ? 'te' : 'voi'}`),
      ...Object.keys(IDEE).map((quale) => idea(ctx, quale, trovate[quale], gusti, !trovate[quale] && percheManca(quale, s, conti, trovate)))];
  }

  /** Le prime idee arrivano sotto lo schermo, dopo l'ultima domanda: ci si porta lì. Dopo no, per non spostare la pagina a ogni tocco. */
  function mostraLe() {
    const fermo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    idee.querySelector('h2')?.scrollIntoView?.({ block: 'center', behavior: fermo ? 'auto' : 'smooth' });
  }

  function aggiorna() {
    for (const segna of segnaScelte) segna();
    const s = adesso();
    const cosa = s.perChi === 'io' ? 'cosa mangi' : 'cosa mangiate';
    mangia.textContent = `${maiuscola(cosa)}?`;
    const manca = s.cibo && s.spesa ? null : s.cibo ? 'Manca solo quanto spendere.' : s.spesa ? `Manca solo ${cosa}.` : `Scegli ${cosa} e quanto spendere: qui arrivano tre idee.`;
    idee.replaceChildren(...(manca ? [el('p', { class: 'nota' }, manca)] : leIdee(s)));
    annuncio.textContent = idee.querySelector('h2')?.textContent ?? '';
  }

  contenitore.replaceChildren(
    indietro(ctx), el('h1', {}, TITOLO),
    el('section', { class: 'riquadro', 'aria-label': 'Le domande' }, ...[
      lei && domanda('chi-ha-bevuto', 'Per chi?', 'Per chi', 'segmentato', [tasto(null, 'perChi', 'io', icona('da-solo'), 'Per me'), tasto(null, 'perChi', 'insieme', icona('insieme'), 'Insieme')]),
      domanda('assaggiato', 'Che vino?', 'Che vino', 'chips',
        [tasto('chip', 'tipologia', null, icona('scegli-tu'), 'Scegli tu'), TIPOLOGIE.map((t) => tasto('chip', 'tipologia', t, iconaTipologia({ id: t, sicura: true }), maiuscola(t)))]),
      domanda('cibo', mangia, 'Cosa si mangia', 'chips', CIBI.map((c) => tasto('chip', 'cibo', c.id, icona(c.id), c.nome))),
      domanda('spesa', 'Quanto spendere?', 'Quanto spendere', 'segmentato', Object.keys(SPESE).map((x) => tasto(null, 'spesa', x, NOMI_SPESE[x]))),
    ]),
    annuncio, idee);
  aggiorna();
}
