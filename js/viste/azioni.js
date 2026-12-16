// I tasti di un vino: la lista, comprato, quante in casa. Le righe della lista usano le stesse mosse.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { compra, conBottiglie, FUORI_LISTA, IN_LISTA } from '../lista.js';
import { cercaBottiglia, daSalvare } from '../vini-casa.js';
import { trovato } from '../trovati.js';
import { NON_SALVATO, proponiAnnulla, segnaGuasto } from './casa-parti.js';

// Ogni mossa: i campi che cambiano, cosa si dice quando è fatta (solo se si può annullare) e i campi per annullarla.
const MOSSE = {
  lista: {
    campi: () => IN_LISTA, detto: (prima) => prima.stato === 'comprato' && 'Rimesso in lista.', annulla: (ora, prima) => ({ stato: prima.stato }),
  },
  togli: { campi: () => FUORI_LISTA, detto: () => 'Tolto dalla lista.', annulla: () => IN_LISTA },
  comprato: {
    campi: compra, detto: () => 'Comprato: +1 in casa.', annulla: (ora, prima) => ({ stato: prima.stato, ...conBottiglie(ora, -1) }),
  },
  piu: { campi: (v) => conBottiglie(v, 1), detto: () => null },
  meno: { campi: (v) => conBottiglie(v, -1), detto: (prima) => prima.inCasa === 1 && 'Non ce ne sono più in casa.', annulla: (ora) => conBottiglie(ora, 1) },
};

const inCorso = new Map(); // casa e vino → la mossa che si sta salvando: finché non finisce non se ne comincia un'altra
const guasti = new Set(); // quelli il cui ultimo salvataggio è fallito
let ridisegna = () => {}; // la parte della pagina da rifare quando una mossa comincia, finisce o si annulla

const chiave = (ctx, id) => `${ctx.casa.id}/${id}`;
const bottiglia = (ctx, id) => cercaBottiglia(id, { dati: ctx.dati, vini: ctx.vini, trovato });

/** Chi mostra i vini dice come rifarsi: vale finché la pagina è questa. */
export function quandoSiMuove(ctx, rifai) {
  ridisegna = () => { if (!ctx.segnale.aborted) rifai(); };
}
/** Rifà la pagina di adesso: se intanto i dati sono cambiati non è più quella in cui si è toccato. */
export const rifaiPagina = () => ridisegna();
export const guasto = (ctx, id) => guasti.has(chiave(ctx, id)) && el('p', { class: 'errore', role: 'alert' }, icona('attenzione'), NON_SALVATO);

/** Fa una mossa su un vino, della casa o del catalogo. Un tocco mentre si salva non conta. */
export async function muovi(ctx, id, nome) {
  const k = chiave(ctx, id);
  if (inCorso.has(k)) return;
  const { archivio, casa, utente } = ctx;
  const b = bottiglia(ctx, id);
  const prima = b.casa ? { stato: b.casa.stato, inCasa: b.casa.inCasa } : { stato: 'visto', inCasa: 0 };
  const mossa = MOSSE[nome];
  const campi = mossa.campi(prima);
  inCorso.set(k, nome);
  guasti.delete(k);
  if (!b.casa) ridisegna(); // salvarlo la prima volta può metterci un paio di secondi
  try {
    const salvato = b.casa ? await archivio.aggiornaVino(casa.id, b.casa.id, campi) : await archivio.salvaVino(casa.id, daSalvare(b.vino, utente.uid, campi));
    const detto = mossa.detto(prima);
    if (detto) {
      proponiAnnulla(detto, async () => {
        const ora = ctx.vini.find((v) => v.id === salvato) ?? { ...prima, ...campi };
        await archivio.aggiornaVino(casa.id, salvato, mossa.annulla(ora, prima));
        ridisegna();
      });
    }
  } catch (e) {
    segnaGuasto(e);
    guasti.add(k);
  }
  inCorso.delete(k);
  ridisegna();
}

/** "− n +" per le bottiglie in casa. */
export function contatore(ctx, id, quante, etichetta) {
  const aspetta = inCorso.get(chiave(ctx, id));
  const tasto = (mossa, segno, nome, altro) => el('button', { type: 'button', name: `${mossa}-${id}`, 'aria-label': nome, onclick: () => muovi(ctx, id, mossa), ...altro }, icona(segno));
  return el('div', { class: 'contatore' },
    etichetta && el('span', { class: 'cosa' }, icona('in-casa'), etichetta),
    el('span', { class: 'controlli' },
      tasto('meno', 'meno', 'Una in meno', { disabled: quante === 0 }),
      el('output', { 'aria-label': 'Bottiglie in casa' }, aspetta === 'piu' || aspetta === 'meno' ? '…' : quante),
      tasto('piu', 'piu', 'Una in più')));
}

/** La riga che dice a che punto è il vino, col tasto per tornare indietro. */
const statoConTasto = (segno, testo, tasto) => el('div', { class: 'contatore stato-vino' }, el('span', { class: 'cosa' }, icona(segno), testo), tasto);

function riempi(nodo, ctx, id) {
  const { casa, vino } = bottiglia(ctx, id);
  const stato = casa?.stato ?? 'visto';
  const aspetta = inCorso.get(chiave(ctx, id));
  // aria-disabled e non disabled: il tasto toccato tiene il fuoco.
  const tasto = (mossa, nome, classe, segno, testo) => el('button', {
    type: 'button', name: nome, class: `tasto ${classe}`, 'aria-disabled': aspetta && 'true', onclick: () => muovi(ctx, id, mossa),
  }, aspetta === mossa ? 'Salvo…' : [icona(segno), testo]);
  const assaggiato = (classe) => el('a', { class: `tasto tonale ${classe}`, href: rotta('assaggio', casa?.id ?? vino.codice) }, icona('assaggiato'), 'L’ho assaggiato');
  const comprato = tasto('comprato', 'comprato', 'tonale verticale', 'comprato', 'L’abbiamo comprato');
  const fuoco = nodo.contains(document.activeElement) ? document.activeElement.name : null;
  nodo.replaceChildren(...[
    guasto(ctx, id),
    stato === 'visto' && [tasto('lista', 'lista', 'primario', 'aggiungi-lista', 'Aggiungi alla lista'), comprato, assaggiato('verticale')],
    stato === 'in-lista' && [statoConTasto('lista', 'In lista', tasto('togli', 'lista', 'piccolo', 'togli-lista', 'Togli dalla lista')), comprato, assaggiato('verticale')],
    stato === 'comprato' && [statoConTasto('spunta', 'Comprato', tasto('lista', 'lista', 'piccolo', 'aggiungi-lista', 'Rimetti in lista')), assaggiato('intero')],
    contatore(ctx, id, casa?.inCasa ?? 0, 'In casa'),
  ].flat().filter(Boolean));
  if (fuoco) [...nodo.querySelectorAll('button')].find((b) => b.name === fuoco)?.focus({ preventScroll: true });
}

/** I tasti della scheda, o null se non si è nella casa. Di una denominazione o di un vitigno si può solo aggiungere una bottiglia. */
export function azioni(ctx) {
  const { casa, caricati, parametri: [fonte, id, tipologia] } = ctx;
  if (!casa?.id || !caricati) return null;
  const nodo = el('section', { class: 'azioni', 'aria-label': 'Cosa vuoi fare' });
  if (fonte === 'den' || fonte === 'vit') {
    nodo.append(el('a', { class: 'tasto primario', href: rotta('nuovo', 'scheda', fonte, id, ...(tipologia ? [tipologia] : [])) }, icona('aggiungi-lista'), 'Aggiungi alla lista'));
    return nodo;
  }
  const rifai = () => riempi(nodo, ctx, id);
  quandoSiMuove(ctx, rifai);
  rifai();
  return nodo;
}
