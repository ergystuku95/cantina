// Piccoli aiuti per costruire la pagina. Nomi, marche e foto arrivano da Open Food Facts, dove chiunque
// può scrivere: diventano sempre testo o attributi, mai HTML.

const SVG = 'http://www.w3.org/2000/svg';

function completa(nodo, attributi, figli) {
  for (const [nome, v] of Object.entries(attributi)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') nodo.addEventListener(nome.replace(/^on/, ''), v);
    else nodo.setAttribute(nome, v === true ? '' : v);
  }
  nodo.append(...figli.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false));
  return nodo;
}

/** el('a', { class: 'tasto', href, onclick }, icona('cerca'), 'Cerca'): null e false si saltano. */
export const el = (tag, attributi = {}, ...figli) => completa(document.createElement(tag), attributi, figli);
export const elSvg = (tag, attributi = {}, ...figli) => completa(document.createElementNS(SVG, tag), attributi, figli);

/** Il nome della pagina: lo mostra il browser e lo legge VoiceOver. */
export const intitola = (testo) => { document.title = testo ? `${testo} · Cantina` : 'Cantina'; };

/** L'indirizzo se è https, altrimenti null. */
export function soloHttps(u) {
  try {
    return new URL(u).protocol === 'https:' ? String(u) : null;
  } catch {
    return null;
  }
}
