// Il gusto di due persone: cosa piace a tutte e due, cosa far provare all'altra, dove si somigliano. Pura.
// Ovunque `vociIo` e `vociAltro` sono le voci di gusto.js; se nella casa c'è una persona sola, quelle dell'altra sono un elenco vuoto.
import { confronto, dilloDi, ovvia, perImportanza, VINO } from './gusto-parole.js';
import { distacco, fascia, piaciuta, vale } from './gusto-voci.js';
import { maiAssaggiati, perGusto, perTe, perTeNovita, profiloPreferito, quantiMancano, senzaDoppioni, SOGLIE } from './gusto.js';
import { assaggiDi, schede, ultimoAssaggio } from './lista.js';
import { CARATTERISTICHE, TIPOLOGIE, VOTI } from './vocabolario.js';

const SI_SA = ['vicino', 'da-provare', 'lontano'];
/** "Buono per tutti e due": nessuno lontano e almeno uno vicino. null se di uno dei due non si può ancora dire. */
export function perVoi(a, b) {
  const livelli = [a?.livello, b?.livello];
  if (!livelli.every((l) => SI_SA.includes(l))) return null;
  return !livelli.includes('lontano') && livelli.includes('vicino');
}

// ── I vini già assaggiati ──
const suaVoce = (voci, vino) => voci.find((v) => v.vino.id === vino.id);
const coppie = (vociIo, vociAltro) => vociIo.map((io) => ({ io, altro: suaVoce(vociAltro, io.vino) })).filter((x) => x.altro);

/** I vini con un voto di tutti e due, dal mio assaggio più recente. */
export const assaggiatiInsieme = (vociIo, vociAltro) => coppie(vociIo, vociAltro).map((x) => x.io.vino);

/** I nostri sicuri: i vini piaciuti a tutti e due, prima quelli coi voti più alti, poi per nome: lo stesso ordine sui due telefoni. */
export function sicuriComuni(vociIo, vociAltro) {
  const voti = (x) => VOTI[x.io.assaggio.voto] + VOTI[x.altro.assaggio.voto];
  return coppie(vociIo, vociAltro).filter((x) => piaciuta(x.io) && piaciuta(x.altro)).map((x) => ({ vino: x.io.vino, voti: voti(x) }))
    .sort((a, b) => b.voti - a.voti || a.vino.nome.localeCompare(b.vino.nome, 'it') || (a.vino.id < b.vino.id ? -1 : 1)).map((x) => x.vino);
}

/**
 * I vini piaciuti a uno e mai assaggiati dall'altro, che per i suoi gusti sono vicini o da provare: { vino, voto, giudizio }, prima i vicini
 * e i più amati. `voto`: di chi l'ha assaggiato; `giudizio`: dell'altro, da `giudicaPer(vino, profilo)`.
 */
export function daFarProvare(vociDa, vociPer, giudicaPer = (vino, profilo) => perTe(profilo, vino, vociPer)) {
  const buoni = ['vicino', 'da-provare'];
  return vociDa.filter((v) => piaciuta(v) && !suaVoce(vociPer, v.vino))
    .map((v) => ({ vino: v.vino, voto: v.assaggio.voto, giudizio: giudicaPer(v.vino, v.profilo) })).filter((x) => buoni.includes(x.giudizio?.livello))
    .sort((a, b) => buoni.indexOf(a.giudizio.livello) - buoni.indexOf(b.giudizio.livello) || VOTI[b.voto] - VOTI[a.voto] || b.giudizio.punteggio - a.giudizio.punteggio);
}

/** I vini che l'altra persona ha assaggiato con me e che non ho ancora votato, i più recenti prima. Vale il suo ultimo assaggio. */
export function daVotare(assaggi, vini, io) {
  const suoi = assaggi.filter((a) => a.autore !== io);
  return schede(vini, suoi).assaggiati.filter((v) => assaggiDi(suoi, v.id)[0].conChi === 'altro' && !ultimoAssaggio(assaggi, v.id, io));
}

// ── Le novità ──
/**
 * Le denominazioni e i vitigni (candidati) che nessuno dei due ha assaggiato e che vanno bene a entrambi: ogni candidato con `giudizi`
 * { io, altro } e `punteggio`, il più basso dei due. Prima quelli che vanno meglio anche a chi li apprezza meno.
 */
export function novitaComuni(candidati, vociIo, vociAltro) {
  return senzaDoppioni(maiAssaggiati(candidati, [...vociIo, ...vociAltro])
    .map((c) => ({ ...c, giudizi: { io: perTeNovita(c, vociIo), altro: perTeNovita(c, vociAltro) } })).filter((c) => perVoi(c.giudizi.io, c.giudizi.altro)))
    .map((c) => ({ ...c, punteggio: Math.min(c.giudizi.io.punteggio, c.giudizi.altro.punteggio) })).sort(perGusto);
}

/**
 * Quanti assaggi mancano a ciascuno perché di una stessa tipologia si sappia il gusto di tutti e due: { io, altro, tipologia }.
 * `tipologia`: quella a cui manca meno, null se nessuno ha ancora assaggiato niente.
 */
export function mancanoInsieme(vociIo, vociAltro) {
  const quante = (t) => [...vociIo, ...vociAltro].filter((v) => v.tipologia === t).length;
  const [prima] = TIPOLOGIE.map((t) => ({ io: quantiMancano(vociIo, t).mancano, altro: quantiMancano(vociAltro, t).mancano, tipologia: t }))
    .sort((a, b) => (a.io + a.altro) - (b.io + b.altro) || quante(b.tipologia) - quante(a.tipologia));
  return { ...prima, tipologia: quante(prima.tipologia) ? prima.tipologia : null };
}

// ── Dove vi somigliate ──
// Le tipologie di cui si può parlare per tutti e due: abbastanza vini, e almeno uno piaciuto a testa.
function comuni(vociIo, vociAltro) {
  return TIPOLOGIE.map((tipologia) => {
    const [io, altro] = [vociIo, vociAltro].map((voci) => voci.filter((v) => v.tipologia === tipologia));
    return { tipologia, io, altro, quante: Math.min(io.length, altro.length), gusti: [io, altro].map((voci) => profiloPreferito(voci, tipologia)) };
  }).filter((x) => x.quante >= SOGLIE.minimoTipologia && x.gusti.every(Boolean));
}

/** I profili preferiti dei due, per la tipologia che conoscono meglio entrambi: { tipologia, io, altro }, o null. */
export function confrontoGusti(vociIo, vociAltro) {
  const [meglio] = comuni(vociIo, vociAltro).sort((a, b) => b.quante - a.quante || (b.io.length + b.altro.length) - (a.io.length + a.altro.length));
  return meglio ? { tipologia: meglio.tipologia, io: meglio.gusti[0], altro: meglio.gusti[1] } : null;
}

const UGUALI = 0.5; // fino a qui, in bocca, è lo stesso gusto
const DIVERSI = 1.5;
function paragone(c, { tipologia, io, altro, gusti: [mio, suo] }, chi) {
  if (mio[c] === null || suo[c] === null) return null;
  const differenza = suo[c] - mio[c];
  const [mie, sue] = [io, altro].map((voci) => voci.filter(piaciuta));
  // La media non basta: un vino dolce adorato non vuol dire preferirli più dolci.
  if (Math.abs(differenza) >= DIVERSI && distacco(c, sue, mie) * differenza > 0) {
    return { tipo: 'diverso', forza: Math.abs(differenza), testo: `${chi} preferisce ${VINO[tipologia].tanti} ${confronto(c, differenza)} di te.` };
  }
  const parola = fascia(mio[c]);
  const stessa = fascia(suo[c]) === parola && vale(mie, c, parola) && vale(sue, c, parola);
  if (Math.abs(differenza) > UGUALI || !stessa || ovvia(tipologia, c, mio[c])) return null;
  return { tipo: 'uguale', forza: Math.abs((mio[c] + suo[c]) / 2 - 3), testo: `A tutti e due piacciono ${VINO[tipologia].i} ${dilloDi({ [c]: mio[c] })}.` };
}

/**
 * Dove vi somigliate e dove no: al massimo tre frasi { tipo: 'uguale' | 'diverso', testo }, le più nette, almeno una per tipo se c'è; prima
 * quelle uguali. `nomeAltro` null: "L'altra persona".
 */
export function somiglianze(vociIo, vociAltro, nomeAltro = null) {
  const tutte = comuni(vociIo, vociAltro)
    .flatMap((x) => perImportanza(CARATTERISTICHE).map((c) => paragone(c, x, nomeAltro ?? 'L’altra persona'))).filter(Boolean).sort((a, b) => b.forza - a.forza);
  const prime = ['uguale', 'diverso'].map((tipo) => tutte.find((x) => x.tipo === tipo)).filter(Boolean);
  const scelte = [...prime, ...tutte.filter((x) => !prime.includes(x))].slice(0, 3);
  return ['uguale', 'diverso'].flatMap((tipo) => scelte.filter((x) => x.tipo === tipo)).map(({ tipo, testo }) => ({ tipo, testo }));
}
