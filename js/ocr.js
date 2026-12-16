// Legge il testo di un'etichetta con tesseract.js, tutto dentro il telefono: la foto non esce dall'app.
// Il motore pesa circa 6,5 MB e si scarica solo la prima volta che serve.
import { apriFoto, riduci } from './immagini.js';
import { comeErroreRete, ErroreRete } from './off.js';

const CARTELLA = 'vendor/tesseract/';
const MODULO = 'tesseract.esm.min.js';
const LATO = 1600;
const FERMO_MS = 60_000; // la lettura
const RETE_FERMA_MS = 20_000; // lo scaricamento
/** Byte da scaricare, per la barra di avanzamento (lo controlla un test). */
export const PESO_MOTORE = 6_775_000;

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

const fileMotore = ({ workerPath, corePath, langPath }) => [`${langPath}/${MODULO}`, workerPath, corePath, `${langPath}/ita.traineddata`];

/** Vero se il motore è già tutto nel telefono (nella cache di sw.js). */
export async function giaScaricato(opzioni, caches = globalThis.caches) {
  try {
    return (await Promise.all(fileMotore(opzioni).map((f) => caches.match(f)))).every(Boolean);
  } catch {
    return false;
  }
}

/**
 * Scarica i file prima di usarli: così si vede a che punto è, si può annullare e si sa se manca la rete. Dopo sono già in cache.
 * Se non arriva niente per `fermoMs` smette. Lancia ErroreRete.
 */
export async function scaricaMotore(opzioni, { segnale, avanza = () => {}, fetch = globalThis.fetch, fermoMs = RETE_FERMA_MS } = {}) {
  segnale?.throwIfAborted();
  const interruttore = new AbortController();
  const esci = () => interruttore.abort(segnale.reason);
  segnale?.addEventListener('abort', esci, { once: true });
  let fermo = false;
  let orologio;
  const vivo = () => { clearTimeout(orologio); orologio = setTimeout(() => { fermo = true; interruttore.abort(); }, fermoMs); };
  let arrivati = 0;
  const scarica = async (indirizzo) => {
    const r = await fetch(indirizzo, { signal: interruttore.signal });
    if (!r.ok) throw new ErroreRete('non-risponde');
    const lettore = r.body.getReader();
    for (let p = await lettore.read(); !p.done; p = await lettore.read()) {
      vivo();
      arrivati += p.value.length;
      avanza(Math.min(0.99, arrivati / PESO_MOTORE));
    }
  };
  vivo();
  try {
    await Promise.all(fileMotore(opzioni).map(scarica));
  } catch (e) {
    segnale?.throwIfAborted();
    throw fermo ? new ErroreRete('non-risponde', e) : comeErroreRete(e);
  } finally {
    clearTimeout(orologio);
    segnale?.removeEventListener('abort', esci);
    interruttore.abort(); // se uno è fallito, gli altri non servono più
  }
  avanza(1);
}

async function prepara(file) {
  const { immagine, chiudi } = await apriFoto(file);
  try { return riduci(immagine, LATO); } finally { chiudi(); }
}

// createWorker consegna il Worker solo quando è tutto pronto, e se la lingua non si carica mai: lo si prende mentre nasce.
// Nasce subito, dentro la chiamata, quindi il Worker della pagina si cambia solo per quell'istante.
function conWorker(alNascere, fai) {
  const Vero = globalThis.Worker;
  globalThis.Worker = class extends Vero { constructor(...a) { super(...a); alNascere(this); } };
  try { return fai(); } finally { globalThis.Worker = Vero; }
}

let falliti = 0;
/** Il lavoratore di tesseract.js; `alNascere(worker)` riceve quello del browser, per poterlo chiudere in ogni caso. */
export async function creaLavoratore(opzioni, alNascere, importa = (indirizzo) => import(indirizzo)) {
  let m;
  try {
    // Un import fallito il browser può ricordarselo finché la pagina è aperta: per riprovare serve un indirizzo diverso.
    m = await importa(`../${CARTELLA}${MODULO}${falliti ? `?prova=${falliti}` : ''}`);
  } catch (e) {
    falliti++;
    throw comeErroreRete(e);
  }
  // 1 = solo la rete neurale (LSTM), l'unica che c'è in vendor/
  const avvia = () => (m.default ?? m).createWorker('ita', 1, opzioni);
  return globalThis.Worker ? conWorker(alNascere, avvia) : avvia();
}

const comeErrore = (e) => (e instanceof Error ? e : new Error(String(e ?? 'lettura non riuscita')));
// Se la copia non si è salvata, il motore che parte riscarica i file: la rete può mancare anche qui. tesseract.js lo dice solo a parole,
// o con niente se non si carica il worker.
const guastoAvvio = (e) => (e === undefined || /fetch|load failed|network|importScripts/i.test(String(e?.message ?? e))
  ? comeErroreRete(new TypeError(String(e))) : comeErrore(e));

/**
 * Il testo della foto. `avanza({ fase: 'scarico' | 'lettura', quanto })`, con `quanto` da 0 a 1 su tutto il lavoro; 'scarico' solo
 * se i file vengono davvero dalla rete. Lancia ErroreRete se il motore non si scarica. Gli ultimi campi servono ai test.
 */
export async function leggiTesto(file, { segnale, avanza = () => {}, ...finti } = {}) {
  const usa = { prepara, giaScaricato, scarica: scaricaMotore, crea: creaLavoratore, fermoMs: FERMO_MS, ...finti };
  const opzioni = usa.opzioni ?? opzioniOcr(document.baseURI, WebAssembly.validate(PROVA_SIMD));
  const tela = await usa.prepara(file);
  try {
    segnale?.throwIfAborted();
    const fase = await usa.giaScaricato(opzioni) ? 'lettura' : 'scarico';
    // Finito lo scaricamento è già 'lettura': il motore che si avvia non sta più scaricando.
    await usa.scarica(opzioni, { segnale, avanza: (x) => avanza({ fase: x < 1 ? fase : 'lettura', quanto: x / 2 }) });
    segnale?.throwIfAborted();
    return await riconosci(tela, opzioni, { segnale, avanza, ...usa });
  } finally {
    tela.width = tela.height = 0; // su iPhone la memoria dei canvas è poca
  }
}

function riconosci(tela, opzioni, { segnale, avanza, crea, fermoMs }) {
  return new Promise((ok, ko) => {
    let nato = null; // il Worker del browser
    let lavoratore = null; // quello di tesseract.js, quando è pronto
    let finito = false;
    let guardia;
    const chiudi = (esito, valore) => {
      if (finito) return;
      finito = true;
      clearTimeout(guardia);
      segnale?.removeEventListener('abort', annulla);
      (lavoratore ?? nato)?.terminate();
      esito(valore);
    };
    const annulla = () => chiudi(ko, segnale.reason);
    const guasto = (e) => chiudi(ko, lavoratore ? comeErrore(e) : guastoAvvio(e));
    // tesseract.js in certi guasti non finisce mai: se per un po' non dice niente, si smette.
    const vivo = () => {
      clearTimeout(guardia);
      if (!finito) guardia = setTimeout(() => chiudi(ko, new Error('La lettura si è fermata')), fermoMs);
    };
    segnale?.addEventListener('abort', annulla, { once: true });
    vivo();
    crea({
      ...opzioni,
      logger: ({ status, progress }) => {
        vivo();
        if (status === 'recognizing text' && !finito) avanza({ fase: 'lettura', quanto: 0.5 + progress / 2 });
      },
      errorHandler: guasto,
    }, (w) => { nato = w; if (finito) w.terminate(); }).then(async (w) => {
      lavoratore = w;
      if (finito) { w.terminate(); return; }
      const { data } = await w.recognize(tela, { rotateAuto: true }); // raddrizza le foto un po' storte
      chiudi(ok, data.text);
    }).catch(guasto);
  });
}
