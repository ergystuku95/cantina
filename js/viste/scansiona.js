// Riconoscere la bottiglia: codice a barre dal vivo o da una foto, testo dell'etichetta, ricerca a mano.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta, rottaDa } from '../rotte.js';
import { cercaBottiglia } from '../vini-casa.js';
import { cercaCodice, ErroreRete } from '../off.js';
import { ricorda, trovato } from '../trovati.js';
import { etichettaTenuta, tieniEtichetta } from '../etichetta-letta.js';
import { estraiCandidati } from '../candidati.js';
import { leggiTesto } from '../ocr.js';
import { spiegaCodice } from '../esiti-codice.js';
import { avviaScanner, leggiCodiceDaFoto, permessoFotocamera, puoScansionareDalVivo } from '../scanner.js';
import { bottone, indietro } from './parti.js';
import { attesa, cercaAMano, daCercare, elencoCandidati, mirino, risposta, tastoFoto } from './scansiona-parti.js';

// I test ne mettono di finti con ctx.strumenti.
const STRUMENTI = { puoDalVivo: puoScansionareDalVivo, permesso: permessoFotocamera, avviaScanner, leggiCodiceDaFoto, cercaCodice, leggiTesto };

const GUASTI = {
  negata: 'Non ho il permesso di usare la fotocamera',
  occupata: 'La fotocamera è occupata da un’altra app',
  assente: 'Non trovo la fotocamera',
  ferma: 'La fotocamera non parte',
  'non-dal-vivo': 'Qui la fotocamera dal vivo non si può usare',
};

// Se la fotocamera ha già funzionato si riaccende da sola: il telefono, se vuole, richiede lui il permesso.
const CHIAVE = 'cantina-fotocamera';
const giaUsata = () => { try { return localStorage.getItem(CHIAVE) === 'si'; } catch { return false; } };
const segnaUsata = (si) => { try { if (si) localStorage.setItem(CHIAVE, 'si'); else localStorage.removeItem(CHIAVE); } catch { /* vietata */ } };

// Il testo letto sta nella cronologia: tornando indietro da una scheda si ritrova l'elenco delle ipotesi.
const etichettaLetta = () => history.state?.etichetta ?? null;
const segnaEtichetta = (testo, codice = null) => history.replaceState({ ...history.state, etichetta: testo?.slice(0, 4000) ?? null, codice }, '');

export function disegna(contenitore, ctx) {
  const s = { ...STRUMENTI, ...ctx.strumenti };
  const { dati } = ctx;

  // Una cosa alla volta: ognuna ha il suo interruttore, e cominciarne una spegne quella di prima.
  let attivita = new AbortController();
  let modo = 'fermo'; // 'scanner' acceso, 'sospeso' in secondo piano, 'foto' mentre si sceglie una foto
  let cercato = null; // il codice che si sta cercando
  let ignoto = null; // un codice che nessuno conosce: se poi si legge l'etichetta, o si cerca a mano, è di quella bottiglia
  let inizio = true; // prima schermata: Indietro esce; dalle altre ci riporta qui
  function comincia(nuovoModo = 'fermo') {
    attivita.abort();
    attivita = new AbortController();
    if (ctx.segnale.aborted) attivita.abort();
    modo = nuovoModo;
    cercato = null;
    return attivita.signal;
  }

  const torna = () => (inizio ? ctx.indietro() : ricomincia());
  function mostra(titolo, ...nodi) {
    contenitore.replaceChildren(indietro({ indietro: torna }), el('h1', {}, titolo), ...nodi);
    inizio = false;
    window.scrollTo(0, 0);
    contenitore.querySelector('.risposta h2')?.focus({ preventScroll: true });
  }

  // ── I tasti ──
  const foto = (testo, segno, classe, alFile) => tastoFoto(testo, segno, classe, {
    alFile,
    // La fotocamera è una sola: quella dal vivo si spegne prima che si apra l'altra.
    alTocco: () => { if (modo === 'scanner') spegni('foto'); },
    alAnnullo: () => { if (modo === 'foto') accendi(); },
  });
  const scattaCodice = (classe, testo = 'Scatta una foto') => foto(testo, 'foto', classe, daFoto);
  const scattaEtichetta = (classe, testo = 'Leggi l’etichetta') => foto(testo, 'etichetta', classe, daEtichetta);
  const altraBottiglia = (classe) => bottone('Scansiona un’altra bottiglia', 'scansiona', classe, ricomincia);
  const senzaCodice = () => el('section', { class: 'senza-codice', 'aria-labelledby': 't-senza' },
    el('p', { class: 'nota', id: 't-senza' }, 'Senza codice a barre?'),
    el('div', { class: 'coppia' }, scattaEtichetta('verticale tonale'), cercaAMano('verticale tonale')));

  // ── La fotocamera dal vivo ──
  const quadro = el('div', { class: 'mirino' });
  const guida = el('p', { class: 'guida', role: 'status' });
  function quadroSpento() {
    quadro.className = 'mirino spento';
    quadro.replaceChildren(icona('foto', 'xg'), bottone('Accendi la fotocamera', null, 'primario', accendi));
    guida.replaceChildren('Serve per leggere il codice a barre.');
  }
  function spegni(nuovoModo) {
    attivita.abort();
    modo = nuovoModo;
    quadroSpento();
  }
  function conQuadro() {
    mostra('Scansiona', quadro, guida, scattaCodice('tonale'), senzaCodice());
    inizio = true;
  }

  async function accendi() {
    const segnale = comincia('scanner');
    const video = el('video', { playsinline: true, muted: true, autoplay: true, 'aria-label': 'Quello che vede la fotocamera' });
    quadro.className = 'mirino';
    quadro.replaceChildren(...mirino(video));
    guida.replaceChildren('Accendo la fotocamera…');
    conQuadro();
    const lenta = setTimeout(() => { guida.replaceChildren('Se il telefono te lo chiede, tocca «Consenti».'); }, 2000);
    segnale.addEventListener('abort', () => clearTimeout(lenta), { once: true });
    try {
      await s.avviaScanner(video, cerca, { segnale, alGuasto: guasto });
      if (segnale.aborted) return;
      segnaUsata(true);
      guida.replaceChildren(icona('scansiona'), 'Inquadra il codice a barre');
    } catch (e) {
      if (!segnale.aborted) guasto(e);
    } finally {
      clearTimeout(lenta);
    }
  }

  function guasto({ motivo }) {
    if (document.visibilityState === 'hidden') { spegni('sospeso'); return; } // l'ha spenta il telefono: riparte al ritorno
    comincia();
    if (motivo === 'negata') segnaUsata(false);
    mostra('Scansiona', risposta(
      { segno: 'foto-no', titolo: GUASTI[motivo] ?? GUASTI.ferma, testo: 'Scatta una foto al codice a barre: lo leggo da lì.' },
      scattaCodice('primario'), motivo !== 'non-dal-vivo' && bottone('Riprova', 'ricomprerei', '', accendi)), senzaCodice());
    inizio = true;
  }

  async function ricomincia() {
    const segnale = comincia();
    segnaEtichetta(null);
    ignoto = null;
    if (!s.puoDalVivo()) { guasto({ motivo: 'non-dal-vivo' }); return; }
    if (giaUsata()) { accendi(); return; }
    quadroSpento();
    conQuadro();
    const permesso = await s.permesso();
    if (segnale.aborted) return;
    if (permesso === 'denied') guasto({ motivo: 'negata' });
    else if (permesso === 'granted') accendi();
  }

  // ── Il codice ──
  async function cerca(codice) {
    if (codice === cercato) return;
    const segnale = comincia();
    const apri = (voce) => ctx.vai(rotta('scheda', 'catalogo', voce.codice));
    const nota = cercaBottiglia(codice, { dati, vini: ctx.vini, trovato });
    if (nota) { apri(nota.vino); return; }
    cercato = codice;
    mostra('Scansiona', attesa({ segno: 'cerca', testo: 'Cerco questa bottiglia…' }, ricomincia).nodo);
    const esito = await s.cercaCodice(codice, { ctx: dati, segnale }).catch((errore) => ({ errore }));
    if (segnale.aborted) return;
    cercato = null;
    if (esito.esito === 'vino') {
      ricorda(esito.voce);
      apri(esito.voce);
      return;
    }
    if (esito.errore && !(esito.errore instanceof ErroreRete)) console.error(esito.errore);
    const m = spiegaCodice(esito);
    ignoto = esito.esito === 'non-vino' ? null : codice;
    if (m.riprova) mostra('Scansiona', risposta(m, bottone('Riprova', 'ricomprerei', 'primario', () => cerca(codice)), cercaAMano('tonale', { codice })));
    else if (!ignoto) mostra('Scansiona', risposta(m, altraBottiglia('primario'), scattaEtichetta('tonale'), cercaAMano('tonale')));
    else mostra('Scansiona', risposta(m, scattaEtichetta('primario'), cercaAMano('tonale', { codice }), altraBottiglia('')));
  }

  async function daFoto(file) {
    const segnale = comincia();
    mostra('Scansiona', attesa({ segno: 'scansiona', testo: 'Cerco il codice nella foto…' }, ricomincia).nodo);
    const esito = await s.leggiCodiceDaFoto(file, { segnale }).then((codice) => ({ codice }), (errore) => ({ errore }));
    if (segnale.aborted) return;
    if (esito.codice) { cerca(esito.codice); return; }
    const altra = scattaCodice('primario', 'Scatta un’altra foto');
    if (esito.errore) {
      console.error(esito.errore);
      mostra('Scansiona', risposta({ segno: 'foto-no', titolo: 'Non riesco a leggere la foto', testo: 'Prova a scattarla di nuovo.' }, altra, cercaAMano('tonale')));
      return;
    }
    mostra('Scansiona', risposta(
      { segno: 'scansiona', titolo: 'Non vedo un codice a barre', testo: 'Avvicinati finché le strisce riempiono la foto, a fuoco e senza riflessi.' },
      altra, bottone('Leggi l’etichetta da questa foto', 'etichetta', 'tonale', () => daEtichetta(file)), cercaAMano('tonale')));
  }

  // ── L'etichetta ──
  async function daEtichetta(file) {
    const segnale = comincia();
    segnaEtichetta(null); // se no, tornando qui, ricompaiono i nomi della bottiglia di prima
    tieniEtichetta({ file, codice: ignoto });
    const { nodo, aggiorna } = attesa({ segno: 'etichetta', testo: 'Sto leggendo l’etichetta…', conBarra: true }, ricomincia);
    mostra('Scansiona', nodo);
    const avanza = ({ fase, quanto }) => aggiorna(quanto, fase === 'scarico' ? 'Scarico il lettore, circa 6,5 MB' : '');
    const { testo = '', errore } = await s.leggiTesto(file, { segnale, avanza }).then((t) => ({ testo: t }), (e) => ({ errore: e }));
    if (segnale.aborted) return;
    if (errore instanceof ErroreRete) { lettoreNonScaricato(errore, file); return; }
    if (errore) console.error(errore);
    if (candidati(testo)) {
      segnaEtichetta(testo, ignoto);
      tieniEtichetta({ file, codice: ignoto, testo: etichettaLetta() });
      return;
    }
    const m = testo.trim()
      ? { segno: 'non-so', titolo: 'Non riconosco nessun vino', testo: 'Ho letto la foto, ma non trovo zone o uve che conosco. Prova con la parte dove c’è il nome del vino.' }
      : { segno: 'etichetta', titolo: 'Non riesco a leggere l’etichetta', testo: 'Scattala dritta, da vicino, con tanta luce e senza riflessi.' };
    mostra('Scansiona', risposta(m, scattaEtichetta('primario', 'Scatta un’altra foto'), cercaAMano('tonale', { parole: daCercare(testo, dati), codice: ignoto }), altraBottiglia('')));
  }

  // Qui la foto va bene: è mancata la rete. Si riprova con la stessa.
  function lettoreNonScaricato({ tipo }, file) {
    const m = tipo === 'senza-rete'
      ? { segno: 'senza-rete', titolo: 'Sei senza rete', testo: 'Per leggere le etichette la prima volta serve internet. Dopo funziona anche senza.' }
      : { segno: 'non-risponde', titolo: 'Non riesco a scaricare il lettore', testo: 'Serve solo la prima volta. Riprova tra poco.' };
    mostra('Scansiona', risposta(m, bottone('Riprova', 'ricomprerei', 'primario', () => daEtichetta(file)), cercaAMano('tonale', { codice: ignoto }), altraBottiglia('')));
  }

  /** Mostra le ipotesi lette nel testo; falso se non ce ne sono. */
  function candidati(testo) {
    const trovati = estraiCandidati(testo, dati.indiceDen, dati.indiceVit, dati.mappaDen);
    if (!trovati.length) return false;
    mostra('È uno di questi?', ...elencoCandidati(trovati, testo, dati, ignoto, scattaEtichetta('', 'Scatta un’altra foto')));
    // Nella casa, prima della scheda si può salvare la bottiglia. Si guarda al tocco: la casa può arrivare dopo l'elenco.
    contenitore.querySelector('.candidati').addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (a && ctx.casa?.id) a.setAttribute('href', rotta('nuovo', 'etichetta', ...rottaDa(a.getAttribute('href')).parametri));
    });
    return true;
  }

  // ── Vita della pagina ──
  const visibilita = () => {
    if (document.visibilityState === 'hidden') { if (modo === 'scanner') spegni('sospeso'); } else if (modo === 'sospeso') accendi();
  };
  document.addEventListener('visibilitychange', visibilita);
  ctx.segnale.addEventListener('abort', () => {
    document.removeEventListener('visibilitychange', visibilita);
    attivita.abort();
  }, { once: true });

  if (etichettaLetta()) {
    ignoto = history.state.codice ?? null;
    const testo = etichettaLetta();
    const tenuta = etichettaTenuta();
    // La pagina è stata ricaricata, o intanto si è letta un'altra bottiglia: la foto di questa non c'è più, il codice sì.
    if (tenuta?.testo !== testo || tenuta.codice !== ignoto) tieniEtichetta({ file: null, codice: ignoto, testo });
    if (candidati(testo)) return undefined;
  }
  return ricomincia();
}
