// Cosa dire quando un codice a barre non porta a una scheda. Lo usano lo scanner e la scheda aperta da un link. Pura.

/**
 * { segno, titolo, testo, riprova, daOff } per l'esito di cercaCodice o per l'errore che ha lanciato.
 * `testo` può contenere il nome scritto su Open Food Facts: va mostrato come testo. `daOff`: serve dire da dove viene.
 */
export function spiegaCodice({ esito, nome, incompleto, errore }) {
  if (errore?.tipo === 'senza-rete') {
    return { segno: 'senza-rete', titolo: 'Sei senza rete', riprova: true,
      testo: 'Non riesco a raggiungere il catalogo online. Riprova quando il telefono prende, oppure cerca il vino per nome.' };
  }
  if (errore?.tipo === 'irraggiungibile') {
    return { segno: 'non-risponde', titolo: 'Non riesco a raggiungere il catalogo online', riprova: true, testo: 'Riprova tra poco, oppure cerca il vino per nome.' };
  }
  if (errore) {
    return { segno: 'non-risponde', titolo: 'Non riesco a cercarlo', riprova: true, testo: 'Il catalogo online non risponde. Riprova tra poco.' };
  }
  if (esito === 'non-vino') {
    return { segno: 'non-vino', titolo: 'Non sembra un vino', daOff: true,
      testo: nome ? `Nel catalogo online si chiama «${nome}».` : 'Nel catalogo online non risulta tra i vini.' };
  }
  if (incompleto) {
    return { segno: 'non-so', titolo: 'Non conosco questa bottiglia', daOff: true, testo: 'Nel catalogo online c’è, ma mancano i dati che mi servono.' };
  }
  return { segno: 'non-so', titolo: 'Non conosco questa bottiglia', testo: 'Questo codice non c’è né nel mio catalogo né in quello online.' };
}
