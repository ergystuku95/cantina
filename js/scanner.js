// Il lettore di codici a barre: dal vivo con la fotocamera, o da una foto.
import { cifraGiusta, creaConferma } from './codici.js';
import { apriFoto, riduci } from './immagini.js';

const pausa = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** La fotocamera dal vivo c'è solo nei siti sicuri (https). */
export const puoScansionareDalVivo = () => globalThis.isSecureContext !== false
  && typeof globalThis.navigator?.mediaDevices?.getUserMedia === 'function';

/** 'granted', 'prompt' o 'denied'; null se il telefono non lo dice. */
export async function permessoFotocamera() {
  try {
    return (await navigator.permissions.query({ name: 'camera' })).state;
  } catch {
    return null;
  }
}

/** `motivo`: 'negata' (permesso), 'occupata' (un'altra app), 'assente', 'ferma' (non parte o non manda immagini). */
export class ErroreFotocamera extends Error {
  constructor(motivo, causa) {
    super(`Fotocamera ${motivo}`, { cause: causa });
    this.name = 'ErroreFotocamera';
    this.motivo = motivo;
  }
}
const MOTIVI = {
  NotAllowedError: 'negata', SecurityError: 'negata', NotReadableError: 'occupata', AbortError: 'occupata',
  NotFoundError: 'assente', OverconstrainedError: 'assente',
};

// ── ZXing, caricato solo quando serve ──

let zxing = null;
/** (canvas, { bene }) → codice o null. `bene`: guarda tutte le righe, più lento. */
function caricaZxing() {
  zxing ??= import('../vendor/zxing.js').then(({ BrowserMultiFormatOneDReader, BarcodeFormat, DecodeHintType }) => {
    const formati = [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]];
    const svelto = new BrowserMultiFormatOneDReader(new Map([formati]));
    const attento = new BrowserMultiFormatOneDReader(new Map([formati, [DecodeHintType.TRY_HARDER, true]]));
    return (tela, { bene = false } = {}) => {
      try {
        const codice = (bene ? attento : svelto).decodeFromCanvas(tela).getText();
        return cifraGiusta(codice) ? codice : null;
      } catch {
        return null; // nessun codice: per ZXing è un errore
      }
    };
  }).catch((e) => { zxing = null; throw e; });
  return zxing;
}

// Dal vivo si legge il quadrato al centro, quello che si vede nel riquadro: una volta dritto e una girato,
// perché sulle bottiglie il codice è spesso in verticale.
const LATO_VIVO = 1000;
async function lettoreVideo() {
  const leggi = await caricaZxing();
  const tela = document.createElement('canvas');
  const c = tela.getContext('2d', { willReadFrequently: true });
  return (video, giro) => {
    const s = Math.min(video.videoWidth, video.videoHeight);
    const lato = Math.min(s, LATO_VIVO);
    if (tela.width !== lato) tela.width = tela.height = lato;
    c.setTransform(1, 0, 0, 1, lato / 2, lato / 2);
    if (giro % 2) c.rotate(Math.PI / 2);
    c.drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, -lato / 2, -lato / 2, lato, lato);
    return leggi(tela);
  };
}

// ── Dal vivo ──

/**
 * Accende la fotocamera posteriore in `video` e chiama `alCodice` una volta sola, a luce già spenta. Restituisce la funzione che
 * ferma tutto; ferma anche `segnale`. Se non parte lancia ErroreFotocamera; se si guasta dopo, chiama `alGuasto` con lo stesso errore.
 */
export async function avviaScanner(video, alCodice, {
  segnale, alGuasto = () => {}, attesaMs = 8000, ogniMs = 100, media = globalThis.navigator?.mediaDevices, lettore = lettoreVideo,
} = {}) {
  segnale?.throwIfAborted();
  let flusso = null;
  let prossimo = null;
  let spento = false;
  const ferma = () => {
    spento = true;
    clearTimeout(prossimo);
    segnale?.removeEventListener('abort', ferma);
    for (const t of flusso?.getTracks() ?? []) t.stop();
    video.srcObject = null;
  };
  segnale?.addEventListener('abort', ferma, { once: true });

  let leggi;
  try {
    const carica = lettore(); // intanto che si risponde alla richiesta del permesso
    carica.catch(() => {});
    flusso = await media.getUserMedia({
      audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    segnale?.throwIfAborted();
    for (const t of flusso.getTracks()) {
      t.addEventListener('ended', () => { if (!spento) { ferma(); alGuasto(new ErroreFotocamera('occupata')); } });
    }
    // Senza questi tre, su iPhone il video si apre a tutto schermo o non parte. `muted` va messo come proprietà.
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.srcObject = flusso;
    video.play()?.catch(() => {}); // se non parte, lo dice l'attesa qui sotto
    const fine = Date.now() + attesaMs;
    while (!(video.readyState >= 2 && video.videoWidth > 0 && !video.paused)) {
      if (Date.now() > fine) throw new ErroreFotocamera('ferma');
      await pausa(Math.min(50, attesaMs));
      segnale?.throwIfAborted();
    }
    leggi = await carica;
    segnale?.throwIfAborted();
  } catch (e) {
    ferma();
    segnale?.throwIfAborted();
    throw e instanceof ErroreFotocamera ? e : new ErroreFotocamera(MOTIVI[e?.name] ?? 'ferma', e);
  }

  const conferma = creaConferma();
  let giro = 0;
  const guarda = () => {
    let letto = null;
    try { letto = leggi(video, giro++); } catch { /* fotogramma non leggibile: si guarda il prossimo */ }
    const codice = conferma(letto);
    if (!codice) { prossimo = setTimeout(guarda, ogniMs); return; }
    ferma();
    alCodice(codice);
  };
  if (!spento) prossimo = setTimeout(guarda, 0);
  return ferma;
}

// ── Da una foto ──

// Lato lungo e rotazione di ogni prova: il codice può essere piccolo, o la bottiglia fotografata di lato.
const PROVE = [[1600, 0], [1600, 90], [1000, 0], [1000, 90], [2600, 0], [2600, 90]];

/** Il codice nella foto, o null. */
export async function leggiCodiceDaFoto(file, { segnale } = {}) {
  const leggi = await caricaZxing();
  segnale?.throwIfAborted();
  const { immagine, chiudi } = await apriFoto(file);
  try {
    const fatte = new Set();
    for (const [lato, gradi] of PROVE) {
      segnale?.throwIfAborted();
      const tela = riduci(immagine, lato, gradi);
      const misura = `${tela.width}x${tela.height}/${gradi}`; // una foto piccola resta uguale
      const codice = fatte.has(misura) ? null : leggi(tela, { bene: true });
      fatte.add(misura);
      tela.width = tela.height = 0; // su iPhone la memoria dei canvas è poca
      if (codice) return codice;
      await pausa(); // lascia muovere la pagina
    }
    return null;
  } finally {
    chiudi();
  }
}
