// Collega un nome di prodotto a denominazione, vitigno e tipologia. Pura: browser e Node.
import { normalizza } from './testo.js';

/**
 * Indice di frasi normalizzate: nome (esatta) e varianti, dalla più lunga;
 * a parità di lunghezza prima le esatte.
 */
export function creaIndice(voci) {
  const out = [];
  for (const v of voci) {
    const nome = normalizza(v.nome);
    if (nome) out.push({ id: v.id, frase: nome, esatta: true });
    for (const x of v.varianti ?? []) {
      const f = normalizza(x);
      if (f) out.push({ id: v.id, frase: f, esatta: false });
    }
  }
  return out.sort((a, b) => b.frase.length - a.frase.length || (b.esatta - a.esatta));
}

// Prima occorrenza della frase come parole intere; `escludi` = [da, a) da ignorare.
function trovaFrase(testo, frase, escludi, dentro = null) {
  let da = testo.indexOf(frase);
  while (da !== -1) {
    const a = da + frase.length;
    const bordoSx = da === 0 || testo[da - 1] === ' ';
    const bordoDx = a === testo.length || testo[a] === ' ';
    const fuori = !escludi || a <= escludi[0] || da >= escludi[1];
    const interno = !dentro || (da >= dentro[0] && a <= dentro[1]);
    if (bordoSx && bordoDx && fuori && interno) return { da, a };
    da = testo.indexOf(frase, da + 1);
  }
  return null;
}

function cercaNelTesto(testo, indice, escludi, dentro = null) {
  for (const e of indice) {
    const p = trovaFrase(testo, e.frase, escludi, dentro);
    if (p) return { id: e.id, sicurezza: e.esatta ? 'certo' : 'probabile', ...p };
  }
  return null;
}

// Tutte le occorrenze della frase come parole intere.
function occorrenze(testo, frase) {
  const out = [];
  let da = testo.indexOf(frase);
  while (da !== -1) {
    const a = da + frase.length;
    if ((da === 0 || testo[da - 1] === ' ') && (a === testo.length || testo[a] === ' ')) out.push({ da, a });
    da = testo.indexOf(frase, da + 1);
  }
  return out;
}

/**
 * Una denominazione dentro il nome di un'uva più lunga non conta ("Nero d'Avola" non è Avola),
 * a meno che quell'uva sia tra i vitigni della denominazione ("Prosecco bianco" resta Prosecco).
 * `indiceVit` e `mappaDen` sono facoltativi: senza, vale la regola semplice.
 */
export function collegaDenominazione(testo, categorie, indice, indiceVit = null, mappaDen = null) {
  const t = normalizza(testo);
  const uve = [];
  if (indiceVit) for (const e of indiceVit) for (const o of occorrenze(t, e.frase)) uve.push({ id: e.id, ...o });
  const valida = (id, o) => {
    const propri = mappaDen?.get(id)?.vitigni ?? [];
    return !uve.some((u) => u.da <= o.da && u.a >= o.a && u.a - u.da > o.a - o.da && !propri.includes(u.id));
  };
  const occValide = (e) => occorrenze(t, e.frase).filter((o) => valida(e.id, o));
  for (const e of indice) {
    const [o] = occValide(e);
    if (!o) continue;
    // certo se il nome esatto della stessa denominazione compare nel testo
    const esatto = indice.some((x) => x.esatta && x.id === e.id && occValide(x).length > 0);
    return { id: e.id, sicurezza: esatto ? 'certo' : 'probabile', ...o };
  }
  for (const tag of categorie ?? []) {
    const i = String(tag).indexOf(':');
    if (i < 0) continue;
    const parte = normalizza(tag.slice(i + 1)).replace(/ /g, '-');
    if (!parte) continue;
    const e = indice.find((x) => x.esatta && (x.id === parte || x.frase.replace(/ /g, '-') === parte));
    if (e && !(occorrenze(t, e.frase).length > 0 && occValide(e).length === 0)) {
      return { id: e.id, sicurezza: 'probabile', da: null, a: null };
    }
  }
  return null;
}

export function collegaVitigno(testo, den, trovataDen, indiceVit) {
  const t = normalizza(testo);
  const escludi = trovataDen && trovataDen.da != null ? [trovataDen.da, trovataDen.a] : null;
  const r = cercaNelTesto(t, indiceVit, escludi);
  if (r) return { id: r.id, sicurezza: r.sicurezza };
  if (escludi) {
    const i = cercaNelTesto(t, indiceVit, null, escludi);
    if (i && den?.vitigni?.includes(i.id)) {
      const certo = i.sicurezza === 'certo' && trovataDen.sicurezza === 'certo';
      return { id: i.id, sicurezza: certo ? 'certo' : 'probabile' };
    }
  }
  if (den?.vitignoPrincipale && trovataDen) {
    return { id: den.vitignoPrincipale, sicurezza: trovataDen.sicurezza };
  }
  return null;
}

/** L'uva del collegamento `vit`, se è scritta nel nome; se no null: viene dalla zona. */
export const uvaNelNome = (testo, vit, { indiceVit, mappaVit }) => (
  vit && indiceVit.some((e) => e.id === vit.id && ` ${normalizza(testo)} `.includes(` ${e.frase} `)) ? mappaVit.get(vit.id) : null);

/** `vit`, o null se quell'uva viene solo dalla zona ed è dell'altro colore: l'Etna bianco non è di Nerello. */
export function uvaDelVino(testo, vit, tipologia, dati) {
  const altroColore = ['bianco', 'rosso'].includes(tipologia) && tipologia !== dati.mappaVit.get(vit?.id)?.colore;
  return vit && (!altroColore || uvaNelNome(testo, vit, dati)) ? vit : null;
}

// Dal più specifico al più generico: se ne valgono due, conta la prima.
const CATEGORIE = [
  ['dolce', ['en:sweet-wines', 'en:dessert-wines']],
  ['spumante', ['en:sparkling-wines']],
  ['rosato', ['en:rose-wines']],
  ['bianco', ['en:white-wines']],
  ['rosso', ['en:red-wines']],
];
// "dolce", "recioto" e "rose" hanno regole loro, in `dette`. Gli errori di scrittura sono di bottiglie vere.
const PAROLE = [
  ['dolce', ['passito', 'vendemmia tardiva', 'vin santo', 'moscato d asti', 'moscato di asti', 'muscato d asti', 'miscato d asti', 'moscato dasti']],
  ['spumante', ['spumante', 'brut', 'frizzante', 'frizzantino', 'prosecco', 'metodo classico', 'extra dry']],
  ['rosato', ['rosato', 'cerasuolo', 'chiaretto']],
  ['bianco', ['bianco']],
  ['rosso', ['rosso']],
];
// Il femminile di solito è il nome della cantina o della vigna ("Vipra Rossa"), e così le parole straniere ("White Label"): contano solo se non
// c'è altro, e se l'uva e la zona non dicono il contrario. "wei" è "weiß" normalizzato. "Cava" manca apposta: da noi è un posto.
const DEBOLI = [
  ['dolce', ['sweet']],
  ['spumante', ['champagne', 'cremant', 'sparkling']],
  ['bianco', ['bianca', 'white', 'blanc', 'weiss', 'weisswein', 'wei', 'wei wein']],
  ['rosso', ['rossa', 'red', 'rouge', 'rojo', 'tinto', 'rotwein']],
];
const COLORI = ['rosato', 'bianco', 'rosso'];
// Posti e modi di dire: lì dentro le parole non dicono la tipologia. Il Cerasuolo di Vittoria è un rosso, Bianco è un paese, un blanc de blancs
// di solito è uno spumante.
const MODI_DI_DIRE = ['cerasuolo di vittoria', 'greco di bianco', 'dolce vita', 'blanc de blanc', 'blanc de blancs', 'blanc de noir', 'blanc de noirs'];
// Con un'uva rossa nel nome non dicono bianco: un White Zinfandel di solito è un rosato. "Weisswein" sì: vuol dire vino bianco.
const BIANCO_PER_MODO_DI_DIRE = ['white', 'blanc', 'weiss', 'wei'];
// Davanti a "rose" fanno un nome: "Vigna delle Rose", "Le Rose".
const ARTICOLI = new Set(('il lo la le i gli l un una di del dello della dei degli delle d da dal dalla dai dagli dalle a al alla ai alle in nel nella nelle '
  + 'con su sul sulla sulle per tra fra e the of de du des les').split(' '));
// "Rosso dolce" è un vino dolce, "Dolce Stil Novo Rosso" no.
const PRIMA_DI_DOLCE = ['bianco', 'rosso', 'vino', 'spumante', 'frizzante'];
const ROSE_CON_ACCENTO = /(^|[^\p{L}])ros[éèê](?!\p{L})/iu;

/** Le parole del nome, e `dice(frase)`. I modi di dire sono tolti. */
function leggiNome(testo) {
  const t = MODI_DI_DIRE.reduce((s, m) => s.replaceAll(` ${m} `, ' | '), ` ${normalizza(testo)} `);
  return { parole: t.trim().split(' '), dice: (p) => t.includes(` ${p} `) };
}

/** La zona fa soprattutto spumanti o dolci: la sua prima tipologia è la più comune. */
export const zonaMossa = (den) => ['spumante', 'dolce'].includes(den?.tipologie[0]);

// In quelle zone il colore non dice che il vino è fermo: un Asti "bianco" è uno spumante, un Franciacorta rosé anche. Vale solo se la zona
// quel vino lo fa; e "bianco" solo se lo dice il nome di una zona di dolci ("Pantelleria Bianco").
const diceFermo = (colore, den, nelNome) => !zonaMossa(den)
  || (den.tipologie.includes(colore) && (colore !== 'bianco' || (nelNome && den.tipologie[0] === 'dolce')));

// Le tipologie che il nome dice in modo chiaro.
function dette(testo, den) {
  const { parole, dice } = leggiNome(testo);
  const tipi = new Set(PAROLE.filter(([, lista]) => lista.some(dice)).map(([tip]) => tip));
  const colore = tipi.has('bianco') || tipi.has('rosso');
  const rose = !colore && parole.some((p, i) => p === 'rose' && !ARTICOLI.has(parole[i - 1]));
  if (rose || ROSE_CON_ACCENTO.test(String(testo ?? '').normalize('NFC'))) tipi.add('rosato');
  const secco = dice('secco') || dice('secca');
  if (!secco && parole.some((p, i) => p === 'dolce' && (!colore || PRIMA_DI_DOLCE.includes(parole[i - 1])))) tipi.add('dolce');
  if ((dice('recioto') || dice('reciotto')) && !tipi.has('spumante')) tipi.add('dolce');
  const tuttiEDue = tipi.has('bianco') && tipi.has('rosso'); // allora non dice quale
  for (const c of COLORI) if (!diceFermo(c, den, true) || (tuttiEDue && c !== 'rosato')) tipi.delete(c);
  if (dice('tranquillo')) {
    tipi.delete('spumante');
    if (dice('prosecco') || (zonaMossa(den) && den.tipologie.includes('bianco'))) tipi.add('bianco');
  }
  return tipi;
}

/** Da un'uva bianca non si fa un rosso. Da una rossa un bianco sì: il Pinot nero in bianco. */
export const impossibile = (tipologia, uva) => tipologia === 'rosso' && uva?.colore === 'bianco';

const rossaNelNome = (dice, uva) => uva?.colore === 'rosso' && [uva.nome, ...(uva.varianti ?? [])].some((n) => n && dice(normalizza(n)));

/** White, blanc o weiss accanto a un'uva rossa del nome: può essere un bianco o un rosato, il colore dell'uva non lo dice. */
export function biancoDiUvaRossa(testo, uva) {
  const { dice } = leggiNome(testo);
  return rossaNelNome(dice, uva) && BIANCO_PER_MODO_DI_DIRE.some(dice);
}

/** La categoria di Open Food Facts di una tipologia. */
export const categoriaDi = (tipologia) => CATEGORIE.find(([tip]) => tip === tipologia)[1][0];

/**
 * La tipologia dalle categorie di Open Food Facts e dal nome, o null. Tra i colori vale quello del nome; se no la più specifica: un
 * "Lambrusco rosso" tra gli spumanti è uno spumante. `den` e `uva`: le voci della denominazione e dell'uva, se ci sono.
 */
export function tipologiaDa(categorie, testo, den = null, uva = null) {
  const tag = (categorie ?? []).map((c) => String(c).toLowerCase());
  const { dice } = leggiNome(testo);
  const nome = dette(testo, den);
  const colore = COLORI.some((c) => nome.has(c));
  const vale = (tip) => (COLORI.includes(tip) ? !colore && !impossibile(tip, uva) && diceFermo(tip, den, false) : !(tip === 'spumante' && dice('tranquillo')));
  const rossa = rossaNelNome(dice, uva);
  const diceDebole = (p) => dice(p) && !(rossa && BIANCO_PER_MODO_DI_DIRE.includes(p));
  const trovata = CATEGORIE.find(([tip, lista]) => nome.has(tip) || (vale(tip) && lista.some((c) => tag.includes(c))))
    ?? DEBOLI.find(([tip, lista]) => lista.some(diceDebole) && !impossibile(tip, uva) && diceFermo(tip, den, true) && (!den || den.tipologie.includes(tip)));
  return trovata?.[0] ?? null;
}

/**
 * Il nome dice un vino che la zona non fa ("Chianti Spumante"): la bottiglia c'è, è la zona che può essere un'altra. Il frizzante non
 * conta: nei dati non è una tipologia, e un Gutturnio frizzante è un Gutturnio.
 */
export function fuoriZona(testo, den) {
  if (!den) return false;
  const fermo = String(testo ?? '').replace(/frizzantin[oi]|frizzant[ei]/gi, ' ');
  return [...dette(fermo, den)].some((tip) => !den.tipologie.includes(tip));
}
