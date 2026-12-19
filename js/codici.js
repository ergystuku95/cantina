// I codici a barre delle bottiglie: EAN-13, EAN-8 e UPC-A (12 cifre). Pura.

/** Solo cifre, della lunghezza giusta e con l'ultima cifra (quella di controllo) corretta. */
export function cifraGiusta(codice) {
  if (typeof codice !== 'string' || !/^(\d{8}|\d{12}|\d{13})$/.test(codice)) return false;
  const cifre = [...codice].map(Number);
  const controllo = cifre.pop();
  const somma = cifre.reverse().reduce((s, c, i) => s + c * (i % 2 ? 1 : 3), 0);
  return (10 - (somma % 10)) % 10 === controllo;
}

/** Il codice a barre scritto in un campo, anche con gli spazi che ha sull'etichetta; null se è un altro testo. */
export function codiceScritto(testo) {
  const cifre = String(testo ?? '').replace(/\s/g, '');
  return /^(\d{8}|\d{12}|\d{13})$/.test(cifre) ? cifre : null;
}

/** Un UPC-A è un EAN-13 con lo zero davanti: lo stesso prodotto si può trovare scritto nei due modi. Prima quello a 13. */
export function forme(codice) {
  if (/^\d{12}$/.test(codice)) return [`0${codice}`, codice];
  if (/^0\d{12}$/.test(codice)) return [codice, codice.slice(1)];
  return [codice];
}

export function trovaPerCodice(codice, mappa) {
  for (const f of forme(codice)) if (mappa.has(f)) return mappa.get(f);
  return undefined;
}

/** Dal vivo una lettura sola può essere sbagliata: il codice vale quando esce due volte di fila. */
export function creaConferma() {
  let ultimo = null;
  return (codice) => {
    if (!codice) return null;
    const uguale = codice === ultimo;
    ultimo = codice;
    return uguale ? codice : null;
  };
}
