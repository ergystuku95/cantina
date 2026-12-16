// "Insieme": i vini che vanno bene a tutti e due, quelli da far provare, le novità, dove vi somigliate.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { candidati } from '../gusto.js';
import { fascia } from '../gusto-voci.js';
import { VINO } from '../gusto-parole.js';
import { gustiCasa } from '../gusti-casa.js';
import { assaggiatiInsieme, confrontoGusti, daFarProvare, mancanoInsieme, novitaComuni, sicuriComuni, somiglianze } from '../insieme.js';
import { tipoSicuro } from '../modello-scheda.js';
import { chi, conPreposizione } from '../persone.js';
import { DOMANDE } from '../vocabolario.js';
import { aPezzi } from './aperti.js';
import { giudizio, legenda } from './giudizi.js';
import { coloreUva, euroDaA, goccia, gruppo, indietro, maiuscola, riquadro, rigaVino, tastoScansiona } from './parti.js';
import { primaLaCasa, votiDi, votoDi } from './casa-parti.js';

export const personali = ['utente', 'casa', 'vini', 'assaggi', 'accesso', 'caricati'];

const TITOLO = 'Insieme';
const ALTRI = { testo: 'Mostra altri' };

const daSoli = () => [el('section', { class: 'vuota' }, icona('con-amici', 'xg'),
  el('p', {}, 'Qui trovi i vini che vanno bene a tutti e due. Per ora nella casa ci sei solo tu.'),
  el('div', { class: 'tasti' }, el('a', { class: 'tasto primario', href: rotta('info') }, icona('crea-account'), 'Aggiungi l’altra persona')))];

/** Un vino della casa; `sotto`: i voti e i giudizi. */
const rigaCasa = ({ dati }, vino, ...sotto) => rigaVino({
  href: rotta('scheda', 'casa', vino.id), segno: goccia(tipoSicuro(vino, dati)), nome: vino.nome, meta: vino.produttore, sotto: el('span', { class: 'sotto' }, sotto),
});

/** Prima della soglia: quanti assaggi mancano, quali conviene fare, e i vini che hanno già il voto di tutti e due. */
function ancoraPochi(ctx, { io, altro, tipologia }, { lei, vociIo, vociAltro }) {
  const n = io + altro;
  const diLei = conPreposizione(lei.nome).di;
  const diChi = io && altro ? `: ${io} ${io === 1 ? 'tuo' : 'tuoi'} e ${altro} ${diLei}` : `, ${n > 1 ? 'tutti ' : ''}${io ? (n > 1 ? 'tuoi' : 'tuo') : diLei}`;
  const gia = assaggiatiInsieme(vociIo, vociAltro);
  return [
    el('section', { class: 'vuota' }, icona('insieme', 'xg'),
      el('p', {}, `${n === 1 ? 'Vi manca ancora 1 assaggio' : `Vi mancano ancora ${n} assaggi`}${diChi}. Poi qui trovate i vini giusti per tutti e due.`), ' ',
      tipologia && el('p', { class: 'nota' }, n === 1 ? `Se è ${VINO[tipologia].un}, basta quello.` : `Se sono ${VINO[tipologia].tanti}, ci arrivate prima.`),
      el('div', { class: 'tasti' }, tastoScansiona())),
    gia.length > 0 && riquadro('gia', 'assaggiato', 'Già assaggiati insieme', aPezzi('gia', gia, (v) => rigaCasa(ctx, v, votiDi(ctx, v.id)), ALTRI)),
  ];
}

function iSicuri(ctx, { vociIo, vociAltro }) {
  const vini = sicuriComuni(vociIo, vociAltro);
  return riquadro('sicuri', 'sicuri', 'I nostri sicuri', vini.length ? aPezzi('sicuri', vini, (v) => rigaCasa(ctx, v, votiDi(ctx, v.id)), ALTRI)
    : el('p', {}, 'Ancora nessun vino piaciuto a tutti e due. Quando ne bevete uno insieme, votatelo entrambi.'));
}

function farProvare(ctx, { lei, vociIo, vociAltro }) {
  const { casa, utente: { uid } } = ctx;
  const riga = (da, per) => (x) => rigaCasa(ctx, x.vino, votoDi(ctx, da, x.voto), ' ', giudizio(x.giudizio, { chi: chi(casa, uid, per) }));
  const [aLei, aMe] = [daFarProvare(vociIo, vociAltro), daFarProvare(vociAltro, vociIo)];
  return (aLei.length > 0 || aMe.length > 0) && riquadro('provare', 'far-provare', 'Da far provare all’altro',
    aLei.length > 0 && gruppo(maiuscola(conPreposizione(lei.nome).a), aPezzi('a-lei', aLei, riga(uid, lei.uid), ALTRI)),
    aMe.length > 0 && gruppo('A te', aPezzi('a-me', aMe, riga(lei.uid, uid), ALTRI)));
}

function leNovita({ dati, casa, utente: { uid } }, { lei, vociIo, vociAltro }) {
  const novita = novitaComuni(candidati(dati), vociIo, vociAltro);
  const riga = ({ tipo, id, nome, tipologia, profilo, giudizi }) => {
    const den = tipo === 'den' && dati.mappaDen.get(id);
    const diChi = (persona, g) => [' ', giudizio(g, { chi: chi(casa, uid, persona), soloPallino: true })];
    return rigaVino({
      href: rotta('scheda', tipo, id, ...(den ? [tipologia] : [])), segno: goccia(tipologia), nome,
      meta: den ? `${maiuscola(tipologia)} · ${den.tipo} · ${den.regione}` : coloreUva(tipologia),
      sotto: el('span', { class: 'sotto' }, el('span', {}, icona('supermercato'), euroDaA(profilo.prezzo.supermercato)), diChi(uid, giudizi.io), diChi(lei.uid, giudizi.altro)),
    });
  };
  return riquadro('novita', 'novita', 'Novità per tutti e due', novita.length ? [aPezzi('novita', novita, riga), legenda()]
    : el('p', {}, 'Per ora nessuna novità va bene a tutti e due. Più vini votate, più ne trovo.'));
}

/** Le caratteristiche di cui si sa il gusto di tutti e due: un segno a testa su una riga, da poco a tanto. */
function confronto({ tipologia, io, altro }, suo) {
  const dove = (valore) => `--x:${Math.round(5 + (valore - 1) * 22.5)}%`; // da 1 a 5, coi segni interi dentro la riga
  const parola = (d, gusti) => d.etichette[fascia(gusti[d.id])].toLowerCase();
  return [
    el('p', { class: 'legenda' }, el('b', {}, `${maiuscola(VINO[tipologia].i)} che vi piacciono`), ' ',
      el('span', {}, el('i', { class: 'segno-tu', 'aria-hidden': 'true' }), 'Tu'), ' ', el('span', {}, el('i', { class: 'segno-altro', 'aria-hidden': 'true' }), suo)),
    el('div', { class: 'duo' }, DOMANDE.filter((d) => io[d.id] !== null && altro[d.id] !== null).map((d) => [
      el('span', { class: 'duo-cosa' }, icona(d.id, 'm'), d.nome),
      el('span', { class: 'binario', role: 'img', 'aria-label': `Tu: ${parola(d, io)}. ${suo}: ${parola(d, altro)}.` },
        el('i', { class: 'segno-tu', style: dove(io[d.id]) }), el('i', { class: 'segno-altro', style: dove(altro[d.id]) })),
    ]), el('span', { class: 'estremi', 'aria-hidden': 'true' }, el('span', {}, 'poco'), el('span', {}, 'tanto'))),
  ];
}

function doveSomigliate({ casa, utente: { uid } }, { lei, vociIo, vociAltro }) {
  const frasi = somiglianze(vociIo, vociAltro, lei.nome);
  const gusti = confrontoGusti(vociIo, vociAltro);
  return (frasi.length > 0 || gusti) && riquadro('somiglianze', 'somiglianze', 'Dove vi somigliate e dove no',
    frasi.length > 0 && el('ul', { class: 'somiglianze' }, frasi.map(({ tipo, testo }) => el('li', {}, el('span', { class: tipo }, icona(tipo)), el('span', {}, testo)))),
    gusti && confronto(gusti, chi(casa, uid, lei.uid)));
}

export function disegna(contenitore, ctx) {
  const prima = primaLaCasa(ctx, TITOLO);
  if (prima) { contenitore.replaceChildren(...prima); return; }
  const gusti = gustiCasa(ctx);
  const mancano = gusti.lei && mancanoInsieme(gusti.vociIo, gusti.vociAltro);
  const corpo = !gusti.lei ? daSoli() : mancano.io + mancano.altro > 0 ? ancoraPochi(ctx, mancano, gusti)
    : [iSicuri, farProvare, leNovita, doveSomigliate].map((sezione) => sezione(ctx, gusti));
  contenitore.replaceChildren(...[indietro(ctx), el('h1', {}, TITOLO), ...corpo].filter(Boolean));
}
