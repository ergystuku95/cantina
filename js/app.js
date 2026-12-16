import { avvia, offline } from './guscio.js';

avvia();

window.addEventListener('load', () => {
  offline(location, navigator.serviceWorker).catch((e) => console.warn('Senza modalità offline:', e));
});
