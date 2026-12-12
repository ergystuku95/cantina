// Scarica da Open Food Facts i vini venduti in Italia e scrive dati/catalogo.json e dati/meta.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { creaContesto, voceDaProdotto, eVino } from '../js/catalogo.js';

export const USER_AGENT = 'Cantina/1.0 (+https://github.com/UTENTE/cantina)'; // TODO(utente): sostituire UTENTE con il nome GitHub

const BASE = 'https://search.openfoodfacts.org/search';
const CAMPI = 'code,product_name,product_name_it,generic_name,generic_name_it,brands,quantity,categories,image_front_small_url,image_small_url,nutriments';
const QUERY = '(categories:"en:wines" AND countries:"en:italy") OR categories:"en:wines-from-italy"';
const TENTATIVI_EXTRA = 4;
const PAUSA_ERRORE_MS = 30000;

// Marca da tag ("xx:franco-ledda") a testo ("Franco Ledda"); un testo normale resta com'è.
function marcaDaTag(tag) {
  const t = String(tag).replace(/^[a-z]{2,3}:/i, '').trim();
  if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t)) return t.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  return t;
}

/** Da un risultato di search-a-licious alla forma ProdottoOff che usa voceDaProdotto. */
export function daRicerca(hit) {
  const { categories, brands, ...resto } = hit ?? {};
  const p = { ...resto };
  if (categories !== undefined) p.categories_tags = categories;
  if (Array.isArray(brands)) {
    const m = brands.length ? marcaDaTag(brands[0]) : '';
    if (m) p.brands = m;
  } else if (brands !== undefined) p.brands = brands;
  return p;
}

export async function scaricaTutto({ fetch, attendi, pausaMs = 7000 }) {
  const prodotti = [];
  let prima = true;
  const chiedi = async (url) => {
    for (let t = 0; ; t++) {
      if (!prima) await attendi(t === 0 ? pausaMs : Math.max(PAUSA_ERRORE_MS, pausaMs));
      prima = false;
      try {
        const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (err) {
        if (t >= TENTATIVI_EXTRA) throw new Error(`Download fallito (${url}): ${err.message}`);
      }
    }
  };
  for (let pagina = 1; ; pagina++) {
    const url = `${BASE}?q=${encodeURIComponent(QUERY)}&page_size=100&page=${pagina}&fields=${CAMPI}`;
    const r = await chiedi(url);
    const lista = Array.isArray(r?.hits) ? r.hits : [];
    if (lista.length === 0) break;
    prodotti.push(...lista.map(daRicerca));
    if (pagina >= (Number(r.page_count) || 1)) break;
  }
  return prodotti;
}

export function costruisciCatalogo(prodotti, ctx) {
  const per = new Map();
  for (const p of prodotti) {
    if (!eVino(p)) continue;
    const v = voceDaProdotto(p, ctx);
    if (v && !per.has(v.codice)) per.set(v.codice, v);
  }
  return [...per.values()].sort((a, b) => (a.codice < b.codice ? -1 : a.codice > b.codice ? 1 : 0));
}

export function confronta(vecchio, nuovo) {
  const v = new Map(vecchio.map((x) => [x.codice, JSON.stringify(x)]));
  const n = new Map(nuovo.map((x) => [x.codice, JSON.stringify(x)]));
  let nuovi = 0, cambiati = 0, tolti = 0;
  for (const [c, s] of n) { if (!v.has(c)) nuovi++; else if (v.get(c) !== s) cambiati++; }
  for (const c of v.keys()) if (!n.has(c)) tolti++;
  return { nuovi, tolti, cambiati };
}

export function controllaRiduzione(vecchio, nuovo, soglia = 0.8) {
  if (nuovo.length < soglia * vecchio.length) {
    throw new Error(`Il nuovo catalogo ha ${nuovo.length} vini contro ${vecchio.length}: meno dell'${soglia * 100}%, non lo scrivo.`);
  }
}

export const serializza = (c) => `[\n${c.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`;
const oggiRoma = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());

export async function main({ cartella = resolve(dirname(fileURLToPath(import.meta.url)), '../dati'), fetchFn = globalThis.fetch, attendi = (ms) => new Promise((r) => setTimeout(r, ms)), pausaMs = 7000, oggi = oggiRoma() } = {}) {
  const leggi = (n) => JSON.parse(readFileSync(resolve(cartella, n), 'utf8'));
  const ctx = creaContesto(leggi('denominazioni.json'), leggi('vitigni.json'));
  const fileCat = resolve(cartella, 'catalogo.json');
  const fileMeta = resolve(cartella, 'meta.json');
  const vecchio = existsSync(fileCat) ? leggi('catalogo.json') : [];
  const metaVecchia = existsSync(fileMeta) ? leggi('meta.json') : null;

  const prodotti = await scaricaTutto({ fetch: fetchFn, attendi, pausaMs });
  const nuovo = costruisciCatalogo(prodotti, ctx);
  controllaRiduzione(vecchio, nuovo);
  if (nuovo.length === 0) throw new Error('Il catalogo scaricato è vuoto.');

  const testoNuovo = serializza(nuovo);
  const cambiato = !existsSync(fileCat) || readFileSync(fileCat, 'utf8') !== testoNuovo;
  const { nuovi, tolti } = confronta(vecchio, nuovo);
  let meta;
  if (cambiato) {
    writeFileSync(fileCat, testoNuovo);
    meta = { aggiornato: oggi, controllato: oggi, vini: nuovo.length, nuovi, tolti };
  } else {
    meta = { ...(metaVecchia ?? { aggiornato: oggi, vini: nuovo.length, nuovi: 0, tolti: 0 }), controllato: oggi };
  }
  writeFileSync(fileMeta, JSON.stringify(meta, null, 2) + '\n');
  console.log(`${nuovo.length} vini (${nuovi} nuovi, ${tolti} tolti, ${confronta(vecchio, nuovo).cambiati} cambiati)${cambiato ? '' : ': catalogo invariato'}`);
  return { meta, cambiato };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`Errore: ${err.message}`); process.exitCode = 1; });
}
