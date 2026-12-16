// Vini, assaggi e persone inventate per le prove del gusto.
import { readFileSync } from 'node:fs';
import { componiDati } from '../js/dati-vini.js';
import { vociDi } from '../js/gusto.js';
import { CARATTERISTICHE, VOTI } from '../js/vocabolario.js';

const leggi = (nome) => [nome, JSON.parse(readFileSync(new URL(`../dati/${nome}.json`, import.meta.url), 'utf8'))];
let veri = null;
/** I dati veri dell'app: cambiano ogni mese, qui si provano solo cose che restano vere. */
export const datiVeri = () => (veri ??= componiDati(Object.fromEntries(['denominazioni', 'vitigni', 'catalogo', 'meta'].map(leggi))));

/** '14233' → dolcezza 1, acidità 4, tannino 2, corpo 3, alcol 3; il trattino è "non si sa". */
export const palato = (cifre) => Object.fromEntries(CARATTERISTICHE.map((c, i) => [c, cifre[i] === '-' ? null : Number(cifre[i])]));
export const profilo = (cifre, tipologia = 'rosso', altro = {}) => ({
  stato: 'completo', tipologia, palato: palato(cifre), abbinamenti: ['pizza', 'formaggi'], prezzo: { supermercato: [4, 8], enoteca: [8, 14] }, ...altro,
});
const legame = (id) => (id ? { id, sicurezza: 'certo' } : null);
export const vino = (nome, { den, vit, ...altro } = {}) => ({ id: `id-${nome}`, nome, den: legame(den), vit: legame(vit), tipologia: null, inCasa: 0, prezzo: null, ...altro });
/** Una voce già pronta: quello che si è sentito è `cifre`, e la scheda dice lo stesso. */
export function voce(nome, voto, cifre, { tipologia = 'rosso', data = '2026-12-01', ...altro } = {}) {
  const p = profilo(cifre, tipologia);
  return { vino: vino(nome, altro), assaggio: { voto, data }, profilo: p, valori: p.palato, tipologia, den: null, vit: null };
}

let numero = 0;
/** Un assaggio come lo dà l'archivio. `risposte`: cinque cifre, il trattino è "non so". */
export const assaggio = (vinoId, autore, voto, { risposte = '-----', data = '2026-12-01', creato = 1, ...altro } = {}) => ({
  id: `assaggio-${++numero}`, vinoId, autore, voto, data, risposte: palato(risposte), conChi: null, creato: { toMillis: () => creato }, ...altro,
});

const treFasce = (x) => (x == null ? null : x <= 2 ? 1 : x === 3 ? 3 : 5);
/**
 * Le voci di una persona con vini veri: { 'vit:pinot-nero': 'adoro', 'den:offida:rosso': ['no', { corpo: 5 }] }. Risponde come dice la
 * scheda, nelle tre fasce dell'assaggio, salvo le correzioni; null, o `nonSo` per tutte, è "non so".
 */
export function persona(assaggi, { uid = 'a', nonSo = false } = {}) {
  const dati = datiVeri();
  const vini = [];
  const suoi = Object.entries(assaggi).map(([chiave, detto]) => {
    const [voto, corretto = {}] = [detto].flat();
    if (!(voto in VOTI)) throw new Error(voto);
    const [tipo, id, tipologia] = chiave.split(':');
    const scritta = (tipo === 'den' ? dati.mappaDen : dati.mappaVit).get(id);
    const v = vino(scritta.nome, { [tipo]: id, tipologia: tipologia ?? scritta.colore ?? scritta.tipologie[0], id: chiave });
    vini.push(v);
    const [{ profilo: p }] = vociDi(uid, [assaggio(chiave, uid, voto)], [v], dati);
    const risposte = Object.fromEntries(CARATTERISTICHE.map((c) => [c, c in corretto ? corretto[c] : nonSo ? null : treFasce(p.palato?.[c])]));
    return { ...assaggio(chiave, uid, voto), risposte };
  });
  return vociDi(uid, suoi, vini, dati);
}

/** Quattro gusti netti, sui vini veri. */
export const PERSONE = {
  leggeri: {
    'vit:pinot-nero': 'adoro', 'vit:corvina': 'adoro', 'den:lacrima-di-morro-d-alba:rosso': ['mi-piace', { alcol: null }], 'vit:frappato': 'mi-piace',
    'vit:dolcetto': 'mi-piace', 'vit:nebbiolo': 'no', 'vit:primitivo': 'cosi-cosi', 'vit:montepulciano': 'cosi-cosi',
  },
  potenti: {
    'vit:nebbiolo': 'adoro', 'vit:aglianico': ['adoro', { acidita: 3 }], 'vit:primitivo': 'mi-piace', 'vit:cabernet-sauvignon': 'mi-piace',
    'vit:montepulciano': ['mi-piace', { tannino: 5 }], 'vit:pinot-nero': 'cosi-cosi', 'vit:schiava': 'no', 'vit:lambrusco': 'no',
  },
  freschi: {
    'vit:ribolla-gialla': 'adoro', 'vit:muller-thurgau': 'adoro', 'vit:cortese': ['mi-piace', { alcol: null }], 'den:bianchello-del-metauro:bianco': 'mi-piace',
    'vit:carricante': 'mi-piace', 'vit:chardonnay': 'no', 'vit:gewurztraminer': 'no', 'vit:vermentino': 'cosi-cosi',
  },
  morbidi: {
    'vit:chardonnay': 'adoro', 'vit:fiano': ['adoro', { acidita: 3 }], 'vit:greco': ['mi-piace', { acidita: 3 }], 'vit:vermentino': 'mi-piace',
    'vit:gewurztraminer': 'mi-piace', 'vit:muller-thurgau': 'no', 'vit:cortese': 'no', 'vit:ribolla-gialla': 'cosi-cosi',
  },
};
