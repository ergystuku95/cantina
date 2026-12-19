// I pezzi della pagina Scansiona.
import { el, elSvg } from '../dom.js';
import { icona } from '../icone.js';
import { conCodice, rotta } from '../rotte.js';
import { trova } from '../trova.js';
import { paroleDaCercare } from '../candidati.js';
import { avviso, bottone, daOpenFoodFacts, rigaDenominazione, rigaVitigno } from './parti.js';

/** `codice`: quello che nessuno conosce, se c'è; segue la ricerca. */
const versoCerca = (parole, codice) => conCodice(rotta('cerca', ...[parole].filter(Boolean)), { codice });
export const cercaAMano = (classe, { parole = '', codice = null } = {}) => el('a', { class: `tasto ${classe}`, href: versoCerca(parole, codice) }, icona('cerca'), 'Cerca a mano');

/** Un tasto che apre la fotocamera del telefono. `alTocco` prima che si apra, `alAnnullo` se si torna senza foto. */
export function tastoFoto(testo, segno, classe, { alFile, alTocco, alAnnullo }) {
  const campo = el('input', {
    type: 'file', accept: 'image/*', capture: 'environment', class: 'nascosto', onclick: alTocco, oncancel: alAnnullo,
    onchange: () => {
      const [file] = campo.files;
      campo.value = ''; // così si può riprovare anche con la stessa foto
      if (file) alFile(file); else alAnnullo();
    },
  });
  return el('label', { class: `tasto ${classe}` }, icona(segno), testo, campo);
}

/** Il riquadro della fotocamera, con gli stessi angoli dell'icona Scansiona. */
export const mirino = (video) => [video, elSvg('svg', { class: 'angoli', viewBox: '0 0 343 300', 'aria-hidden': 'true' },
  elSvg('path', { d: 'M32 96V76a14 14 0 0 1 14-14h22M275 62h22a14 14 0 0 1 14 14v20M311 204v20a14 14 0 0 1-14 14h-22M68 238H46a14 14 0 0 1-14-14v-20' }),
  elSvg('path', { class: 'linea', d: 'M50 150h243' }))];

/** Un messaggio con la sua icona grande, una frase e i tasti per andare avanti. */
export function risposta({ segno, titolo, testo, daOff }, ...tasti) {
  return el('section', { class: 'riquadro risposta' },
    icona(segno, 'xg'), el('h2', { tabindex: '-1' }, titolo), el('p', {}, testo),
    el('div', { class: 'tasti' }, tasti), daOff && daOpenFoodFacts());
}

/** Un'attesa che si può annullare. `conBarra`: anche la barra, e `aggiorna(da 0 a 1, nota)` la fa avanzare con una riga sotto. */
export function attesa({ segno, testo, conBarra = false }, annulla) {
  const barra = conBarra && el('progress', { max: 1, value: 0, 'aria-label': testo });
  const riga = conBarra && el('p', { class: 'nota' }); // vuota tiene il posto: i tasti non si spostano
  return {
    nodo: el('section', { class: 'riquadro risposta' },
      icona(segno, 'xg'), el('p', { class: 'in-corso', role: 'status' }, testo), barra, riga,
      el('div', { class: 'tasti' }, bottone('Annulla', null, '', annulla))),
    aggiorna: (x, nota = '') => { barra.value = x; if (riga.textContent !== nota) riga.textContent = nota; },
  };
}

/** Quanti risultati darebbe la ricerca a mano. */
const quanti = (dati) => (t) => { const e = trova(dati, t); return e.denominazioni.length + e.vitigni.length + e.vini.length; };
export const daCercare = (testo, dati) => paroleDaCercare(testo, quanti(dati));

function rigaCandidato({ tipo, id }, { mappaDen, mappaVit }) {
  if (tipo === 'vitigno') return rigaVitigno(mappaVit.get(id), { href: rotta('scheda', 'vit', id) });
  return rigaDenominazione(mappaDen.get(id), { href: rotta('scheda', 'den', id) });
}

/** Le ipotesi lette sull'etichetta: si sceglie con un tocco. */
export const elencoCandidati = (candidati, testo, dati, codice, altraFoto) => [
  avviso('avviso', 'L’ho letto sulla foto: non è sicuro. Tocca il nome che vedi anche tu sull’etichetta.'),
  el('section', { class: 'riquadro candidati' }, el('ul', { class: 'elenco' }, candidati.map((c) => rigaCandidato(c, dati)))),
  el('div', { class: 'tasti' },
    el('a', { class: 'tasto tonale', href: versoCerca(daCercare(testo, dati), codice) }, icona('cerca'), 'Nessuno di questi'),
    altraFoto),
];
