// Da prodotto Open Food Facts a voce del catalogo. Pura: browser e Node.
import { normalizza } from './testo.js';
import { creaIndice, collegaDenominazione, collegaVitigno, fuoriZona, tipologiaDa } from './collega.js';

const RE_CODICE = /^(\d{8}|\d{12}|\d{13})$/;

/** Indici e mappe per `voceDaProdotto`, uguali per il browser e per lo script. */
export function creaContesto(denominazioni, vitigni) {
  return {
    indiceDen: creaIndice(denominazioni),
    indiceVit: creaIndice(vitigni),
    mappaDen: new Map(denominazioni.map((d) => [d.id, d])),
    mappaVit: new Map(vitigni.map((v) => [v.id, v])),
  };
}

// en:beers non c'è: OFF la mette anche su vini veri (Spätburgunder). Categorie e parole che escludono un prodotto anche se OFF lo mette tra i vini.
const CATEGORIE_NON_VINO = new Set([
  'en:herbal-teas', 'en:teas', 'en:hot-beverages', 'en:condiments', 'en:sodas', 'en:soft-drinks',
  'en:chocolates', 'en:vinegars', 'en:waters', 'en:fruit-juices', 'en:juices-and-nectars',
  'en:soups', 'en:cheeses', 'en:sweet-snacks', 'en:liqueurs', 'en:artisanal-spirits',
]);
const PAROLE_NON_VINO = ['infuso', 'infusi', 'tisana', 'tisane', 'marinata', 'pepsi', 'chocolate', 'cioccolato', 'aceto', 'birra'];

export function eVino(p) {
  const cat = p?.categories_tags;
  if (!Array.isArray(cat) || !cat.includes('en:wines')) return false;
  if (cat.some((c) => CATEGORIE_NON_VINO.has(c))) return false;
  const parole = normalizza(`${p.product_name_it ?? ''} ${p.product_name ?? ''}`).split(' ');
  return !parole.some((w) => PAROLE_NON_VINO.includes(w));
}

const ENTITA = { quot: '"', amp: '&', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
/** Decodifica le entità HTML una sola volta; il risultato è testo semplice. */
export function decodificaEntita(s) {
  return String(s).replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z]+));/g, (m, dec, hex, nome) => {
    if (nome) return ENTITA[nome.toLowerCase()] ?? m;
    const n = dec ? Number(dec) : parseInt(hex, 16);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}

const testo = (v) => (typeof v === 'string' ? decodificaEntita(v).trim() : '');

function gradiDa(n) {
  for (const k of ['alcohol', 'alcohol_100g', 'alcohol_value']) {
    const x = Number(n?.[k]);
    if (n?.[k] !== null && n?.[k] !== '' && Number.isFinite(x) && x > 0 && x < 25) return x;
  }
  return null;
}

// "Secco" non è Prosecco, ma su Open Food Facts finisce lì: quella categoria vale se lo dice anche l'etichetta, pure scritto male (Proseco).
const DICE_PROSECCO = /\b(pro[cs]+e[cs]+o|cartizze|valdobb?iadene)\b/;

export function voceDaProdotto(p, ctx) {
  const codice = String(p?.code ?? '');
  if (!RE_CODICE.test(codice)) return null;
  const nome = testo(p.product_name_it) || testo(p.product_name);
  if (!nome) return null;
  const generico = testo(p.generic_name_it) || testo(p.generic_name);
  const t = `${nome} ${generico}`.trim();
  const prosecco = DICE_PROSECCO.test(normalizza(`${t} ${p.brands ?? ''}`));
  const categorie = (p.categories_tags || []).filter((c) => prosecco || !/:prosecco$/i.test(c));

  const d = collegaDenominazione(t, categorie, ctx.indiceDen, ctx.indiceVit, ctx.mappaDen);
  const den = d ? ctx.mappaDen.get(d.id) : null;
  const v = collegaVitigno(t, den, d, ctx.indiceVit);
  const uva = v ? ctx.mappaVit.get(v.id) : null;
  const uvaNelNome = !!v && ctx.indiceVit.some((e) => e.id === v.id && ` ${normalizza(t)} `.includes(` ${e.frase} `));
  const tipologia = tipologiaDa(categorie, t, den, uvaNelNome ? uva : null);
  // L'uva della zona vale solo se è del colore del vino: l'Etna bianco non è di Nerello.
  const altroColore = ['bianco', 'rosso'].includes(tipologia) && tipologia !== uva?.colore;
  const foto = [p.image_front_small_url, p.image_small_url].find((u) => typeof u === 'string' && u.startsWith('https'));
  return {
    codice,
    nome,
    marca: testo(String(p.brands ?? '').split(',')[0]) || null,
    formato: testo(p.quantity) || null,
    gradi: gradiDa(p.nutriments),
    tipologia,
    den: d ? { id: d.id, sicurezza: fuoriZona(t, den) ? 'probabile' : d.sicurezza } : null,
    vit: v && (uvaNelNome || !altroColore) ? { id: v.id, sicurezza: v.sicurezza } : null,
    foto: foto ?? null,
  };
}
