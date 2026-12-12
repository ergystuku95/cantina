// Funzioni sul testo: pure, usate sia dal browser sia dagli script Node.

/**
 * Minuscole, senza accenti; apostrofi e segni diventano uno spazio;
 * spazi singoli e trim.
 */
export function normalizza(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Distanza di Levenshtein. Se supera `max` restituisce `max + 1`.
 */
export function distanzaModifica(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;
  let prec = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const corr = [i];
    let minRiga = i;
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prec[j] + 1, corr[j - 1] + 1, prec[j - 1] + costo);
      corr[j] = v;
      if (v < minRiga) minRiga = v;
    }
    if (minRiga > max) return max + 1;
    prec = corr;
  }
  return Math.min(prec[b.length], max + 1);
}
