// Quello che si sta scrivendo e non è ancora salvato: resta se si cambia pagina o si ricarica, sparisce quando si esce dall'account.
const PREFISSO = 'cantina-bozza/';
const memoria = () => globalThis.sessionStorage;
const tenute = new Map(); // le stesse bozze: se il telefono non lascia scrivere restano almeno finché l'app è aperta

export function leggiBozza(chiave) {
  try {
    const scritta = memoria().getItem(PREFISSO + chiave);
    if (scritta) return JSON.parse(scritta);
  } catch { /* rovinata o vietata */ }
  return tenute.get(chiave) ?? null;
}
export function tieniBozza(chiave, bozza) {
  tenute.set(chiave, bozza);
  try { memoria().setItem(PREFISSO + chiave, JSON.stringify(bozza)); } catch { /* piena o vietata */ }
}
export function togliBozza(chiave) {
  tenute.delete(chiave);
  try { memoria().removeItem(PREFISSO + chiave); } catch { /* vietata */ }
}
export function togliBozze() {
  tenute.clear();
  try { for (const k of Object.keys(memoria())) if (k.startsWith(PREFISSO)) memoria().removeItem(k); } catch { /* vietata */ }
}
