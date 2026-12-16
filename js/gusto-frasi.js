// "Il mio gusto" in frasi, ognuna coi vini che la dimostrano: si dice solo quello che i voti fanno vedere davvero. Pura.
import { confronto, dilloDi, ovvia, perImportanza, VINO } from './gusto-parole.js';
import { distacco, fascia, media, piaciuta, vale } from './gusto-voci.js';
import { CARATTERISTICHE, TIPOLOGIE } from './vocabolario.js';

const MINIMO = 3; // i vini di una tipologia per cominciare a parlarne

/**
 * Quello che una caratteristica dice del gusto, o null: { c, forza, media, differenza, inConfronto }. `inConfronto`: non si può dire com'è
 * ('con poco tannino'), solo com'è rispetto a quelli non piaciuti ('meno tannici').
 */
function segno(c, tipologia, piaciute, altre) {
  const si = piaciute.map((v) => v.valori[c]).filter((x) => x !== null);
  if (!si.length) return null;
  const m = media(si);
  const differenza = distacco(c, piaciute, altre);
  const parola = vale(piaciute, c, fascia(m));
  if (piaciute.length >= 2 && altre.length >= 2) {
    const stessaParola = vale(altre, c, fascia(m)) || (c === 'dolcezza' && tipologia === 'dolce');
    return differenza ? { c, forza: Math.abs(differenza), media: m, differenza, inConfronto: stessaParola || !parola } : null;
  }
  // Piaciuti quasi tutti: conta solo quello che spicca, e solo se quello bocciato è diverso e non si direbbe con la stessa parola.
  const spicca = piaciute.length >= 3 && (m <= 2 || m >= 4) && parola && !ovvia(tipologia, c, m);
  const smentita = altre.length > 0 && (!differenza || vale(altre, c, fascia(m)));
  return spicca && !smentita ? { c, forza: Math.abs(m - 3), media: m, differenza, inConfronto: false } : null;
}

/**
 * Al massimo una frase per tipologia, con uno o due tratti: { testo, tipologia, piaciuti, nonPiaciuti }, i vini da cui viene. Quello che
 * dice vale per almeno due terzi dei piaciuti.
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
    const scelti = segni.slice(0, 2);
    const testo = inConfronto
      ? `Tra ${VINO[tipologia].i} preferisci quelli ${scelti.map((s) => confronto(s.c, s.differenza)).join(' e ')}.`
      : `Ti piacciono ${VINO[tipologia].i} ${dilloDi(Object.fromEntries(scelti.map((s) => [s.c, s.media])))}.`;
    const provano = (elenco) => elenco.filter((v) => scelti.some((s) => v.valori[s.c] !== null)).map((v) => v.vino);
    return [{ testo, tipologia, piaciuti: provano(piaciute), nonPiaciuti: provano(altre) }];
  });
}
