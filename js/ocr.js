// Legge il testo di un'etichetta con tesseract.js, tutto dentro il telefono: la foto non esce dall'app.
// Il motore pesa circa 6,5 MB e si scarica solo la prima volta che serve.
import { apriFoto, riduci } from './immagini.js';
import { ErroreRete } from './off.js';

const CARTELLA = 'vendor/tesseract/';
const LATO = 1600;
const FERMO_MS = 60_000;
/** Byte da scaricare, per la barra di avanzamento (lo controlla un test). */
export const PESO_MOTORE = 6_710_000;

// Il più piccolo programma che usa le istruzioni SIMD: se il telefono lo accetta, si può usare il core veloce.
const PROVA_SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

/** Le opzioni di tesseract.js. `base`: l'indirizzo della pagina, perché il sito sta in una sottocartella. */
export function opzioniOcr(base, simd) {
  const file = (nome) => new URL(CARTELLA + nome, base).href;
  return {
    workerPath: file('worker.min.js'),
    corePath: file(simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'), // il file, non la cartella
    langPath: file('').replace(/\/$/, ''),
    gzip: false, workerBlobURL: false, cacheMethod: 'none', // la copia la tiene già sw.js
  };
}

/** Scarica i file prima di usarli: così si vede a che punto è, si può annullare e si sa se manca la rete. Dopo sono già in cache. */
export async function scaricaMotore({ workerPath, corePath, langPath }, { segnale, avanza = () => {}, fetch = globalThis.fetch } = {}) {
  let arrivati = 0;
  const scarica = async (indirizzo) => {
    const r = await fetch(indirizzo, { signal: segnale });
    if (!r.ok) throw new ErroreRete('non-risponde');
    const lettore = r.body.getReader();
    for (let p = await lettore.read(); !p.done; p = await lettore.read()) {
      arrivati += p.value.length;
      avanza(Math.min(0.99, arrivati / PESO_MOTORE));
    }
  };
  try {
    await Promise.all([workerPath, corePath, `${langPath}/ita.traineddata`].map(scarica));
  } catch (e) {
    segnale?.throwIfAborted();
    throw e instanceof ErroreRete ? e : new ErroreRete('senza-rete', e);
  }
  avanza(1);
}

async function prepara(file) {
  const { immagine, chiudi } = await apriFoto(file);
  try { return riduci(immagine, LATO); } finally { chiudi(); }
}

async function crea(opzioni) {
  const m = await import('../vendor/tesseract/tesseract.esm.min.js');
  return (m.default ?? m).createWorker('ita', 1, opzioni); // 1 = solo la rete neurale (LSTM), l'unica che c'è in vendor/
}

const comeErrore = (e) => (e instanceof Error ? e : new Error(String(e ?? 'lettura non riuscita')));

/**
 * Il testo della foto. `avanza({ fase: 'scarico' | 'lettura', quanto })`, con `quanto` da 0 a 1 su tutto il lavoro.
 * Lancia ErroreRete se il motore non si scarica. Gli ultimi campi servono ai test.
 */
export async function leggiTesto(file, { segnale, avanza = () => {}, ...finti } = {}) {
  const usa = { prepara, scarica: scaricaMotore, crea, fermoMs: FERMO_MS, ...finti };
  const opzioni = usa.opzioni ?? opzioniOcr(document.baseURI, WebAssembly.validate(PROVA_SIMD));
  const tela = await usa.prepara(file);
  segnale?.throwIfAborted();
  await usa.scarica(opzioni, { segnale, avanza: (x) => avanza({ fase: 'scarico', quanto: x / 2 }) });
  segnale?.throwIfAborted();

  return new Promise((ok, ko) => {
    let lavoratore = null;
    let finito = false;
    let guardia;
    const chiudi = (esito, valore) => {
      if (finito) return;
      finito = true;
      clearTimeout(guardia);
      segnale?.removeEventListener('abort', annulla);
      lavoratore?.terminate();
      esito(valore);
    };
    const annulla = () => chiudi(ko, segnale.reason);
    // tesseract.js in certi guasti non finisce mai: se per un po' non dice niente, si smette.
    const vivo = () => {
      clearTimeout(guardia);
      if (!finito) guardia = setTimeout(() => chiudi(ko, new Error('La lettura si è fermata')), usa.fermoMs);
    };
    segnale?.addEventListener('abort', annulla, { once: true });
    vivo();
    usa.crea({
      ...opzioni,
      logger: ({ status, progress }) => {
        vivo();
        if (status === 'recognizing text' && !finito) avanza({ fase: 'lettura', quanto: 0.5 + progress / 2 });
      },
      errorHandler: (e) => chiudi(ko, comeErrore(e)),
    }).then(async (w) => {
      lavoratore = w;
      if (finito) { w.terminate(); return; }
      const { data } = await w.recognize(tela, { rotateAuto: true }); // raddrizza le foto un po' storte
      chiudi(ok, data.text);
    }).catch((e) => chiudi(ko, comeErrore(e)));
  });
}
