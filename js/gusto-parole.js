// Il gusto detto a parole: i tratti di un vino, le differenze, il perché di un giudizio. Pura.
import { confrontabili, fascia, punteggio, scarto } from './gusto-voci.js';
import { maiuscola } from './italiano.js';
import { CARATTERISTICHE, VOTI } from './vocabolario.js';

// Per ogni caratteristica: i tre livelli, al singolare e al plurale, e come si confrontano due vini. L'ordine è quello in cui si dicono.
const PAROLE = {
  dolcezza: {
    uno: ['secco', 'appena dolce', 'dolce'], tanti: ['secchi', 'appena dolci', 'dolci'],
    meno: ['meno dolce', 'meno dolci'], piu: ['più dolce', 'più dolci'],
  },
  acidita: {
    uno: ['poco fresco', 'fresco', 'molto fresco'], tanti: ['poco freschi', 'freschi', 'molto freschi'],
    meno: ['meno fresco', 'meno freschi'], piu: ['più fresco', 'più freschi'],
  },
  corpo: {
    uno: ['leggero', 'di corpo medio', 'corposo'], tanti: ['leggeri', 'di corpo medio', 'corposi'],
    meno: ['più leggero', 'più leggeri'], piu: ['più corposo', 'più corposi'],
  },
  alcol: {
    uno: ['poco alcolico', 'non troppo alcolico', 'alcolico'], tanti: ['poco alcolici', 'non troppo alcolici', 'alcolici'],
    meno: ['meno alcolico', 'meno alcolici'], piu: ['più alcolico', 'più alcolici'],
  },
  tannino: {
    uno: ['poco tannico', 'un po’ tannico', 'molto tannico'], tanti: ['con poco tannino', 'con un po’ di tannino', 'con tanto tannino'],
    meno: ['meno tannico', 'meno tannici'], piu: ['più tannico', 'più tannici'],
  },
};
// A parità si sceglie prima la caratteristica che si sente di più.
const IMPORTANZA = ['tannino', 'corpo', 'acidita', 'dolcezza', 'alcol'];
export const perImportanza = (caratteristiche) => IMPORTANZA.filter((c) => caratteristiche.includes(c));

const nomi = (uno, tanti, { un = 'un', i = 'i', dei = 'dei', ai = 'ai', vini = tanti } = {}) => (
  { uno, un: `${un} ${uno.toLowerCase()}`, nessuno: `ness${un} ${uno.toLowerCase()}`, tanti, vini, i: `${i} ${tanti}`, dei: `${dei} ${tanti}`, ai: `${ai} ${tanti}` });
/**
 * Come si chiamano i vini di una tipologia: { uno: 'Rosso', un: 'un rosso', nessuno: 'nessun rosso', tanti: 'rossi', vini: 'vini rossi',
 * i: 'i rossi', dei: 'dei rossi', ai: 'ai rossi' }.
 */
export const VINO = {
  rosso: nomi('Rosso', 'rossi', { vini: 'vini rossi' }), bianco: nomi('Bianco', 'bianchi', { vini: 'vini bianchi' }),
  rosato: nomi('Rosato', 'rosati', { vini: 'vini rosati' }), spumante: nomi('Spumante', 'spumanti', { un: 'uno', i: 'gli', dei: 'degli', ai: 'agli' }),
  dolce: nomi('Vino dolce', 'vini dolci'),
};

/** 'Serve ancora 1 assaggio', 'Servono ancora 3 assaggi'. */
export const ancora = (n) => (n === 1 ? 'Serve ancora 1 assaggio' : `Servono ancora ${n} assaggi`);
/** Da quantiMancano: 'Servono ancora 3 assaggi, almeno 1 di un rosso.' */
export function servono({ mancano, dellaTipologia }, tipologia) {
  const di = `di ${dellaTipologia === 1 ? VINO[tipologia].un : VINO[tipologia].vini}`;
  const quali = !dellaTipologia ? '' : dellaTipologia === mancano ? ` ${di}` : `, almeno ${dellaTipologia} ${di}`;
  return `${ancora(mancano)}${quali}.`;
}

/** Quello che vale per quasi tutti i vini di una tipologia: dirlo non insegna niente. */
const OVVIE = { rosso: { dolcezza: 0 }, bianco: { dolcezza: 0 }, rosato: { dolcezza: 0 }, spumante: { corpo: 0, alcol: 0 }, dolce: { dolcezza: 2, corpo: 2, alcol: 2 } };
export const ovvia = (tipologia, c, valore) => OVVIE[tipologia][c] === fascia(valore);

const e = (parti) => parti.join(' e ');
/** { corpo: 3, tannino: 2 } a parole: 'di corpo medio con poco tannino', o 'di corpo medio e poco tannico' se il vino è uno. */
export function dilloDi(valori, quanti = 'tanti') {
  const detti = Object.keys(PAROLE).filter((c) => c in valori).map((c) => PAROLE[c][quanti][fascia(valori[c])]);
  const tannino = quanti === 'tanti' && 'tannino' in valori ? detti.splice(-1) : [];
  return [e(detti), ...tannino].filter(Boolean).join(' ');
}
/** 'più tannici', 'meno freschi'. `quanti`: 0 se il vino è uno, 1 se sono tanti. */
export const confronto = (c, differenza, quanti = 1) => PAROLE[c][differenza > 0 ? 'piu' : 'meno'][quanti];

// ── Il perché di un giudizio ──
const DETTO = {
  ti: { adoro: 'che hai adorato', 'mi-piace': 'che ti è piaciuto', 'cosi-cosi': 'che ti è sembrato così così', no: 'che non ti è piaciuto' },
  vi: { adoro: 'che avete adorato', 'mi-piace': 'che vi è piaciuto' },
};
// Il nome tra virgolette non chiede l'articolo: va bene con Aglianico, Etna, Lacrima e con quello che c'è scritto sull'etichetta.
const citato = (voce, chi = 'ti') => `«${voce.vino.nome}», ${DETTO[chi][voce.assaggio.voto]}`;

const GIA = {
  adoro: 'L’hai già assaggiato e lo hai adorato.', 'mi-piace': 'L’hai già assaggiato e ti è piaciuto.',
  'cosi-cosi': 'L’hai già assaggiato: ti è sembrato così così.', no: 'L’hai già assaggiato e non ti è piaciuto.',
};
export const percheAssaggiato = (voce) => GIA[voce.assaggio.voto];

/**
 * La voce più simile a un profilo, se lo è almeno `minimo`: { voce, quanto } o null. Solo tra quelle di cui si sa abbastanza. A parità quella
 * col voto più deciso, poi la più recente.
 */
export function piuSimile(voci, palato, minimo = 0) {
  const forza = ({ voce }) => Math.abs(VOTI[voce.assaggio.voto]);
  return voci.map((voce) => ({ voce, quanto: punteggio(palato, voce.valori) })).filter((x) => x.quanto !== null && x.quanto >= minimo)
    .sort((a, b) => b.quanto - a.quanto || forza(b) - forza(a))[0] ?? null;
}

/** I due tratti che una bottiglia ha in comune con un vino assaggiato, prima quelli che spiccano: 'di corpo medio e poco tannico'. */
function trattiComuni({ palato, tipologia }, valori, preferito) {
  // La dolcezza, quando non è ovvia, si sente per prima; in fondo quello che hanno quasi tutti, e l'alcol, che si sente meno.
  const spicca = (c) => ({ dolcezza: 3, alcol: -2 })[c] ?? (ovvia(tipologia, c, palato[c]) ? -1 : Math.abs(palato[c] - 3));
  const tratti = IMPORTANZA.filter((c) => palato[c] != null && valori[c] !== null && fascia(palato[c]) === fascia(valori[c])
    && !(c === 'dolcezza' && ovvia(tipologia, c, palato[c])) && !(preferito && Math.abs(palato[c] - preferito[c]) > 1))
    .sort((a, b) => spicca(b) - spicca(a)).slice(0, 2);
  return dilloDi(Object.fromEntries(tratti.map((c) => [c, palato[c]])), 'uno');
}

/** 'Rosso di corpo medio e poco tannico, come «Rosso Conero», che hai adorato.', o null se non c'è un tratto in comune. `chi`: 'ti' o 'vi'. */
export function percheSomiglia(profilo, voce, { preferito = null, chi = 'ti' } = {}) {
  const tratti = trattiComuni(profilo, voce.valori, preferito);
  return tratti ? `${VINO[profilo.tipologia].uno} ${tratti}, come ${citato(voce, chi)}.` : null;
}

/** `simile`: il vino piaciuto che giustifica il giudizio. */
export function percheVicino(profilo, simile, preferito) {
  return percheSomiglia(profilo, simile, { preferito }) ?? `${VINO[profilo.tipologia].uno} vicino ai tuoi gusti: somiglia a ${citato(simile)}.`;
}

// Le differenze più grandi, una o due: 'molto più dolce e meno fresco'. Solo quelle di almeno un punto. Un vino dolce tra quelli secchi si
// riconosce da lì: si dice per primo.
function differenze(scarti) {
  const peso = ({ c, scarto: s }) => (c === 'dolcezza' && Math.abs(s) >= 2 ? 5 : Math.abs(s));
  const scelte = scarti.filter((x) => Math.abs(x.scarto) >= 1).sort((a, b) => peso(b) - peso(a)).slice(0, 2);
  return { testo: (Math.abs(scelte[0]?.scarto) >= 2 ? 'molto ' : '') + e(scelte.map((x) => confronto(x.c, x.scarto, 0))), scelte };
}

/**
 * In cosa un vino è diverso dagli altri, senza farsi ingannare dalla media: per ogni caratteristica lo scarto che c'è con almeno due su tre
 * (o con la `parte` chiesta), o niente. `tutti`: se c'è con ognuno.
 */
function scartiVeri({ palato }, altri, parte = 2 / 3) {
  const bastano = Math.ceil(altri.length * parte);
  return perImportanza(CARATTERISTICHE).filter((c) => palato[c] != null).flatMap((c) => {
    const tutti = altri.filter((v) => v.valori[c] !== null).map((v) => scarto(c, palato[c], v.valori[c]));
    return [1, -1].flatMap((verso) => {
      const suoi = tutti.map((s) => s * verso).filter((s) => s >= 1).sort((a, b) => b - a);
      return suoi.length >= bastano ? [{ c, scarto: verso * suoi[bastano - 1], tutti: suoi.length === altri.length }] : [];
    });
  });
}

/** Somiglia davvero a un vino piaciuto, ma non al gusto in generale. */
export const percheMeta = (voce, tipologia) => `Somiglia a ${citato(voce)}, ma non a tutti ${VINO[tipologia].i} che ti piacciono.`;

/**
 * 'Più tannico dei rossi che ti piacciono.': 'di solito' se vale per i più ma non per tutti. `simile`: quello piaciuto che gli somiglia, o
 * null; `quasiTutti`: se è diverso da due su tre; se no, perché di troppi si sa poco, si nomina `piuVicino`.
 */
export function percheDiverso(profilo, piaciute, { simile, quasiTutti, piuVicino }) {
  const { testo, scelte } = differenze(scartiVeri(profilo, piaciute));
  const { dei, ai } = VINO[profilo.tipologia];
  if (scelte.length) return `${maiuscola(testo)} ${dei} che ti piacciono${scelte.every((x) => x.tutti) ? '' : ' di solito'}.`;
  if (simile) return percheMeta(simile, profilo.tipologia);
  return `Non somiglia molto ${quasiTutti ? `${ai} che ti piacciono` : `a ${citato(piuVicino)}`}.`;
}

/** La media dice vicino, ma nessuno dei vini piaciuti gli somiglia davvero: cosa cambia dal più simile. */
export function percheSoloInMedia({ palato, tipologia }, simile) {
  const { testo } = differenze(perImportanza(confrontabili(palato, simile.valori)).map((c) => ({ c, scarto: scarto(c, palato[c], simile.valori[c]) })));
  return `Tra ${VINO[tipologia].i} che ti piacciono il più simile è «${simile.vino.nome}»: questo è ${testo || 'un po’ diverso'}.`;
}

/**
 * Quasi identico a un vino che non è piaciuto, e più che a quelli piaciuti. `pari`: quello piaciuto che gli somiglia altrettanto, o null;
 * `siSa`: se di quelli piaciuti si sa abbastanza per dire "più che".
 */
export const percheGemello = (voce, tipologia, { pari, siSa }) => (
  pari ? `Somiglia a ${citato(pari)}, ma anche a ${citato(voce)}.` : `Somiglia a ${citato(voce)}${siSa ? `, più che ${VINO[tipologia].ai} che ti piacciono` : ''}.`);

/** Quando di quella tipologia non è piaciuto niente. `simile`: il vino bocciato a cui somiglia, o null. */
export function percheBocciati(profilo, bocciate, simile) {
  const { tipologia } = profilo;
  if (simile) return percheSomiglia(profilo, simile) ?? `Somiglia a ${citato(simile)}.`;
  const { testo } = differenze(scartiVeri(profilo, bocciate, 1));
  const diSicuro = testo ? `: questo è diverso, ${testo}` : bocciate.every((v) => punteggio(profilo.palato, v.valori) !== null) ? ': questo è un po’ diverso' : '';
  return `Finora ${VINO[tipologia].nessuno} ti è piaciuto${diSicuro}.`;
}

/** ' Ma «Barolo», della stessa uva, non ti è piaciuto.': un vino vicino ai gusti, ma di un'uva o di una zona già bocciata. */
export const maBocciata = (voce, stessa, vicino) => ` ${vicino ? 'Ma' : 'E'} «${voce.vino.nome}», della stessa ${stessa}, ${DETTO.ti[voce.assaggio.voto].slice(4)}.`;
