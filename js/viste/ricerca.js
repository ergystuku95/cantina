// Il campo di ricerca con i risultati sotto: lo usano Cerca e la correzione di un vino.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { codiceScritto } from '../codici.js';
import { normalizza } from '../testo.js';
import { trova } from '../trova.js';
import { rigaDenominazione, rigaVitigno } from './parti.js';

/** Denominazioni e vitigni; `verso(tipo, id)`: { href } o { fai } di ogni riga, con tipo 'den' o 'vit'. */
export const GRUPPI_BASE = (verso) => [
  { chiave: 'denominazioni', titolo: 'Denominazioni', segno: 'denominazione', nota: 'Il nome ufficiale del vino, legato a una zona.', riga: (d) => rigaDenominazione(d, verso('den', d.id)) },
  { chiave: 'vitigni', titolo: 'Vitigni', segno: 'vitigno', nota: 'I tipi d’uva.', riga: (v) => rigaVitigno(v, verso('vit', v.id)) },
];

function gruppo({ chiave, titolo, segno, nota, riga }, esito) {
  const altri = esito.altri[chiave];
  return el('section', { class: 'sezione' },
    el('h2', {}, icona(segno), titolo), nota && el('p', { class: 'nota' }, nota),
    el('ul', { class: 'elenco' }, esito[chiave].map((x) => riga(x))),
    altri > 0 && el('p', { class: 'nota' }, `E altri ${altri}: aggiungi una parola per trovarli.`));
}

/**
 * { campo, risultati, nodi }: `gruppi` nell'ordine in cui si mostrano, `nostri()` i vini della casa di adesso. `ignoto(codice)`: cosa dire di un
 * codice a barre che qui non si trova, { testo, nodo }.
 */
export function ricerca({ dati, gruppi, istruzioni, suggerimento, iniziale = '', nostri = () => [], ignoto = () => null }) {
  const stato = el('p', { class: 'nota', role: 'status' });
  const risultati = el('div');
  const campo = el('input', {
    type: 'search', placeholder: suggerimento, enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
  });
  const cerca = () => {
    const esito = trova(dati, campo.value, nostri());
    const quanti = gruppi.reduce((n, { chiave }) => n + esito[chiave].length + esito.altri[chiave], 0);
    const codice = quanti ? null : codiceScritto(campo.value);
    const detto = codice && ignoto(codice);
    if (normalizza(campo.value).length < 2) stato.textContent = istruzioni;
    else if (detto) stato.textContent = detto.testo;
    else if (!quanti) stato.textContent = `Nessun risultato per «${campo.value.trim()}». Prova con meno lettere, o con il nome dell’uva o della zona.`;
    else stato.textContent = quanti === 1 ? '1 risultato' : `${quanti} risultati`;
    risultati.replaceChildren(...gruppi.filter(({ chiave }) => esito[chiave].length).map((g) => gruppo(g, esito)), ...(detto?.nodo ? [detto.nodo] : []));
  };
  campo.addEventListener('input', cerca);
  campo.value = iniziale;
  cerca();
  const modulo = el('form', { role: 'search', onsubmit: (e) => { e.preventDefault(); campo.blur(); } },
    el('label', { class: 'cerca' }, icona('cerca'), el('span', { class: 'nascosto' }, 'Cosa cerchi?'), campo));
  return { campo, risultati, nodi: [modulo, stato, risultati] };
}
