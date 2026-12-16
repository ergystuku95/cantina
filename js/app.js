import { avvia, offline } from './guscio.js';
import { scegliConfig } from './config.js';

// Firebase pesa più del resto dell'app messo insieme: si carica solo se serve, e dopo aver disegnato la prima pagina.
const scelta = scegliConfig(location);
avvia({ apriSessione: scelta && (async (verso) => (await import('./sessione.js')).apriSessione(scelta, verso)) });

window.addEventListener('load', () => {
  offline(location, navigator.serviceWorker).catch((e) => console.warn('Senza modalità offline:', e));
});
