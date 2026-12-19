// Le parole difficili che compaiono nelle schede, spiegate in una frase. Pura.

const ADJ = ['o', 'a', 'i', 'e'];
const voce = (id, nome, forme, spiegazione) => Object.freeze({ id, nome, forme: Object.freeze(forme), spiegazione });
const agg = (radice, ...altre) => [...ADJ.map((d) => radice + d), ...altre];

export const GLOSSARIO = Object.freeze([
  voce('sapido', 'Sapido', agg('sapid', 'sapidità'), 'un po’ salato, come quando ti resta il sale sulle labbra al mare.'),
  voce('minerale', 'Minerale', ['minerale', 'minerali', 'mineralità'], 'ricorda la pietra bagnata, più che la frutta o i fiori.'),
  voce('tannico', 'Tannino', ['tannino', 'tannini', 'tannico', 'tannica', 'tannici', 'tanniche'],
    'è quello che ti asciuga la bocca, come un tè forte; un vino tannico ne ha tanto.'),
  voce('strutturato', 'Strutturato', agg('strutturat'), 'pieno e deciso: il contrario di un vino leggero come l’acqua.'),
  voce('morbido', 'Morbido', agg('morbid', 'morbidezza'), 'liscio in bocca: non punge e non asciuga.'),
  voce('corposo', 'Corposo', agg('corpos'), 'denso e pieno in bocca, come il latte intero rispetto all’acqua.'),
  voce('passito', 'Passito', agg('passit'), 'fatto con uva lasciata appassire, che diventa più dolce e concentrata.'),
  voce('amarognolo', 'Amarognolo', agg('amarognol'), 'appena amaro alla fine del sorso, come una mandorla.'),
  voce('rotondo', 'Rotondo', agg('rotond', 'rotondità'), 'equilibrato e liscio: nessun sapore spunta sugli altri.'),
  // Solo "secco": "albicocca secca" e "dolci secchi" sono cibo. "Asciutto" no: nelle barre è il tannino.
  voce('secco', 'Secco', ['secco'], 'per niente dolce: dopo il sorso la bocca resta pulita.'),
  voce('aromatico', 'Aromatico', ['aromatico', 'aromatica', 'aromatici', 'aromatiche'],
    'molto profumato: senti l’uva, i fiori o le spezie appena avvicini il naso.'),
  voce('affinamento', 'Affinamento', ['affinamento', ...agg('affinat')],
    'il tempo in cui il vino riposa in botte o in bottiglia prima di essere venduto.'),
]);

const PER_FORMA = new Map(GLOSSARIO.flatMap((v) => v.forme.map((f) => [f, v])));
// Parola intera. Le "erbe aromatiche" sono erbe da cucina: lì la parola non va spiegata.
const RE = new RegExp(`(?<![\\p{L}\\p{N}])(?<!erbe )(?:${[...PER_FORMA.keys()].join('|')})(?![\\p{L}\\p{N}])`, 'giu');

/** Il testo a pezzi: stringhe e, per le parole del glossario (la prima volta), { testo, voce }. */
export function spezza(testo) {
  const t = String(testo ?? '');
  const pezzi = [];
  const viste = new Set();
  let da = 0;
  for (const m of t.matchAll(RE)) {
    const v = PER_FORMA.get(m[0].toLowerCase());
    if (viste.has(v)) continue;
    viste.add(v);
    if (m.index > da) pezzi.push(t.slice(da, m.index));
    pezzi.push({ testo: m[0], voce: v });
    da = m.index + m[0].length;
  }
  if (da < t.length) pezzi.push(t.slice(da));
  return pezzi;
}
