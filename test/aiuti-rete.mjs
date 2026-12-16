// Per provare gli errori di rete.
import { ErroreRete } from '../js/off.js';

/** Per assert.rejects: un ErroreRete di quel tipo. */
export const rete = (tipo) => (e) => e instanceof ErroreRete && e.tipo === tipo;

/** Cambia navigator.onLine per la durata della prova. */
export async function conOnLine(onLine, prova) {
  const vero = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine }, configurable: true });
  try { await prova(); } finally { Object.defineProperty(globalThis, 'navigator', vero); }
}
