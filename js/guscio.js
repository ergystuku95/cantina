// Il guscio dell'app: carica i dati, segue l'indirizzo e disegna la vista giusta.
import { el } from './dom.js';
import { montaIcone } from './icone.js';
import { rottaDa } from './rotte.js';
import { caricaDati } from './dati-vini.js';
import { pagina, tastoHome } from './viste/parti.js';
import * as home from './viste/home.js';
import * as scheda from './viste/scheda.js';
import * as cerca from './viste/cerca.js';
import * as scansiona from './viste/scansiona.js';
import * as inArrivo from './viste/in-arrivo.js';

/**
 * Ogni vista esporta disegna(contenitore, ctx). Il Contesto ha { dati, utente, casa, vini, assaggi, archivio },
 * la rotta { vista, parametri }, le funzioni vai(rotta, { sostituisci }) e indietro(), e `segnale`, un AbortSignal che
 * scatta quando si lascia la pagina: lì una vista spegne la fotocamera o ferma quello che ha in corso.
 */
export const VISTE = {
  home, scheda, cerca, scansiona,
  assaggio: inArrivo, lista: inArrivo, gusto: inArrivo, insieme: inArrivo,
  stasera: inArrivo, impara: inArrivo, info: inArrivo, accesso: inArrivo,
};
const SERVONO_DATI = new Set(['scheda', 'cerca', 'scansiona']);

export async function avvia({ carica = caricaDati } = {}) {
  const contenitore = document.getElementById('vista');
  const stato = { dati: null, utente: null, casa: null, vini: [], assaggi: [], archivio: null };

  // Un solo scaricamento alla volta; se fallisce, il prossimo che ne ha bisogno riprova.
  let caricamento = null;
  const dati = () => (caricamento ??= carica().then((d) => { stato.dati = d; }, (e) => { caricamento = null; throw e; }));

  // Ogni pagina della cronologia ha il suo numero. La 0 è quella da cui si è entrati: lì Indietro porta alla home.
  let passo = history.state?.passo ?? 0;
  const numera = () => history.replaceState({ passo }, '');
  const indietro = () => (passo > 0 ? history.back() : vai('#home'));
  function vai(rotta, { sostituisci = false } = {}) {
    if (!sostituisci) { location.hash = rotta; return; }
    history.replaceState(history.state, '', rotta);
    disegna({ resta: true });
  }

  const altezze = new Map(); // passo → dove si era nella pagina
  let turno = 0;
  let pronta = false; // la pagina di adesso è disegnata
  let interruttore = null;
  async function disegna({ resta = false } = {}) {
    const mio = ++turno;
    pronta = false;
    interruttore?.abort();
    interruttore = new AbortController();
    const { signal: segnale } = interruttore;
    const rotta = rottaDa(location.hash);
    const ctx = () => ({ ...stato, ...rotta, vai, indietro, segnale });
    // Ogni disegno ha il suo nodo: una vista che finisce tardi scrive in uno già staccato.
    const nodo = el('div');
    contenitore.replaceChildren(nodo);
    if (SERVONO_DATI.has(rotta.vista) && !stato.dati) {
      nodo.replaceChildren(el('p', { class: 'attesa', role: 'status' }, 'Un attimo…'));
      const errore = await dati().then(() => null, (e) => e);
      if (mio !== turno) return; // intanto si è andati altrove
      if (errore) {
        console.error(errore);
        nodo.replaceChildren(...pagina(ctx(), 'Non riesco a caricare i dati', 'Controlla la rete e riprova.',
          el('button', { type: 'button', class: 'tasto primario', onclick: () => disegna() }, 'Riprova')));
        return;
      }
    }
    try {
      await VISTE[rotta.vista].disegna(nodo, ctx());
    } catch (e) {
      if (mio !== turno) return;
      console.error(e);
      nodo.replaceChildren(...pagina(ctx(), 'Qualcosa è andato storto', 'Non riesco a mostrare questa pagina.', tastoHome()));
    }
    if (mio !== turno) return;
    document.title = rotta.vista === 'home' ? 'Cantina' : `${nodo.querySelector('h1').textContent} · Cantina`;
    if (resta) nodo.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    else if (mio > 1) {
      window.scrollTo(0, altezze.get(passo) ?? 0);
      if (!nodo.contains(document.activeElement)) contenitore.focus({ preventScroll: true });
    }
    pronta = true;
  }

  montaIcone();
  contenitore.tabIndex = -1;
  numera();
  history.scrollRestoration = 'manual'; // al punto giusto ci riporta disegna(), quando la pagina c'è
  window.addEventListener('hashchange', () => {
    if (pronta) altezze.set(passo, window.scrollY);
    if (history.state?.passo === undefined) { passo++; numera(); altezze.delete(passo); } else passo = history.state.passo;
    disegna();
  });
  dati().catch(() => {}); // si porta avanti mentre si guarda la home; l'errore lo mostra la vista che ne ha bisogno
  await disegna();
}

/** Il service worker, per usare l'app senza rete. In prova sul PC no, se non con ?sw=1: si vedrebbero file vecchi. */
export async function offline({ hostname, search }, sw) {
  if (!sw) return;
  const inProva = ['localhost', '127.0.0.1'].includes(hostname) && new URLSearchParams(search).get('sw') !== '1';
  if (inProva) await (await sw.getRegistration('./'))?.unregister();
  else await sw.register('./sw.js', { scope: './' });
}
