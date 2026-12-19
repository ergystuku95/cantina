// Dopo l'assaggio: "Salvato" col confronto e le cose da fare; e l'assaggio dell'altra persona, che si legge e basta.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { domandePer, livello } from '../assaggio.js';
import { inRisposta } from '../lista.js';
import { modelloVino } from '../modello-scheda.js';
import { nomeDi } from '../persone.js';
import { CIBI, ETICHETTE_VOTO, PROFUMI } from '../vocabolario.js';
import { confronto, vinoInTesta } from './assaggio-parti.js';
import { adesso, guasto, muovi, quandoSiMuove, rifaiPagina } from './azioni.js';
import { bottone, iconaVoto, indietro } from './parti.js';

// Cosa si è già fatto in questa pagina lo ricorda la cronologia; ricaricando si torna al modulo.
const segna = (campi) => history.replaceState({ ...history.state, ...campi }, '');
export const segnaSalvato = (id) => segna({ salvato: id });
export const appenaSalvato = (id) => history.state?.salvato === id;

const votoDato = (a) => el('p', { class: 'voto-dato' }, iconaVoto(a.voto), ETICHETTE_VOTO[a.voto]);

/** Le bottiglie rimaste e la lista, solo se servono. Il voto in risposta a chi l'ha bevuto con te non toglie bottiglie: era la stessa. */
function daFare(ctx, casa, a) {
  if (!casa) return null;
  const { stato, inCasa } = adesso(ctx, casa.id);
  const tolta = history.state?.tolta === a.id; // una bottiglia per assaggio
  const risposta = inRisposta(ctx.assaggi, casa.id, ctx.utente.uid, a.id);
  const togli = async () => {
    const qui = location.hash;
    segna({ tolta: a.id }); // prima: gli elenchi nuovi possono ridisegnare la pagina mentre si salva
    if (await muovi(ctx, casa.id, 'meno') || location.hash !== qui) return;
    segna({ tolta: null });
    rifaiPagina();
  };
  const riga = (segno, testo, tasto) => el('div', { class: 'contatore' }, el('span', { class: 'cosa' }, icona(segno), testo), ' ', tasto);
  const righe = [
    (inCasa > 0 || tolta) && riga('in-casa', inCasa > 0 ? `Ne avete ancora ${inCasa} in casa` : 'Non ne avete più in casa',
      !tolta && !risposta && bottone('Togline una', 'meno', 'piccolo', togli)),
    a.ricomprerei && (stato === 'in-lista' ? riga('lista', 'In lista')
      : riga('ricomprerei', 'Lo ricompreresti', bottone('Rimetti in lista', 'aggiungi-lista', 'piccolo', () => muovi(ctx, casa.id, 'lista')))),
    guasto(ctx, casa.id),
  ].filter(Boolean);
  return righe.length > 0 && el('div', { class: 'da-fare' }, righe);
}

/** `cerca()`: la bottiglia com'è adesso. `a`: l'assaggio salvato. */
export function fatto(contenitore, ctx, cerca, a, tipologia) {
  quandoSiMuove(ctx, () => fatto(contenitore, ctx, cerca, a, tipologia));
  const { vino, casa } = cerca();
  const m = modelloVino({ ...vino, tipologia: tipologia ?? vino.tipologia }, ctx.dati);
  // Se ci si è arrivati dalla scheda si torna a quella, se no la si apre al posto di questa pagina.
  const allaScheda = () => (history.state?.da?.startsWith('#scheda/') ? ctx.indietro() : ctx.vai(rotta('scheda', 'casa', a.vinoId), { sostituisci: true }));
  const cambia = () => { segnaSalvato(null); ctx.vai(rotta('assaggio', a.vinoId, a.id), { sostituisci: true }); window.scrollTo(0, 0); };
  contenitore.replaceChildren(...[
    indietro(ctx), el('h1', { class: 'fatto', tabindex: -1 }, icona('spunta'), 'Salvato'),
    vinoInTesta(m, a.data), votoDato(a), daFare(ctx, casa, a),
    el('h2', { class: 'titolo-confronto' }, 'Il confronto'), confronto(m, a.risposte, tipologia),
    el('div', { class: 'tasti' }, bottone('Torna alla scheda', null, 'primario', allaScheda), bottone('Cambia qualcosa', 'note', '', cambia)),
  ].flat().filter(Boolean));
}

const COMPAGNIA = { solo: 'In solitaria', altro: 'Con te', amici: 'Con amici' };

/** L'assaggio dell'altra persona: tutto testo, niente da toccare. */
export function leggi(contenitore, ctx, { vino }, a, tipologia) {
  const nome = nomeDi(ctx.casa, a.autore);
  const nomi = (ids, vocabolario) => vocabolario.filter((x) => ids.includes(x.id)).map((x) => x.nome).join(', ');
  const righe = [
    ...domandePer(tipologia ?? 'rosso').filter((d) => a.risposte[d.id] != null).map((d) => [d.id, d.nome, livello(d, a.risposte[d.id])]),
    a.profumi.length > 0 && ['profumi', 'Profumi', nomi(a.profumi, PROFUMI)],
    a.cibo && ['cibo', 'Cibo', nomi([a.cibo], CIBI)],
    a.conChi && ['chi-ha-bevuto', 'Con chi', COMPAGNIA[a.conChi]],
  ].filter(Boolean);
  contenitore.replaceChildren(...[
    indietro(ctx), el('h1', {}, nome ? `L’assaggio di ${nome}` : 'L’assaggio dell’altra persona'),
    vinoInTesta(modelloVino(vino, ctx.dati), a.data), votoDato(a),
    righe.length > 0 && el('section', { class: 'riquadro', 'aria-label': 'Com’era' }, el('ul', { class: 'righe' }, righe.map(([segno, cosa, quanto]) => el('li', {},
      icona(segno), el('span', { class: 'cosa' }, cosa), ' ', el('span', { class: 'quanto' }, quanto), ' ')))),
    (a.note || a.ricomprerei) && el('section', { class: 'riquadro', 'aria-label': 'Note' },
      a.ricomprerei && el('p', { class: 'voce-sola' }, icona('ricomprerei'), 'Lo ricomprerebbe'), ' ',
      a.note && el('p', { class: 'nota-letta' }, a.note)),
  ].filter(Boolean));
}
