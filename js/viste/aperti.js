// Quello che si apre in una pagina resta scritto con lei nella cronologia: si ritrova tornando indietro, e se la pagina si ridisegna.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { bottone } from './parti.js';

const aperti = () => history.state?.aperti ?? {};
const segna = (chiave, valore) => history.replaceState({ ...history.state, aperti: { ...aperti(), [chiave]: valore } }, '');

/** Un titolo che si apre con un tocco. `chiave`: unica nella pagina. */
export function apribile(chiave, titolo, ...contenuto) {
  const nodo = el('details', { class: 'altro', open: aperti()[chiave] === true }, el('summary', {}, titolo, icona('apri', 'm')), contenuto);
  nodo.addEventListener('toggle', () => { if (nodo.isConnected && nodo.open !== (aperti()[chiave] === true)) segna(chiave, nodo.open); });
  return nodo;
}

/** Un elenco che parte con le prime `quante` voci, e un tasto che ne mostra altrettante. `riga(voce)`: il suo <li>. */
export function aPezzi(chiave, voci, riga, { quante = 5, testo = 'Mostra altre' } = {}) {
  const elenco = el('ul', { class: 'elenco' });
  let viste = 0;
  const mostra = (fino) => { elenco.append(...voci.slice(viste, fino).map(riga)); viste = fino; };
  mostra(aperti()[chiave] ?? quante);
  if (viste >= voci.length) return elenco;
  const tasto = bottone(testo, 'apri', 'tonale altre', () => {
    const prima = elenco.children.length;
    mostra(viste + quante);
    segna(chiave, viste);
    if (viste < voci.length) return;
    elenco.children[prima].querySelector('a, button')?.focus({ preventScroll: true }); // il tasto sparisce: il fuoco va alla prima riga nuova
    tasto.remove();
  });
  return [elenco, tasto];
}
