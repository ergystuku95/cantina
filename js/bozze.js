// Quello che si sta scrivendo e non è ancora salvato: resta se si cambia pagina o si ricarica, sparisce quando si esce dall'account.
const PREFISSO = 'cantina-bozza/';
const memoria = () => globalThis.sessionStorage;

export function leggiBozza(chiave) {
  try { return JSON.parse(memoria().getItem(PREFISSO + chiave)); } catch { return null; } // rovinata o vietata
}
export function tieniBozza(chiave, bozza) {
  try { memoria().setItem(PREFISSO + chiave, JSON.stringify(bozza)); } catch { /* piena o vietata */ }
}
export function togliBozza(chiave) {
  try { memoria().removeItem(PREFISSO + chiave); } catch { /* vietata */ }
}
export function togliBozze() {
  try { for (const k of Object.keys(memoria())) if (k.startsWith(PREFISSO)) memoria().removeItem(k); } catch { /* vietata */ }
}
