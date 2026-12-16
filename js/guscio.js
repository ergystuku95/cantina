// Il guscio dell'app: carica i dati, segue l'indirizzo e disegna la vista giusta.
import { el } from './dom.js';
import { montaIcone } from './icone.js';
import { rottaDa } from './rotte.js';
import { caricaDati } from './dati-vini.js';
import { pagina, tastoHome } from './viste/parti.js';
import * as home from './viste/home.js';
import * as scheda from './viste/scheda.js';
import * as cerca from './viste/cerca.js';
import * as inArrivo from './viste/in-arrivo.js';

/**
 * Ogni vista esporta disegna(contenitore, ctx). Il Contesto ha { dati, utente, casa, vini, assaggi, archivio },
 * la rotta { vista, parametri } e le funzioni vai(rotta, { sostituisci }) e indietro().
 */
export const VISTE = {
  home, scheda, cerca,
  scansiona: inArrivo, assaggio: inArrivo, lista: inArrivo, gusto: inArrivo, insieme: inArrivo,
  stasera: inArrivo, impara: inArrivo, info: inArrivo, accesso: inArrivo,
};
const SERVONO_DATI = new Set(['scheda', 'cerca']);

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

  let turno = 0;
  async function disegna({ resta = false } = {}) {
    const mio = ++turno;
    const rotta = rottaDa(location.hash);
    const ctx = () => ({ ...stato, ...rotta, vai, indietro });
    if (SERVONO_DATI.has(rotta.vista) && !stato.dati) {
      contenitore.replaceChildren(el('p', { class: 'attesa', role: 'status' }, 'Un attimo…'));
      const errore = await dati().then(() => null, (e) => e);
      if (mio !== turno) return; // intanto si è andati altrove
      if (errore) {
        console.error(errore);
        contenitore.replaceChildren(...pagina(ctx(), 'Non riesco a caricare i dati', 'Controlla la rete e riprova.',
          el('button', { type: 'button', class: 'tasto primario', onclick: () => disegna() }, 'Riprova')));
        return;
      }
    }
    try {
      await VISTE[rotta.vista].disegna(contenitore, ctx());
    } catch (e) {
      console.error(e);
      contenitore.replaceChildren(...pagina(ctx(), 'Qualcosa è andato storto', 'Non riesco a mostrare questa pagina.', tastoHome()));
    }
    document.title = rotta.vista === 'home' ? 'Cantina' : `${contenitore.querySelector('h1').textContent} · Cantina`;
    if (resta) contenitore.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    else if (mio > 1) {
      window.scrollTo(0, 0);
      if (!contenitore.contains(document.activeElement)) contenitore.focus({ preventScroll: true });
    }
  }

  montaIcone();
  contenitore.tabIndex = -1;
  numera();
  window.addEventListener('hashchange', () => {
    if (history.state?.passo === undefined) { passo++; numera(); } else passo = history.state.passo;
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
