// "Il mio gusto" in frasi, ognuna coi vini che la dimostrano: si dice solo quello che i voti fanno vedere davvero. Pura.
import { confronto, dilloDi, ovvia, perImportanza, VINO } from './gusto-parole.js';
import { fascia, media, piaciuta, vale } from './gusto-voci.js';
import { CARATTERISTICHE, TIPOLOGIE } from './vocabolario.js';

const MINIMO = 3; // i vini di una tipologia per cominciare a parlarne
const CHIARA = 1; // la differenza, da 1 a 5, che si sente in bocca

/**
 * Quello che una caratteristica dice del gusto, o null: { c, forza, media, differenza, inConfronto }. `inConfronto`: non si può dire com'è
 * ('con poco tannino'), solo com'è rispetto a quelli non piaciuti ('meno tannici').
 */
function segno(c, tipologia, piaciute, altre) {
  const valori = (voci) => voci.map((v) => v.valori[c]).filter((x) => x !== null);
  const [si, no] = [valori(piaciute), valori(altre)];
  if (!si.length) return null;
  const m = media(si);
  const differenza = no.length ? m - media(no) : 0;
  const chiara = Math.abs(differenza) >= CHIARA;
  if (si.length >= 2 && no.length >= 2) {
    const stessaParola = fascia(m) === fascia(media(no)) || (c === 'dolcezza' && tipologia === 'dolce');
    return chiara ? { c, forza: Math.abs(differenza), media: m, differenza, inConfronto: stessaParola || !vale(si) } : null;
  }
  // Piaciuti quasi tutti: conta solo quello che spicca, se il solo bocciato non lo smentisce.
  const spicca = si.length >= 3 && (m <= 2 || m >= 4) && vale(si) && !ovvia(tipologia, c, m);
  return spicca && (chiara || !no.length) ? { c, forza: Math.abs(m - 3), media: m, differenza, inConfronto: false } : null;
}

/**
 * Al massimo una frase per tipologia, con uno o due tratti: { testo, tipologia, piaciuti, nonPiaciuti }, i vini che la dimostrano.
 * Con pochi voti, o senza differenze chiare, nessuna.
 */
export function frasiGusto(voci) {
  return TIPOLOGIE.flatMap((tipologia) => {
    const sue = voci.filter((v) => v.tipologia === tipologia);
    if (sue.length < MINIMO) return [];
    const [piaciute, altre] = [sue.filter(piaciuta), sue.filter((v) => !piaciuta(v))];
    const segni = perImportanza(CARATTERISTICHE).map((c) => segno(c, tipologia, piaciute, altre)).filter(Boolean).sort((a, b) => b.forza - a.forza);
    if (!segni.length) return [];
    // I due modi di dirlo non si mescolano: se uno dei due tratti vuole il confronto, si confrontano tutti e due.
    const inConfronto = segni.slice(0, 2).some((s) => s.inConfronto);
    const scelti = segni.filter((s) => !inConfronto || Math.abs(s.differenza) >= CHIARA).slice(0, 2);
    const testo = inConfronto
      ? `Tra ${VINO[tipologia].i} preferisci quelli ${scelti.map((s) => confronto(s.c, s.differenza)).join(' e ')}.`
      : `Ti piacciono ${VINO[tipologia].i} ${dilloDi(Object.fromEntries(scelti.map((s) => [s.c, s.media])))}.`;
    const provano = (elenco) => elenco.filter((v) => scelti.some((s) => v.valori[s.c] !== null)).map((v) => v.vino);
    return [{ testo, tipologia, piaciuti: provano(piaciute), nonPiaciuti: provano(altre) }];
  });
}
