// Le forme dei vini e degli assaggi della casa, controllate prima di salvarle. Pura.
// Nomi e produttori possono arrivare da Open Food Facts: qui sono testo, e testo restano.
import { forme } from './codici.js';
import { CARATTERISTICHE, CIBI, PROFUMI, TIPOLOGIE, VOTI } from './vocabolario.js';

export const STATI = ['visto', 'in-lista', 'comprato']; // dal meno al più avanti
export const LUNGHEZZE = { testo: 200, note: 2000, miniatura: 70_000 };

// ── I controlli: ognuno restituisce il valore da salvare, o undefined se non va bene ──
const testo = (v) => (typeof v === 'string' ? [...v.trim()].slice(0, LUNGHEZZE.testo).join('').trim() || null : undefined);
const note = (v) => (typeof v === 'string' && v.length <= LUNGHEZZE.note ? v : undefined);
const id = (v) => (typeof v === 'string' && /^[^/]{1,128}$/.test(v) && v.trim() ? v : undefined); // "/" separa i documenti
const unoDi = (valori) => (v) => (valori.includes(v) ? v : undefined);
const numero = (da, a) => (v) => (Number.isFinite(v) && v >= da && v <= a ? v : undefined);
const intero = (da, a) => (v) => (Number.isInteger(v) ? numero(da, a)(v) : undefined);
const booleano = unoDi([true, false]);
const foto = (v) => (typeof v === 'string' && v.startsWith('data:image/') && v.length < LUNGHEZZE.miniatura ? v : undefined);
const codice = (v) => (typeof v === 'string' && /^\d{8,14}$/.test(v) ? forme(v)[0] : undefined);
function data(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : undefined; // il 30 febbraio no
}
function collegamento(v) {
  if (v?.id === null && v.manuale === true) return { id: null, manuale: true }; // "Non lo so", detto a mano
  if (!id(v?.id)) return undefined;
  const manuale = v.manuale === true;
  const sicurezza = unoDi(['certo', 'probabile'])(v.sicurezza) ?? (manuale ? 'certo' : undefined);
  return sicurezza && { id: v.id, sicurezza, ...(manuale && { manuale }) };
}
function risposte(v) {
  if (typeof v !== 'object') return undefined;
  const r = CARATTERISTICHE.map((c) => [c, v[c] ?? null]);
  return r.every(([, x]) => [1, 3, 5, null].includes(x)) ? Object.fromEntries(r) : undefined;
}
const ID_PROFUMI = PROFUMI.map((p) => p.id);
const profumi = (v) => (Array.isArray(v) && v.length <= 3 && v.every((p) => ID_PROFUMI.includes(p)) ? [...v] : undefined);

// `se`: quello che vale quando manca. Senza, il campo è obbligatorio.
const VINO = {
  codice: { va: codice, se: null }, nome: { va: testo }, produttore: { va: testo, se: null },
  den: { va: collegamento, se: null }, vit: { va: collegamento, se: null }, tipologia: { va: unoDi(TIPOLOGIE), se: null },
  annata: { va: intero(1900, 2100), se: null }, stato: { va: unoDi(STATI) }, aggiuntoDa: { va: id }, inCasa: { va: intero(0, 999), se: 0 },
  prezzo: { va: numero(0, 100_000), se: null }, negozio: { va: testo, se: null }, miniatura: { va: foto, se: null },
};
const BOTTIGLIE = { bottiglie: { va: intero(-999, 999) } };
const ASSAGGIO = {
  autore: { va: id }, vinoId: { va: id }, data: { va: data }, voto: { va: unoDi(Object.keys(VOTI)) },
  risposte: { va: risposte, se: {} }, profumi: { va: profumi, se: [] }, cibo: { va: unoDi(CIBI.map((c) => c.id)), se: null },
  conChi: { va: unoDi(['solo', 'altro', 'amici']), se: null }, ricomprerei: { va: booleano, se: null }, note: { va: note, se: '' },
};

/** Il valore buono, o un TypeError che nomina il campo ma non il valore: gli errori finiscono in console. */
function controlla(forma, campo, v) {
  const { va, se } = forma[campo];
  if (v === null && se === null) return null;
  const buono = v === null ? undefined : va(v);
  if (buono === undefined || (buono === null && se !== null)) throw new TypeError(`Non si può salvare: ${campo}`);
  return buono;
}
const intera = (forma, v) => Object.fromEntries(Object.keys(forma).map((c) => [c, controlla(forma, c, v[c] ?? forma[c].se ?? null)]));
const parte = (forma, campi, fissi) => Object.fromEntries(Object.keys(forma)
  .filter((c) => campi[c] !== undefined && !fissi.includes(c)).map((c) => [c, controlla(forma, c, campi[c])]));

/** Un vino nuovo, con tutti i campi. Quelli non previsti si lasciano fuori. Lancia TypeError. */
export const vinoDaSalvare = (vino) => intera(VINO, vino);
/**
 * Solo i campi che cambiano; null cancella il valore. Il codice e chi l'ha aggiunto restano. Le bottiglie si cambiano con `bottiglie`,
 * quante in più o in meno: scrivere `inCasa` cancellerebbe quello che intanto ha fatto l'altra persona.
 */
export function campiVino({ bottiglie = 0, inCasa, ...campi }) {
  if (inCasa !== undefined) throw new TypeError('Non si può salvare: inCasa. Si usa bottiglie');
  return { ...parte(VINO, campi, ['codice', 'aggiuntoDa']), ...(bottiglie !== 0 && { bottiglie: controlla(BOTTIGLIE, 'bottiglie', bottiglie) }) };
}
export const assaggioDaSalvare = (assaggio) => intera(ASSAGGIO, assaggio);
export const campiAssaggio = (campi) => parte(ASSAGGIO, campi, ['autore', 'vinoId']);

// Firestore può ridare i campi di den e vit in un altro ordine.
const chiave = (v) => JSON.stringify(v && typeof v === 'object' ? Object.entries(v).sort() : v);
const uguali = (a, b) => chiave(a) === chiave(b);
/** Di `campi`, quelli che in `vecchio` sono diversi: il resto non si riscrive. */
export const diversi = (vecchio, campi) => Object.fromEntries(Object.entries(campi).filter(([c, v]) => !uguali(v, vecchio[c] ?? null)));
// La scelta fatta a mano vince sempre su quella automatica, e il certo sul probabile.
export const peggiora = (vecchio, nuovo) => !!vecchio && !nuovo.manuale
  && (vecchio.manuale === true || (vecchio.sicurezza === 'certo' && nuovo.sicurezza === 'probabile'));

/**
 * Lo stesso vino aggiunto di nuovo: i campi da cambiare in quello che c'è già, senza peggiorarlo. Chi l'ha aggiunto, nome e
 * produttore restano (li cambia solo aggiornaVino), le bottiglie nuove si sommano (`bottiglie`), lo stato non torna indietro, un valore
 * che manca non cancella quello che c'era. Il codice arriva a un vino che non l'aveva, e poi non cambia più.
 */
export function unisciVino(vecchio, nuovo) {
  // Denominazione, vitigno e tipologia vanno insieme: se uno è scelto a mano, quelli automatici non cambiano più.
  const fermi = (vecchio.den?.manuale || vecchio.vit?.manuale) && !nuovo.den?.manuale && !nuovo.vit?.manuale;
  const cambia = {
    codice: !vecchio.codice, nome: !vecchio.nome, produttore: !vecchio.produttore, annata: true, prezzo: true, negozio: true, miniatura: true,
    den: !fermi && nuovo.den && !peggiora(vecchio.den, nuovo.den),
    vit: !fermi && nuovo.vit && !peggiora(vecchio.vit, nuovo.vit),
    tipologia: !fermi,
    stato: STATI.indexOf(nuovo.stato) > STATI.indexOf(vecchio.stato),
  };
  const campi = Object.fromEntries(Object.keys(cambia)
    .filter((c) => cambia[c] && nuovo[c] !== null && !uguali(nuovo[c], vecchio[c])).map((c) => [c, nuovo[c]]));
  return nuovo.inCasa > 0 ? { ...campi, bottiglie: nuovo.inCasa } : campi;
}
