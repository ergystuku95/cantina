// Le foto scattate col telefono: aprirle, rimpicciolirle, girarle. Serve al lettore di codici e a quello delle etichette.

/** Misure della foto col lato lungo al massimo `lato` (mai ingrandita) e del foglio che la contiene girata di `gradi`. */
export function misure(larghezza, altezza, lato, gradi = 0) {
  const k = Math.min(1, lato / Math.max(larghezza, altezza));
  const l = Math.round(larghezza * k);
  const a = Math.round(altezza * k);
  return { l, a, larghezza: gradi % 180 ? a : l, altezza: gradi % 180 ? l : a };
}

/** Apre la foto già dritta: il browser segue da solo l'orientamento scritto nel file. Alla fine chiamare chiudi(). */
export async function apriFoto(file) {
  const indirizzo = URL.createObjectURL(file);
  const immagine = new Image();
  const chiudi = () => { URL.revokeObjectURL(indirizzo); immagine.removeAttribute('src'); };
  try {
    await new Promise((ok, ko) => {
      immagine.onload = ok;
      immagine.onerror = () => ko(new Error('La foto non si apre'));
      immagine.src = indirizzo;
    });
  } catch (e) {
    chiudi();
    throw e;
  }
  return { immagine, chiudi };
}

/** La foto su un canvas, rimpicciolita e girata. */
export function riduci(immagine, lato, gradi = 0) {
  const { l, a, larghezza, altezza } = misure(immagine.naturalWidth, immagine.naturalHeight, lato, gradi);
  const tela = document.createElement('canvas');
  tela.width = larghezza;
  tela.height = altezza;
  const c = tela.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff';
  c.fillRect(0, 0, larghezza, altezza);
  c.imageSmoothingQuality = 'high';
  c.translate(larghezza / 2, altezza / 2);
  c.rotate((gradi * Math.PI) / 180);
  c.drawImage(immagine, -l / 2, -a / 2, l, a);
  return tela;
}
