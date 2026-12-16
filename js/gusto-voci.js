// Gli assaggi di una persona pronti per i conti: una voce per vino, il profilo che le piace, quanto due profili si somigliano. Pura.
import { schede, ultimoAssaggio } from './lista.js';
import { modelloVino } from './modello-scheda.js';
import { intero } from './vini-casa.js';
import { CARATTERISTICHE, VOTI } from './vocabolario.js';

/** 0, 1 o 2: le tre parole di ogni caratteristica, le stesse della scheda (1–2, 3, 4–5). Le medie vanno alla più vicina. */
export const fascia = (n) => (n < 2.5 ? 0 : n <= 3.5 ? 1 : 2);
export const piaciuta = (voce) => VOTI[voce.assaggio.voto] > 0;
export const media = (numeri) => numeri.reduce((a, b) => a + b, 0) / numeri.length;
/** Almeno due su tre: sotto, una frase sui "vini che ti piacciono" è falsa per troppi di loro. */
export const iPiu = (voci, vero) => 3 * voci.filter(vero).length >= 2 * voci.length;
/** Se una parola (una fascia) è vera per quei vini: la media di uno leggero e uno pieno è "medio", ma nessuno dei due lo è. */
export const vale = (voci, c, parola) => iPiu(voci, (v) => v.valori[c] !== null && fascia(v.valori[c]) === parola);

// Tra dolcezza 1 e 2 in bocca non cambia niente: sono tutti e due secchi. Si comincia a contare da 2.
const sentita = (c, x) => (c === 'dolcezza' ? Math.max(2, x) : x);
/** Quanto `a` ha più di `b`, in quello che si sente. */
export const scarto = (c, a, b) => sentita(c, a) - sentita(c, b);

/**
 * Quanto `questi` vini hanno più degli `altri`, in media; 0 se la differenza è meno di un punto o viene da un vino solo. Deve valere per
 * due su tre: di questi, contro la media degli altri, e degli altri contro la media di questi.
 */
export function distacco(c, questi, altri) {
  const [a, b] = [questi, altri].map((voci) => voci.map((v) => v.valori[c]).filter((x) => x !== null).map((x) => sentita(c, x)));
  if (!a.length || !b.length) return 0;
  const differenza = media(a) - media(b);
  const oltre = (voci, centro, verso) => iPiu(voci, (v) => v.valori[c] !== null && verso * scarto(c, v.valori[c], centro) >= 0.5);
  const verso = Math.sign(differenza);
  return Math.abs(differenza) >= 1 && oltre(questi, media(b), verso) && oltre(altri, media(a), -verso) ? differenza : 0;
}

const palatoDa = (valore) => Object.fromEntries(CARATTERISTICHE.map((c) => [c, valore(c)]));

/** Map<vinoId, Assaggio>: l'ultimo di ogni vino, che è il voto di adesso. */
export function ultimiAssaggi(assaggi, uid) {
  const suoi = assaggi.filter((a) => a.autore === uid);
  return new Map(suoi.map((a) => [a.vinoId, ultimoAssaggio(suoi, a.vinoId, uid)]));
}

/**
 * Cosa ha sentito, da 1 a 5: la risposta, o la scheda dove ha detto "non so"; null se non si sa. Le risposte sono tre e i numeri della scheda
 * cinque: se dicono la stessa parola ("Pieno" è 4 e anche 5) vale il numero della scheda, se no chi risponde sempre giusto sembrerebbe
 * avere un gusto più estremo dei vini che beve. Il tannino conta solo nei rossi.
 */
export function valoriAssaggio({ risposte }, { palato, tipologia }) {
  return palatoDa((c) => {
    if (c === 'tannino' && tipologia !== 'rosso') return null;
    const sentito = risposte?.[c] ?? null;
    const scheda = palato?.[c] ?? null;
    return sentito === null || (scheda !== null && fascia(sentito) === fascia(scheda)) ? scheda : sentito;
  });
}

/**
 * Le voci di una persona, dall'assaggio più recente: { vino, assaggio, profilo, valori, tipologia, den, vit, sicuri }. `vino`: quello della
 * casa unito al catalogo; `tipologia`: il suo id, null se non si sa o se è indovinata; `den` e `vit`: le voci dei dati, o null; `sicuri`:
 * { den, vit }, le stesse ma null anche se il collegamento è solo probabile.
 */
export function vociDi(uid, assaggi, vini, dati) {
  const suoi = assaggi.filter((a) => a.autore === uid);
  const ultimi = ultimiAssaggi(suoi, uid);
  return schede(vini, suoi).assaggiati.map((v) => {
    const vino = intero(v, { dati });
    const assaggio = ultimi.get(v.id);
    const m = modelloVino(vino, dati);
    const profilo = profiloCerto(m);
    const sicura = (x) => (x?.sicura ? x.voce : null);
    return {
      vino, assaggio, profilo, valori: valoriAssaggio(assaggio, profilo), tipologia: profilo.tipologia, den: m.den?.voce ?? null, vit: m.vit?.voce ?? null,
      sicuri: { den: sicura(m.den), vit: sicura(m.vit) },
    };
  });
}

/**
 * Il profilo da usare nei conti, da un modello di modelloVino: con `tipologia` anche se manca la scheda. Una tipologia indovinata non è
 * una tipologia: niente scheda, che sarebbe quella di un altro vino, e `tipologia` null.
 */
export const profiloCerto = ({ profilo, tipologia }) => (
  tipologia?.indovinata ? { stato: 'tipologia-incerta', tipologia: null } : { ...profilo, tipologia: tipologia?.id ?? null });

/** La media dei vini piaciuti di una tipologia, pesata col voto; null se non ne è piaciuto nessuno. */
export function profiloPreferito(voci, tipologia) {
  const piaciute = voci.filter((v) => v.tipologia === tipologia && piaciuta(v));
  if (!piaciute.length) return null;
  return palatoDa((c) => {
    const note = piaciute.filter((v) => v.valori[c] !== null);
    const peso = note.reduce((somma, v) => somma + VOTI[v.assaggio.voto], 0);
    return peso ? note.reduce((somma, v) => somma + v.valori[c] * VOTI[v.assaggio.voto], 0) / peso : null;
  });
}

/** Le caratteristiche che si conoscono di tutti e due i profili. */
export const confrontabili = (a, b) => CARATTERISTICHE.filter((c) => a[c] != null && b[c] != null);

// Quante caratteristiche bisogna conoscere di tutti e due, oltre alla dolcezza, per dire che si somigliano. Con una o due sembrano gemelli
// troppi vini che non lo sono.
const MINIMO_IN_COMUNE = 3;
/** Quanto si somigliano due profili, da 0 a 1: 1 − distanza media / 4. null se se ne sa troppo poco. */
export function punteggio(palato, preferito) {
  const comuni = confrontabili(palato, preferito);
  if (comuni.filter((c) => c !== 'dolcezza').length < MINIMO_IN_COMUNE) return null;
  return 1 - media(comuni.map((c) => Math.abs(scarto(c, palato[c], preferito[c])))) / 4;
}

/** Quanto si somiglierebbero se quello che di `valori` non si sa fosse uguale: se è poco, sono diversi di sicuro. Mai null. */
export function punteggioMassimo(palato, valori) {
  const scarti = CARATTERISTICHE.filter((c) => palato[c] != null).map((c) => (valori[c] === null ? 0 : Math.abs(scarto(c, palato[c], valori[c]))));
  return 1 - media(scarti) / 4;
}
