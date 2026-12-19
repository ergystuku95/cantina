// La lista della casa: quali vini stanno in ogni scheda, gli ultimi voti, i filtri e i cambi di stato. Pura.

/** Le schede della lista, nell'ordine e con i nomi che hanno nell'indirizzo. */
export const SCHEDE = ['da-comprare', 'comprati', 'assaggiati', 'in-casa'];

const millis = (t) => t?.toMillis?.() ?? 0;
// Prima gli assaggi più recenti; nello stesso giorno, gli ultimi scritti.
const perData = (a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : millis(b.creato) - millis(a.creato));

/** Gli assaggi di un vino, dal più recente. */
export const assaggiDi = (assaggi, vinoId) => assaggi.filter((a) => a.vinoId === vinoId).sort(perData);
/** L'ultimo assaggio di una persona: è il suo voto di adesso. null se non l'ha assaggiato. */
export const ultimoAssaggio = (assaggi, vinoId, uid) => assaggiDi(assaggi, vinoId).find((a) => a.autore === uid) ?? null;
/**
 * L'assaggio dell'altra persona a cui risponde un voto di `io`: il suo ultimo su quel vino, se l'ha bevuto con `io` e se dopo `io` non ha
 * scritto niente; se no null. `tranne`: l'id di un assaggio che non conta, quello appena salvato.
 */
export function inRisposta(assaggi, vinoId, io, tranne = null) {
  const tutti = assaggiDi(assaggi, vinoId).filter((a) => a.id !== tranne);
  const suo = tutti.find((a) => a.autore !== io);
  const dopo = suo && tutti.some((a) => a.autore === io && millis(a.creato) > millis(suo.creato));
  return suo?.conChi === 'altro' && !dopo ? suo : null;
}

// Da quando un vino è dove si trova. Un'ora che il server non ha ancora dato è adesso; chi non ha mai cambiato stato è lì da quando è entrato.
const arrivato = (v) => (v.statoDal === null ? Infinity : millis(v.statoDal ?? v.aggiunto));

/** { 'da-comprare', comprati, assaggiati, 'in-casa' }: i vini di ogni scheda, i più recenti in alto. Uno può stare in più schede. */
export function schede(vini, assaggi) {
  const ultimi = new Map();
  for (const a of [...assaggi].sort(perData)) if (!ultimi.has(a.vinoId)) ultimi.set(a.vinoId, a);
  const recenti = [...vini].sort((a, b) => (arrivato(a) === arrivato(b) ? 0 : arrivato(b) - arrivato(a)));
  return {
    'da-comprare': recenti.filter((v) => v.stato === 'in-lista'),
    comprati: recenti.filter((v) => v.stato === 'comprato' && !ultimi.has(v.id)),
    assaggiati: recenti.filter((v) => ultimi.has(v.id)).sort((a, b) => perData(ultimi.get(a.id), ultimi.get(b.id))),
    'in-casa': recenti.filter((v) => v.inCasa > 0),
  };
}

/**
 * I vini che passano i filtri { voto, tipologia, chi }, quelli che mancano valgono sempre. `chi`: 'io', 'altro' o 'tutti' (tutti e due).
 * Il voto è l'ultimo di ciascuno: senza `chi` basta che l'abbia dato uno dei due, con 'tutti' devono averlo dato entrambi.
 */
export function filtra(vini, assaggi, { voto, tipologia, chi }, { io, altro, tipologia: tipologiaDi }) {
  const passa = (v) => {
    if (tipologia && tipologiaDi(v) !== tipologia) return false;
    const voti = [chi !== 'altro' && io, chi !== 'io' && altro].filter(Boolean).map((uid) => ultimoAssaggio(assaggi, v.id, uid)?.voto);
    const va = (dato) => dato !== undefined && (!voto || dato === voto);
    return chi === 'tutti' ? voti.length === 2 && voti.every(va) : voti.some(va);
  };
  return voto || tipologia || chi ? vini.filter(passa) : vini;
}

// ── Cosa cambia con ogni tasto ── `{ stato, bottiglie }`: le bottiglie sono quante in più o in meno, così due telefoni si sommano.
export const IN_LISTA = { stato: 'in-lista' };
export const COMPRA = { stato: 'comprato', bottiglie: 1 };
/** Tolto dalla lista: quello che è in casa resta tra i comprati. */
export const fuoriLista = (v) => ({ stato: v.inCasa > 0 ? 'comprato' : 'visto' });

/** Stato e bottiglie di un vino dopo una mossa. */
export const conMossa = (v, { stato = v.stato, bottiglie = 0 }) => ({ ...v, stato, inCasa: Math.max(0, v.inCasa + bottiglie) });
/**
 * La mossa che la disfa. Lo stato torna quello di `prima` solo se `ora` è ancora quello messo da lei: se no intanto l'ha cambiato qualcun
 * altro. E resta comprato se in casa ne rimane più di prima: l'ha comprato anche l'altra persona.
 */
export function rovescio({ stato, bottiglie = 0 }, prima, ora) {
  const ancheSuo = stato === 'comprato' && ora.inCasa - bottiglie > prima.inCasa;
  return { ...(stato && ora.stato === stato && !ancheSuo && { stato: prima.stato }), ...(bottiglie && { bottiglie: -bottiglie }) };
}
