// Il gusto detto a parole: i tratti di un vino, le differenze, il perché di un giudizio. Pura.
import { confrontabili, fascia, punteggio } from './gusto-voci.js';
import { VOTI } from './vocabolario.js';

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

const nomi = (uno, tanti, nessun = 'nessun', i = 'i', dei = 'dei') => (
  { uno, nessuno: `${nessun} ${uno.toLowerCase()}`, tanti, i: `${i} ${tanti}`, dei: `${dei} ${tanti}` });
/** Come si chiamano i vini di una tipologia: { uno: 'Rosso', nessuno: 'nessun rosso', tanti: 'rossi', i: 'i rossi', dei: 'dei rossi' }. */
export const VINO = {
  rosso: nomi('Rosso', 'rossi'), bianco: nomi('Bianco', 'bianchi'), rosato: nomi('Rosato', 'rosati'),
  spumante: nomi('Spumante', 'spumanti', 'nessuno', 'gli', 'degli'), dolce: nomi('Vino dolce', 'vini dolci'),
};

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

/** La voce più simile a un profilo, se lo è almeno `minimo`: { voce, quanto } o null. A parità quella col voto più deciso, poi la più recente. */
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

export function percheVicino(profilo, piaciute, preferito) {
  const simile = piuSimile(piaciute, profilo.palato)?.voce;
  const { uno } = VINO[profilo.tipologia];
  if (!simile) return `${uno} vicino ai tuoi gusti.`;
  return percheSomiglia(profilo, simile, { preferito }) ?? `${uno} vicino ai tuoi gusti: quello che gli somiglia di più è ${citato(simile)}.`;
}

// Le differenze più grandi, una o due: 'molto più dolce e meno fresco'. La seconda solo se è di almeno un punto. Un vino dolce tra
// quelli secchi si riconosce da lì: si dice per primo.
function differenze(scarti) {
  const peso = ({ c, scarto }) => (c === 'dolcezza' && Math.abs(scarto) >= 1.5 ? 5 : Math.abs(scarto));
  const [prima, seconda] = [...scarti].sort((a, b) => peso(b) - peso(a));
  const quanto = Math.abs(prima.scarto);
  const scelte = [prima, seconda].filter((x) => x && (x === prima || Math.abs(x.scarto) >= 1));
  return { testo: (quanto >= 2 ? 'molto ' : quanto < 1 ? 'un po’ ' : '') + e(scelte.map((x) => confronto(x.c, x.scarto, 0))), scelte: scelte.map((x) => x.c) };
}
const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
const estremi = (voci, c) => { const v = voci.map((x) => x.valori[c]).filter((x) => x !== null); return [Math.min(...v), Math.max(...v)]; };

/** 'Più tannico dei rossi che ti piacciono.': 'di solito' se almeno uno di quelli piaciuti lo era altrettanto. */
export function percheDiverso({ palato, tipologia }, piaciute, preferito) {
  const scarti = perImportanza(confrontabili(palato, preferito)).map((c) => ({ c, scarto: palato[c] - preferito[c] }));
  const { testo, scelte } = differenze(scarti);
  const fuori = scelte.every((c) => { const [da, a] = estremi(piaciute, c); return palato[c] < da || palato[c] > a; });
  return `${maiuscola(testo)} ${VINO[tipologia].dei} che ti piacciono${fuori ? '' : ' di solito'}.`;
}

/** Quando di quella tipologia non è piaciuto niente. `simile`: il vino bocciato a cui somiglia, o null. */
export function percheBocciati(profilo, bocciate, simile) {
  const { palato, tipologia } = profilo;
  if (simile) return percheSomiglia(profilo, simile) ?? `Somiglia a ${citato(simile)}.`;
  const scarti = IMPORTANZA.filter((c) => palato[c] != null && bocciate.some((v) => v.valori[c] !== null)).map((c) => {
    const [da, a] = estremi(bocciate, c);
    return { c, scarto: palato[c] < da ? palato[c] - da : Math.max(0, palato[c] - a) };
  }).filter((x) => Math.abs(x.scarto) >= 1);
  return `Finora ${VINO[tipologia].nessuno} ti è piaciuto: questo è ${scarti.length ? `diverso, ${differenze(scarti).testo}` : 'un po’ diverso'}.`;
}

/** ' Ma «Barolo», della stessa uva, non ti è piaciuto.': un vino vicino ai gusti, ma di un'uva o di una zona già bocciata. */
export const maBocciata = (voce, stessa, vicino) => ` ${vicino ? 'Ma' : 'E'} «${voce.vino.nome}», della stessa ${stessa}, ${DETTO.ti[voce.assaggio.voto].slice(4)}.`;
