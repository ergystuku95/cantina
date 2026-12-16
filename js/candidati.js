// Dal testo letto su un'etichetta alle denominazioni e ai vitigni che potrebbe nominare. Pura.
// Sono sempre ipotesi: chi le mostra deve farle scegliere.
import { distanzaModifica, normalizza } from './testo.js';

const MASSIMO = 5;
const MIN_ERRORE = 5; // sotto le 5 lettere la parola dev'essere identica
const MAX_TESTO = 4000; // un'etichetta ne ha molti meno: oltre è solo confusione, e il confronto diventa lento
const LUNGA = 7; // da qui in su un errore solo non basta a farne un'altra parola
// Parole piccole, che la lettura spesso sbaglia o perde: il confronto le salta da tutte e due le parti.
const LEGAMI = new Set(['d', 'di', 'da', 'de', 'del', 'dei', 'degli', 'dell', 'della', 'delle', 'dello', 'e', 'ed', 'o', 'in', 'i', 'il', 'l', 'la', 'le', 'lo', 'gli']);

// Parole comuni a una lettera da un nome (Nasco, Avola, Piceno, Trento…): per loro niente errori.
const COMUNI = new Set(['borgo', 'carni', 'centro', 'colle', 'colli', 'dentro', 'donna', 'entro', 'figlio', 'forti', 'mario', 'matura', 'monte', 'monti',
  'nasce', 'naso', 'piace', 'pieno', 'pieve', 'pizza', 'price', 'salumi', 'sardo', 'sordo', 'tavola', 'trenta']);

// ── Il dizionario: frasi spezzate in parole, trovabili dalla prima ──

const dizionari = new WeakMap();

function dizionarioDi(indice) {
  if (!dizionari.has(indice)) {
    const perPrima = new Map();
    const parole = new Set();
    for (const { id, frase, esatta } of indice) {
      const p = frase.split(' ').filter((w) => !LEGAMI.has(w));
      if (p.join('').length < 4) continue; // sigle e parole corte: troppo facile vederle dove non ci sono
      for (const w of p) parole.add(w);
      if (!perPrima.has(p[0])) perPrima.set(p[0], []);
      perPrima.get(p[0]).push({ id, parole: p, lunghezza: frase.length, esatta });
    }
    // Con un errore solo, la prima o l'ultima lettera restano giuste: si confronta solo con quelle parole.
    const perLettera = new Map();
    for (const w of parole) {
      if (w.length < MIN_ERRORE) continue;
      for (const k of [`${w[0]}…`, `…${w.at(-1)}`]) {
        if (!perLettera.has(k)) perLettera.set(k, []);
        perLettera.get(k).push(w);
      }
    }
    dizionari.set(indice, { perPrima, parole, perLettera });
  }
  return dizionari.get(indice);
}

// Parola letta → le parole del dizionario a cui somiglia, con quanti errori (0 o 1).
function somiglianti(letta, { parole, perLettera }) {
  const esito = new Map();
  if (parole.has(letta)) esito.set(letta, 0);
  // "DALBA": l'apostrofo di "d'Alba" si perde spesso
  if (/^[dl]/.test(letta) && parole.has(letta.slice(1))) esito.set(letta.slice(1), 0);
  if (letta.length >= MIN_ERRORE - 1) {
    for (const k of [`${letta[0]}…`, `…${letta.at(-1)}`]) {
      for (const w of perLettera.get(k) ?? []) if (!esito.has(w) && distanzaModifica(letta, w, 1) === 1) esito.set(w, 1);
    }
  }
  return esito;
}

// ── Il testo: parole in fila, ognuna con quanto è affidabile la sua riga ──

const IMBOTTIGLIATORE = /\b(imb\w*tigl\w*|bottled|(prodotto|produced)( e imbottigliato| and bottled)? (da(?! uve)|by|in|nella)|distribuito|importato|via|viale|contrada|italia|italy)\b/;
const SOCIETA = /\b(s ?p ?a|s ?r ?l|s ?s|soc(ieta)? (agr|coop)\w*|az(ienda)? agr\w*)\b/;
const INDIRIZZO = /\b\d{5}\b|\([A-Z]{2}\)/; // CAP o sigla della provincia
const CONTINUA = /\b(da|by|in|nella|presso)$/;
const DISTANZIATE = /(?<![\p{L}\p{N}])(?:[\p{L}\p{N}] ){3,}[\p{L}\p{N}](?![\p{L}\p{N}])/gu; // "B A R O L O"

function leggiParole(testo) {
  const parole = [];
  let seguono = 0; // righe dopo "Imbottigliato all'origine da"
  for (const grezza of String(testo ?? '').split(/\r?\n/)) {
    const riga = grezza.replace(DISTANZIATE, (m) => m.replaceAll(' ', ''));
    const n = normalizza(riga);
    if (!n) continue;
    const imbottigliatore = IMBOTTIGLIATORE.test(n);
    const indirizzo = seguono-- > 0 || imbottigliatore || SOCIETA.test(n) || INDIRIZZO.test(riga);
    if (imbottigliatore && CONTINUA.test(n)) seguono = 2;
    for (const parola of riga.match(/[\p{L}\p{N}]+/gu) ?? []) {
      const p = normalizza(parola);
      if (p && !LEGAMI.has(p)) parole.push({ p, indirizzo, minuscola: /^\p{Ll}/u.test(parola) });
    }
  }
  return parole;
}

// ── Il confronto ──

function trovaFrasi(tipo, lette, indice) {
  const dizionario = dizionarioDi(indice);
  const viste = new Map();
  const simili = lette.map(({ p }) => {
    if (!viste.has(p)) viste.set(p, somiglianti(p, dizionario));
    return viste.get(p);
  });
  const trovate = [];
  for (let da = 0; da < lette.length; da++) {
    for (const prima of simili[da].keys()) {
      for (const f of dizionario.perPrima.get(prima) ?? []) {
        const errori = f.parole.map((w, i) => simili[da + i]?.get(w));
        if (errori.includes(undefined)) continue;
        const a = da + f.parole.length;
        const usate = lette.slice(da, a);
        // Una parola corta quasi uguale può essere proprio un'altra parola, se non c'è dentro una cifra ("BAR0LO").
        const dubbie = usate.filter((l, i) => errori[i] > 0 && f.parole[i].length < LUNGA && !/\d/.test(l.p));
        if (dubbie.some((l) => l.minuscola || COMUNI.has(l.p))) continue;
        const sola = usate.length === 1;
        // Il nome di una città nell'indirizzo, o una parola comune ("vino noto per…"), conta meno.
        const debole = (sola && dubbie.length > 0)
          || (tipo === 'denominazione' && (usate.some((l) => l.indirizzo) || (sola && usate[0].minuscola)));
        const sbagli = errori.reduce((x, y) => x + y, 0);
        trovate.push({ tipo, id: f.id, da, a, sbagli, debole, esatta: f.esatta, punteggio: f.lunghezza * (1 - sbagli / 10) * (debole ? 0.3 : 1) });
      }
    }
  }
  return trovate;
}

const lungo = (m) => m.a - m.da;
const stesso = (m, o) => m.da === o.da && m.a === o.a;

/**
 * Al massimo 5 { tipo: 'denominazione' | 'vitigno', id, punteggio }, i più probabili per primi.
 * Un nome dentro uno più lungo non conta: "Nero d'Avola" non è Avola (come in collega.js), salvo che l'uva sia tra quelle della
 * denominazione; per saperlo serve `mappaDen`, facoltativa. Il vitigno dentro una denominazione resta: è un'ipotesi utile.
 */
export function estraiCandidati(testo, indiceDen, indiceVit, mappaDen = null) {
  const lette = leggiParole(String(testo ?? '').slice(0, MAX_TESTO));
  const tutte = [...trovaFrasi('denominazione', lette, indiceDen), ...trovaFrasi('vitigno', lette, indiceVit)];
  const copre = (o, m) => {
    if (stesso(o, m)) return o.sbagli === 0 && m.sbagli > 0;
    if (o.da > m.da || o.a < m.a || lungo(o) <= lungo(m)) return false;
    if (m.tipo === 'vitigno') return o.tipo === 'vitigno';
    return o.tipo === 'denominazione' || !mappaDen?.get(m.id)?.vitigni?.includes(o.id);
  };
  const migliori = new Map();
  for (const m of tutte) {
    if (tutte.some((o) => copre(o, m))) continue;
    const chiave = `${m.tipo}/${m.id}`;
    if (!(migliori.get(chiave)?.punteggio >= m.punteggio)) migliori.set(chiave, m);
  }
  const massimo = Math.max(0, ...[...migliori.values()].map((m) => m.punteggio));
  return [...migliori.values()]
    .filter((m) => !m.debole || m.punteggio * 5 >= massimo) // accanto a un nome pieno, una città nell'indirizzo è solo confusione
    .sort((x, y) => y.punteggio - x.punteggio || (x.tipo < y.tipo ? -1 : x.tipo > y.tipo ? 1 : 0) || y.esatta - x.esatta || x.da - y.da)
    .slice(0, MASSIMO)
    .map(({ tipo, id, punteggio }) => ({ tipo, id, punteggio: Math.round(punteggio * 10) / 10 }));
}

// ── Per "Nessuno di questi": cosa scrivere nella ricerca ──

const SU_TUTTE = new Set(['vino', 'vini', 'wine', 'bianco', 'rosso', 'rosato', 'denominazione', 'origine', 'controllata', 'garantita', 'protetta',
  'indicazione', 'geografica', 'tipica', 'doc', 'docg', 'igt', 'igp', 'dop', 'vol', 'alc', 'contiene', 'solfiti', 'contains', 'sulfites', 'italia',
  'italy', 'product', 'prodotto', 'imbottigliato', 'bottled', 'dal', 'dall', 'all', 'alla', 'per', 'con', 'del', 'dei', 'della', 'delle', 'dell']);

const DI_CHI = new Set(['cantina', 'cantine', 'azienda', 'agricola', 'tenuta', 'societa', 'vigneti']); // da sole non dicono quale

/** Le parole dell'etichetta con cui la ricerca trova qualcosa (`quanti`: testo → quanti risultati); se no la prima riga leggibile. */
export function paroleDaCercare(testo, quanti) {
  const righe = String(testo ?? '').split(/\r?\n/)
    .map((r) => (r.match(/\p{L}{3,}/gu) ?? []).filter((w) => !SU_TUTTE.has(normalizza(w))).slice(0, 4))
    .filter((r) => r.length).slice(0, 12);
  const intera = righe.map((r) => r.join(' ')).find((r) => quanti(r) > 0);
  if (intera) return intera;
  const parola = righe.flat().filter((w) => w.length >= 5 && !DI_CHI.has(normalizza(w))).sort((a, b) => b.length - a.length).slice(0, 12).find((w) => quanti(w) > 0);
  return parola ?? righe[0]?.join(' ') ?? '';
}
