// I tasti di un vino: la lista, comprato, quante in casa. Le righe della lista usano le stesse mosse.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { conCodice, rotta } from '../rotte.js';
import { COMPRA, conMossa, fuoriLista, IN_LISTA, rovescio } from '../lista.js';
import { cercaBottiglia, daSalvare, nellaCasa } from '../vini-casa.js';
import { trovato } from '../trovati.js';
import { NON_SALVATO, proponiAnnulla, segnaGuasto } from './casa-parti.js';

// Ogni mossa: cosa cambia nel vino com'è adesso, e cosa si dice quando è fatta (solo se si può annullare).
const MOSSE = {
  lista: { fai: () => IN_LISTA, detto: (prima) => prima.stato === 'comprato' && 'Rimesso in lista.' },
  togli: { fai: fuoriLista, detto: () => 'Tolto dalla lista.' },
  comprato: { fai: () => COMPRA, detto: () => 'Comprato: +1 in casa.' },
  piu: { fai: () => ({ bottiglie: 1 }), detto: () => null },
  meno: { fai: () => ({ bottiglie: -1 }), detto: (prima) => prima.inCasa === 1 && 'Non ce ne sono più in casa.' },
};
const MAI_SALVATO = { stato: 'visto', inCasa: 0 };
const ELENCO_MS = 300; // quanto può tardare l'elenco nuovo dopo che una mossa è salvata

// Le mosse che si stanno salvando, per casa e vino: si vedono subito, e nessun tocco si perde. { base, mosse, mancano, visto, orologio, prima, id }
// base: il vino al primo tocco; mancano: le scritture non finite; visto: il vino nell'elenco all'ultimo tocco, per sapere se ne è arrivato uno
// nuovo; prima e id: il salvataggio, e poi l'id, di un vino che nella casa non c'era.
const inCorso = new Map();
const guasti = new Set(); // quelli il cui ultimo salvataggio è fallito
let ridisegna = () => {}; // rifà subito la parte che cambia: solo mentre si tocca
let appenaLibero = () => {}; // ridisegna la pagina quando nessuno ha il dito sopra: per tutto quello che arriva dopo

const chiave = (ctx, id) => `${ctx.casa.id}/${nellaCasa(id, ctx.vini)?.id ?? id}`;
const bottiglia = (ctx, id) => cercaBottiglia(id, { dati: ctx.dati, vini: ctx.vini, trovato });
const conLeMosse = ({ base, mosse }) => mosse.reduce(conMossa, base);
function togliMosse(k, c) {
  clearTimeout(c.orologio);
  if (inCorso.get(k) === c) inCorso.delete(k);
}

/** Chi mostra i vini dice come rifarsi: vale finché la pagina è questa. */
export function quandoSiMuove(ctx, rifai) {
  const sePresente = (fai) => () => { if (!ctx.segnale.aborted) fai(); };
  ridisegna = sePresente(rifai);
  appenaLibero = sePresente(ctx.rinfresca);
}
/** Rifà la pagina di adesso: se intanto i dati sono cambiati non è più quella in cui si è toccato. */
export const rifaiPagina = () => appenaLibero();
export const guasto = (ctx, id) => guasti.has(chiave(ctx, id)) && el('p', { class: 'errore', role: 'alert' }, icona('attenzione'), NON_SALVATO);

/** { stato, inCasa, statoDal }: il vino com'è adesso, con le mosse che si stanno ancora salvando. */
export function adesso(ctx, id) {
  const nostro = nellaCasa(id, ctx.vini);
  const k = chiave(ctx, id);
  const c = inCorso.get(k);
  if (c && !c.mancano && nostro !== c.visto) togliMosse(k, c); // è arrivato l'elenco nuovo: vale quello
  else if (c) return { ...conLeMosse(c), statoDal: c.mosse.some((m) => m.stato) ? null : nostro?.statoDal };
  const { stato, inCasa, statoDal } = nostro ?? MAI_SALVATO;
  return { stato, inCasa, statoDal };
}

/** La mossa che sta aggiungendo alla casa un vino che non c'era, o null: può metterci un paio di secondi, e lo stato nuovo aspetta. */
function siAggiunge(ctx, id) {
  const c = inCorso.get(chiave(ctx, id));
  return c && !c.id && !nellaCasa(id, ctx.vini) ? c.mosse.find((m) => m.stato)?.nome ?? null : null;
}

async function scrivi(ctx, id, c, mossa) {
  const { archivio, casa, utente } = ctx;
  const suo = () => nellaCasa(id, ctx.vini)?.id ?? c.id;
  if (!suo()) await c.prima?.catch(() => {}); // lo sta già aggiungendo il tocco di prima
  if (suo()) return archivio.aggiornaVino(casa.id, suo(), mossa);
  const { stato = 'visto', bottiglie = 0 } = mossa;
  c.prima = archivio.salvaVino(casa.id, daSalvare(bottiglia(ctx, id).vino, utente.uid, { stato, inCasa: Math.max(0, bottiglie) }));
  c.id = await c.prima;
  return c.id;
}

/** Finite le scritture vale di nuovo l'elenco della casa, appena è arrivato quello che le contiene. */
function finite(ctx, id, k, c) {
  const nostro = nellaCasa(id, ctx.vini);
  const basta = () => togliMosse(k, c);
  const [scritto, mostrato] = [nostro ?? MAI_SALVATO, conLeMosse(c)];
  if (scritto.stato === mostrato.stato && scritto.inCasa === mostrato.inCasa) basta();
  else if (nostro !== c.visto) { basta(); appenaLibero(); } // c'è anche quello che ha fatto l'altra persona
  else { c.orologio = setTimeout(() => { basta(); appenaLibero(); }, ELENCO_MS); c.orologio.unref?.(); }
}

/** Mostra una mossa e la salva. Restituisce l'id del vino; se non riesce lancia, e il vino torna com'era. */
async function sposta(ctx, id, mossa, nome) {
  if (!mossa.stato && !mossa.bottiglie) return id; // annullare quello che l'altra persona ha già cambiato
  const base = adesso(ctx, id);
  const k = chiave(ctx, id);
  const c = inCorso.get(k) ?? { base, mosse: [], mancano: 0 };
  const mia = { ...mossa, nome };
  clearTimeout(c.orologio);
  c.mosse.push(mia);
  c.mancano++;
  c.visto = nellaCasa(id, ctx.vini);
  inCorso.set(k, c);
  guasti.delete(k);
  ridisegna();
  const finita = () => { c.mancano--; if (!c.mancano) finite(ctx, id, k, c); };
  try {
    const salvato = await scrivi(ctx, id, c, mossa);
    finita();
    // La pagina mostra già la mossa: si rifà solo se il vino prima non c'era. Se no si cambierebbe sotto il dito di chi tocca veloce.
    if (c.prima) appenaLibero();
    return salvato;
  } catch (e) {
    c.mosse.splice(c.mosse.indexOf(mia), 1);
    guasti.add(k);
    finita();
    appenaLibero();
    throw e;
  }
}

/** Fa una mossa su un vino, della casa o del catalogo. Restituisce se è riuscita. */
export async function muovi(ctx, id, nome) {
  const prima = adesso(ctx, id);
  const mossa = MOSSE[nome].fai(prima);
  if ((mossa.stato && siAggiunge(ctx, id)) || (mossa.bottiglie < 0 && !prima.inCasa)) return false;
  let salvato;
  try { salvato = await sposta(ctx, id, mossa, nome); } catch (e) { segnaGuasto(e); return false; }
  const detto = MOSSE[nome].detto(prima);
  if (detto) proponiAnnulla(detto, () => sposta(ctx, salvato, rovescio(mossa, prima, adesso(ctx, salvato)), 'annulla'));
  return true;
}

/** "− n +" per le bottiglie in casa. `aggiorna()` riscrive il numero senza cambiare i tasti: chi tocca veloce ha il dito lì sopra. */
export function contatore(ctx, id, etichetta) {
  const tasto = (mossa, segno, nome) => el('button', { type: 'button', name: `${mossa}-${id}`, 'aria-label': nome, onclick: () => muovi(ctx, id, mossa) }, icona(segno));
  const [meno, piu] = [tasto('meno', 'meno', 'Una in meno'), tasto('piu', 'piu', 'Una in più')];
  const numero = el('output', { 'aria-label': 'Bottiglie in casa' });
  const nodo = el('div', { class: 'contatore' },
    etichetta && el('span', { class: 'cosa' }, icona('in-casa'), etichetta), el('span', { class: 'controlli' }, meno, numero, piu));
  function aggiorna() {
    const { inCasa } = adesso(ctx, id);
    numero.textContent = inCasa;
    meno.disabled = inCasa === 0;
    piu.disabled = inCasa >= 999;
  }
  aggiorna();
  return { nodo, aggiorna };
}

/** La riga che dice a che punto è il vino, col tasto per tornare indietro. */
const statoConTasto = (segno, testo, tasto) => el('div', { class: 'contatore stato-vino' }, el('span', { class: 'cosa' }, icona(segno), testo), tasto);

function riempi(nodo, quante, ctx, id) {
  const { casa, vino } = bottiglia(ctx, id);
  const aspetta = siAggiunge(ctx, id);
  const stato = aspetta ? 'visto' : adesso(ctx, id).stato;
  // aria-disabled e non disabled: il tasto toccato tiene il fuoco.
  const tasto = (mossa, nome, classe, segno, testo) => el('button', {
    type: 'button', name: nome, class: `tasto ${classe}`, 'aria-disabled': aspetta && 'true', onclick: () => muovi(ctx, id, mossa),
  }, aspetta === mossa ? 'Salvo…' : [icona(segno), testo]);
  const assaggiato = (classe) => el('a', { class: `tasto tonale ${classe}`, href: rotta('assaggio', casa?.id ?? vino.codice) }, icona('assaggiato'), 'L’ho assaggiato');
  const comprato = tasto('comprato', 'comprato', 'tonale verticale', 'comprato', 'L’abbiamo comprato');
  const fuoco = nodo.contains(document.activeElement) ? document.activeElement.name : null;
  while (nodo.firstChild !== quante.nodo) nodo.firstChild.remove();
  quante.aggiorna();
  quante.nodo.before(...[
    guasto(ctx, id),
    stato === 'visto' && [tasto('lista', 'lista', 'primario', 'aggiungi-lista', 'Aggiungi alla lista'), comprato, assaggiato('verticale')],
    stato === 'in-lista' && [statoConTasto('lista', 'In lista', tasto('togli', 'lista', 'piccolo', 'togli-lista', 'Togli dalla lista')), comprato, assaggiato('verticale')],
    stato === 'comprato' && [statoConTasto('spunta', 'Comprato', tasto('lista', 'lista', 'piccolo', 'aggiungi-lista', 'Rimetti in lista')), assaggiato('intero')],
  ].flat().filter(Boolean));
  if (fuoco) [...nodo.querySelectorAll('button')].find((b) => b.name === fuoco)?.focus({ preventScroll: true });
}

/** I tasti della scheda, o null se non si è nella casa. Di una denominazione o di un vitigno si può solo aggiungere una bottiglia. */
export function azioni(ctx) {
  const { casa, caricati, parametri: [fonte, id, tipologia] } = ctx;
  if (!casa?.id || !caricati) return null;
  const nodo = el('section', { class: 'azioni', 'aria-label': 'Cosa vuoi fare' });
  if (fonte === 'den' || fonte === 'vit') {
    nodo.append(el('a', { class: 'tasto primario', href: conCodice(rotta('nuovo', 'scheda', fonte, id, ...(tipologia ? [tipologia] : [])), ctx) }, icona('aggiungi-lista'), 'Aggiungi alla lista'));
    return nodo;
  }
  const quante = contatore(ctx, id, 'In casa');
  nodo.append(quante.nodo);
  const rifai = () => riempi(nodo, quante, ctx, id);
  quandoSiMuove(ctx, rifai);
  rifai();
  return nodo;
}
