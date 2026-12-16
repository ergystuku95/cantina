// Un codice che il catalogo non ha si chiede a Open Food Facts, in diretta.
import { decodificaEntita, eVino, voceDaProdotto } from './catalogo.js';
import { forme } from './codici.js';

const INDIRIZZO = 'https://world.openfoodfacts.org/api/v2/product/';
const CAMPI = ['code', 'product_name', 'product_name_it', 'generic_name', 'generic_name_it', 'brands', 'quantity', 'categories_tags',
  'nutriments', 'image_front_small_url', 'image_small_url'].join(',');
const TEMPO_MS = 10_000;

/** `tipo`: 'senza-rete' (il telefono non raggiunge il sito) o 'non-risponde' (il sito c'è ma non dà una risposta buona). */
export class ErroreRete extends Error {
  constructor(tipo, causa) {
    super(tipo, { cause: causa });
    this.name = 'ErroreRete';
    this.tipo = tipo;
  }
}

// Il prodotto, o null se non c'è.
async function chiedi(codice, fetch, signal) {
  const r = await fetch(`${INDIRIZZO}${codice}?fields=${CAMPI}`, { signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (r.status === 429 || r.status >= 500) throw new ErroreRete('non-risponde');
  const corpo = await r.json();
  if (corpo?.status === 0) return null;
  if (corpo?.status === 1 && corpo.product) return corpo.product;
  throw new ErroreRete('non-risponde');
}

/**
 * { esito: 'vino', voce } | { esito: 'non-vino', nome } | { esito: 'non-trovato', incompleto? }; senza risposta lancia ErroreRete.
 * `incompleto`: su Open Food Facts c'è, ma senza il nome o senza dire che prodotto è. `ctx`: indici e mappa di creaContesto.
 */
export async function cercaCodice(codice, { fetch = globalThis.fetch, ctx, segnale, tempoMs = TEMPO_MS } = {}) {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(codice)) return { esito: 'non-trovato' };
  segnale?.throwIfAborted();
  const interruttore = new AbortController();
  const esci = () => interruttore.abort(segnale.reason);
  segnale?.addEventListener('abort', esci, { once: true });
  const orologio = setTimeout(() => interruttore.abort(new DOMException('Troppo lento', 'TimeoutError')), tempoMs);
  let prodotto = null;
  try {
    for (const f of forme(codice)) {
      prodotto = await chiedi(f, fetch, interruttore.signal);
      if (prodotto) break;
    }
  } catch (e) {
    segnale?.throwIfAborted();
    if (e instanceof ErroreRete) throw e;
    // TypeError è la rete che manca. Un JSON illeggibile o un'attesa troppo lunga no, a meno che il telefono dica di essere isolato.
    throw new ErroreRete(e instanceof TypeError || globalThis.navigator?.onLine === false ? 'senza-rete' : 'non-risponde', e);
  } finally {
    clearTimeout(orologio);
    segnale?.removeEventListener('abort', esci);
  }
  if (!prodotto) return { esito: 'non-trovato' };
  const incompleto = { esito: 'non-trovato', incompleto: true };
  if (!prodotto.categories_tags?.length) return incompleto;
  if (!eVino(prodotto)) {
    return { esito: 'non-vino', nome: decodificaEntita(prodotto.product_name_it || prodotto.product_name || '').trim() || null };
  }
  const voce = voceDaProdotto({ ...prodotto, code: forme(codice)[0] }, ctx);
  return voce ? { esito: 'vino', voce } : incompleto;
}
