// La foto dell'etichetta in piccolo, da tenere col vino. È ridisegnata: i dati nascosti del file (dove e quando) restano fuori.
import { apriFoto, riduci } from './immagini.js';

const LATI = [640, 512, 400, 320, 240];
const QUALITA = [0.8, 0.65, 0.5];

/** Un dataURL JPEG sotto `maxByte`, col lato lungo al massimo 640 pixel: scende prima la qualità, poi la misura. */
export async function riduciMiniatura(blob, maxByte = 50_000, strumenti = { apri: apriFoto, riduci }) {
  const { immagine, chiudi } = await strumenti.apri(blob);
  try {
    for (const lato of LATI) {
      const tela = strumenti.riduci(immagine, lato);
      for (const q of QUALITA) {
        const url = tela.toDataURL('image/jpeg', q);
        if (!url.startsWith('data:image/jpeg;base64,')) throw new Error('Miniatura non riuscita: niente JPEG');
        if ((url.length - url.indexOf(',') - 1) * 0.75 < maxByte) return url;
      }
    }
  } finally {
    chiudi();
  }
  throw new Error('Miniatura troppo grande');
}
