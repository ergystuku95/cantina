// Ricerca a mano, per denominazione, vitigno, nome o produttore.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { normalizza } from '../testo.js';
import { trova } from '../trova.js';
import { tipologiaDi } from '../modello-scheda.js';
import { goccia, indietro, rigaVino, rigaVitigno } from './parti.js';

const ISTRUZIONI = 'Scrivi almeno 2 lettere: il nome del vino, chi lo fa, la zona o l’uva.';

const rigaDenominazione = (d) => rigaVino({
  href: rotta('scheda', 'den', d.id), segno: icona('denominazione', 'm'), nome: d.nome, meta: `${d.tipo} · ${d.regione}`,
});

function rigaBottiglia(v, dati) {
  const tipologia = tipologiaDi(v, dati);
  const den = v.den && dati.mappaDen.get(v.den.id);
  const nomeDen = den && (v.den.sicurezza === 'certo' ? den.nome : `Probabilmente ${den.nome}`);
  return rigaVino({
    href: rotta('scheda', 'catalogo', v.codice), segno: goccia(tipologia?.sicura ? tipologia.id : null),
    nome: v.nome, meta: [v.marca, nomeDen].filter(Boolean).join(' · '),
  });
}

const GRUPPI = [
  { chiave: 'denominazioni', titolo: 'Denominazioni', segno: 'denominazione', nota: 'Il nome ufficiale del vino, legato a una zona.', riga: rigaDenominazione },
  { chiave: 'vitigni', titolo: 'Vitigni', segno: 'vitigno', nota: 'I tipi d’uva.', riga: (v) => rigaVitigno(v, rotta('scheda', 'vit', v.id)) },
  { chiave: 'vini', titolo: 'Vini', segno: 'assaggiato', riga: rigaBottiglia },
];

function gruppo({ chiave, titolo, segno, nota, riga }, esito, dati) {
  const altri = esito.altri[chiave];
  return el('section', { class: 'sezione' },
    el('h2', {}, icona(segno), titolo), nota && el('p', { class: 'nota' }, nota),
    el('ul', { class: 'elenco' }, esito[chiave].map((x) => riga(x, dati))),
    altri > 0 && el('p', { class: 'nota' }, `E altri ${altri}: aggiungi una parola per trovarli.`));
}

export function disegna(contenitore, ctx) {
  const stato = el('p', { class: 'nota', role: 'status' });
  const risultati = el('div');
  const campo = el('input', {
    type: 'search', placeholder: 'Nome, zona, uva, produttore', enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
  });

  const cerca = () => {
    const esito = trova(ctx.dati, campo.value);
    const quanti = GRUPPI.reduce((n, { chiave }) => n + esito[chiave].length + esito.altri[chiave], 0);
    if (normalizza(campo.value).length < 2) stato.textContent = ISTRUZIONI;
    else if (!quanti) stato.textContent = `Nessun risultato per «${campo.value.trim()}». Prova con meno lettere, o con il nome dell’uva o della zona.`;
    else stato.textContent = quanti === 1 ? '1 risultato' : `${quanti} risultati`;
    risultati.replaceChildren(...GRUPPI.filter(({ chiave }) => esito[chiave].length).map((g) => gruppo(g, esito, ctx.dati)));
  };

  // Aprendo un risultato la ricerca resta nell'indirizzo: tornando indietro la si ritrova.
  risultati.addEventListener('click', (e) => {
    if (e.target.closest('a')) history.replaceState(history.state, '', rotta('cerca', campo.value.trim()));
  });
  campo.addEventListener('input', cerca);
  campo.value = ctx.parametri[0] ?? '';

  contenitore.replaceChildren(
    indietro(ctx),
    el('h1', {}, 'Cerca'),
    el('form', { role: 'search', onsubmit: (e) => { e.preventDefault(); campo.blur(); } },
      el('label', { class: 'cerca' }, icona('cerca'), el('span', { class: 'nascosto' }, 'Cosa cerchi?'), campo)),
    stato, risultati,
  );
  cerca();
  if (!campo.value) campo.focus();
}
