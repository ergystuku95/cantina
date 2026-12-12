// La versione viene sostituita con lo SHA del commit durante la pubblicazione.
const VERSIONE = 'sviluppo';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(self.clients.claim());
});
