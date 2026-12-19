// L'assaggio: quali domande si fanno, il confronto con la scheda, date e prezzi come si scrivono. Pura.
import { DOMANDE, RISPOSTE } from './vocabolario.js';

/** Il tannino si chiede solo per i rossi; se non si sa che vino è (null), no. */
export const domandePer = (tipologia) => DOMANDE.filter((d) => !d.soloRossi || tipologia === 'rosso');

// Le stesse tre fasce per quello che si sente e per la scheda: 1–2, 3, 4–5.
const fascia = (valore) => (valore <= 2 ? 0 : valore === 3 ? 1 : 2);
/** 'Secco', 'Appena dolce' o 'Dolce': il livello da 1 a 5 a parole. */
export const livello = (domanda, valore) => domanda.etichette[fascia(valore)];
/** Il numero da salvare per una risposta del vocabolario. */
export const valoreDi = (risposta) => RISPOSTE[risposta.valore];

// Se si è sentito più o meno del solito, e cosa provare la prossima volta se non si sa.
const CONSIGLI = {
  dolcezza: ['Più dolce del solito', 'Meno dolce del solito', 'La prossima volta, al primo sorso, senti se sa di zucchero.'],
  acidita: ['Più fresco del solito', 'Meno fresco del solito', 'La prossima volta, dopo il sorso, senti se ti viene l’acquolina.'],
  tannino: ['Più tannino del solito', 'Meno tannino del solito', 'La prossima volta, passa la lingua sui denti: se sono asciutti e ruvidi, è il tannino.'],
  corpo: ['Più corposo del solito', 'Più leggero del solito', 'La prossima volta, tieni il vino in bocca: pesa come l’acqua o come il latte?'],
  alcol: ['Più caldo del solito', 'Meno caldo del solito', 'La prossima volta, dopo il sorso, senti se scalda in gola.'],
};

/**
 * Una riga per caratteristica: { domanda, valore, sentito, livello, scheda, esito, consiglio }. `valore` e `sentito` sono null se non si
 * sa; `esito`: 'uguale', 'diverso' o 'manca'. Quello che la scheda non dice non si confronta.
 */
export function confronta(risposte, palato, tipologia) {
  let spiegato = false; // che le bottiglie non sono tutte uguali si dice una volta sola
  return domandePer(tipologia).filter((d) => palato[d.id] != null).map((domanda) => {
    const [piu, meno, nonSo] = CONSIGLI[domanda.id];
    const valore = risposte[domanda.id] ?? null;
    const riga = { domanda, valore, sentito: valore && livello(domanda, valore), livello: palato[domanda.id], scheda: livello(domanda, palato[domanda.id]) };
    if (valore === null) return { ...riga, esito: 'manca', consiglio: nonSo };
    const scarto = fascia(valore) - fascia(riga.livello);
    if (!scarto) return { ...riga, esito: 'uguale', consiglio: null };
    const perche = spiegato ? '.' : ': succede, ogni bottiglia è un po’ diversa.';
    spiegato = true;
    return { ...riga, esito: 'diverso', consiglio: (scarto > 0 ? piu : meno) + perche };
  });
}

// ── Date ── Il giorno è quello del telefono: con l'ora di Londra, dopo mezzanotte sarebbe ancora ieri.
export const oggi = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** '14 novembre 2025' */
export function dataEstesa(data) {
  const [anno, mese, giorno] = data.split('-').map(Number);
  return new Date(anno, mese - 1, giorno).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** 'oggi', 'ieri', '14 novembre' o '14 novembre 2025'. */
export function dataBreve(data, adesso = new Date()) {
  if (data === oggi(adesso)) return 'oggi';
  if (data === oggi(new Date(adesso.getFullYear(), adesso.getMonth(), adesso.getDate() - 1))) return 'ieri';
  const [anno, mese, giorno] = data.split('-').map(Number);
  return new Date(anno, mese - 1, giorno).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', ...(anno !== adesso.getFullYear() && { year: 'numeric' }) });
}

// ── Prezzo ──
const ITALIANO = /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/; // 8,50 · 1.250,50
const COL_PUNTO = /^\d+\.\d{1,2}$/; // 8.50, come scrivono certe tastiere
/** Il prezzo scritto a mano: un numero da 0 a 10.000, null se è vuoto, undefined se non si capisce. */
export function leggiPrezzo(testo) {
  const t = testo.replace(/^[\s€]+|[\s€]+$/g, '');
  if (!t) return null;
  const n = COL_PUNTO.test(t) ? Number(t) : ITALIANO.test(t) ? Number(t.replaceAll('.', '').replace(',', '.')) : NaN;
  return n <= 10_000 ? n : undefined;
}
/** Cosa si dice quando leggiPrezzo non lo capisce. */
export const PREZZO_SBAGLIATO = 'Il prezzo non va bene. Scrivilo così: 8,50.';
/** Come lo si scriverebbe nel campo: '8,50', '8', '' se non c'è. */
export const scriviPrezzo = (n) => (n === null ? '' : Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ','));
