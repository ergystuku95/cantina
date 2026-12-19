// Ricerca a mano, per denominazione, vitigno, nome o produttore; in cima i vini della casa.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { conCodice, rotta } from '../rotte.js';
import { cifraGiusta } from '../codici.js';
import { tipologiaDi } from '../modello-scheda.js';
import { intero } from '../vini-casa.js';
import { trovato } from '../trovati.js';
import { goccia, indietro, rigaVino } from './parti.js';
import { GRUPPI_BASE, ricerca } from './ricerca.js';

const ISTRUZIONI = 'Scrivi almeno 2 lettere: il nome del vino, chi lo fa, la zona o l’uva.';

function rigaBottiglia(v, href, dati) {
  const tipologia = tipologiaDi(v, dati);
  const den = v.den && dati.mappaDen.get(v.den.id);
  const nomeDen = den && (v.den.sicurezza === 'certo' ? den.nome : `Probabilmente ${den.nome}`);
  return rigaVino({
    href, segno: goccia(tipologia?.sicura ? tipologia.id : null),
    nome: v.nome, meta: [v.produttore ?? v.marca, nomeDen].filter(Boolean).join(' · '),
  });
}

// Un codice che qui non c'è: la scheda lo chiede al catalogo online, come dopo una scansione.
const ignoto = (codice) => (cifraGiusta(codice)
  ? { testo: 'Non conosco ancora questo codice.', nodo: el('a', { class: 'tasto primario', href: rotta('scheda', 'catalogo', codice) }, icona('cerca'), 'Cercalo nel catalogo online') }
  : { testo: 'Non trovo questo codice: controlla le cifre.' });

export function disegna(contenitore, ctx) {
  const { dati } = ctx;
  // Il codice scansionato segue solo chi un codice non ce l'ha.
  const { campo, risultati, nodi } = ricerca({
    dati, ignoto, istruzioni: ISTRUZIONI, suggerimento: 'Nome, zona, uva, produttore', iniziale: ctx.parametri[0] ?? '', nostri: () => ctx.vini,
    gruppi: [
      { chiave: 'nostri', titolo: 'I nostri vini', segno: 'in-casa', riga: (v) => rigaBottiglia(intero(v, { dati, trovato }), conCodice(rotta('scheda', 'casa', v.id), v.codice ? {} : ctx), dati) },
      ...GRUPPI_BASE((tipo, id) => ({ href: conCodice(rotta('scheda', tipo, id), ctx) })),
      { chiave: 'vini', titolo: 'Vini', segno: 'assaggiato', riga: (v) => rigaBottiglia(v, rotta('scheda', 'catalogo', v.codice), dati) },
    ],
  });
  // Aprendo un risultato la ricerca resta nell'indirizzo: tornando indietro la si ritrova.
  risultati.addEventListener('click', (e) => {
    if (e.target.closest('a')) history.replaceState(history.state, '', conCodice(rotta('cerca', campo.value.trim()), ctx));
  });
  contenitore.replaceChildren(indietro(ctx), el('h1', {}, 'Cerca'), ...nodi);
  if (!campo.value) campo.focus();
}
