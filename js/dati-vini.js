// I dati pubblici dell'app (cartella dati/), con le mappe e gli indici per usarli.
import { creaContesto } from './catalogo.js';

/** Dai quattro file ai Dati: { denominazioni, vitigni, catalogo, meta, mappaDen, mappaVit, perCodice, indiceDen, indiceVit }. */
export function componiDati({ denominazioni, vitigni, catalogo, meta }) {
  return {
    denominazioni, vitigni, catalogo, meta,
    ...creaContesto(denominazioni, vitigni),
    mappaVit: new Map(vitigni.map((v) => [v.id, v])),
    perCodice: new Map(catalogo.map((v) => [v.codice, v])),
  };
}

export async function caricaDati({ fetch = globalThis.fetch } = {}) {
  const leggi = async (nome) => {
    const r = await fetch(`dati/${nome}.json`);
    if (!r.ok) throw new Error(`dati/${nome}.json: risposta ${r.status}`);
    return [nome, await r.json()];
  };
  return componiDati(Object.fromEntries(await Promise.all(['denominazioni', 'vitigni', 'catalogo', 'meta'].map(leggi))));
}
