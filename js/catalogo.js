// Da prodotto Open Food Facts a voce del catalogo. Pura: browser e Node.
import { creaIndice, collegaDenominazione, collegaVitigno, tipologiaDa } from './collega.js';

const RE_CODICE = /^(\d{8}|\d{12}|\d{13})$/;

/** Indici e mappa per `voceDaProdotto`, uguali per il browser e per lo script. */
export function creaContesto(denominazioni, vitigni) {
  return {
    indiceDen: creaIndice(denominazioni),
    indiceVit: creaIndice(vitigni),
    mappaDen: new Map(denominazioni.map((d) => [d.id, d])),
  };
}

export function eVino(p) {
  return Array.isArray(p?.categories_tags) && p.categories_tags.includes('en:wines');
}

const testo = (v) => (typeof v === 'string' ? v.trim() : '');

function gradiDa(n) {
  for (const k of ['alcohol', 'alcohol_100g', 'alcohol_value']) {
    const x = Number(n?.[k]);
    if (n?.[k] !== null && n?.[k] !== '' && Number.isFinite(x) && x > 0 && x < 25) return x;
  }
  return null;
}

export function voceDaProdotto(p, ctx) {
  const codice = String(p?.code ?? '');
  if (!RE_CODICE.test(codice)) return null;
  const nome = testo(p.product_name_it) || testo(p.product_name);
  if (!nome) return null;
  const categorie = p.categories_tags || [];
  const generico = testo(p.generic_name_it) || testo(p.generic_name);
  const t = `${nome} ${generico}`.trim();

  const d = collegaDenominazione(t, categorie, ctx.indiceDen);
  const den = d ? ctx.mappaDen.get(d.id) : null;
  const v = collegaVitigno(t, den, d, ctx.indiceVit);
  const foto = [p.image_front_small_url, p.image_small_url].find((u) => typeof u === 'string' && u.startsWith('https'));
  return {
    codice,
    nome,
    marca: testo(String(p.brands ?? '').split(',')[0]) || null,
    formato: testo(p.quantity) || null,
    gradi: gradiDa(p.nutriments),
    tipologia: tipologiaDa(categorie, t),
    den: d ? { id: d.id, sicurezza: d.sicurezza } : null,
    vit: v ? { id: v.id, sicurezza: v.sicurezza } : null,
    foto: foto ?? null,
  };
}
