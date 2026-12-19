// Il guscio dell'app: carica i dati, segue l'indirizzo e disegna la vista giusta.
import { el, intitola } from './dom.js';
import { icona, montaIcone } from './icone.js';
import { rottaDa } from './rotte.js';
import { caricaDati } from './dati-vini.js';
import { sulPc } from './config.js';
import { quandoLibero, ricorda } from './ridisegna.js';
import { togliBozze } from './bozze.js';
import { tieniEtichetta } from './etichetta-letta.js';
import { pagina, tastoHome } from './viste/parti.js';
import { togliAnnulla } from './viste/casa-parti.js';
import * as home from './viste/home.js';
import * as scheda from './viste/scheda.js';
import * as cerca from './viste/cerca.js';
import * as scansiona from './viste/scansiona.js';
import * as accesso from './viste/accesso.js';
import * as lista from './viste/lista.js';
import * as correggi from './viste/correggi.js';
import * as nuovo from './viste/nuovo.js';
import * as modifica from './viste/modifica.js';
import * as assaggio from './viste/assaggio.js';
import * as gusto from './viste/gusto.js';
import * as insieme from './viste/insieme.js';
import * as stasera from './viste/stasera.js';
import * as impara from './viste/impara.js';
import * as info from './viste/info.js';

/**
 * Ogni vista esporta disegna(contenitore, ctx). Il Contesto ha { dati, utente, casa, vini, assaggi, caricati,
 * archivio, accesso }, la rotta { vista, parametri }, le funzioni vai(rotta, { sostituisci }), indietro() e rinfresca(), che ridisegna
 * la pagina appena nessuno tocca o scrive, e `segnale`, un AbortSignal che scatta quando si lascia la pagina: lì una vista spegne la fotocamera o
 * ferma quello che ha in corso.
 *
 * I dati sono quelli del momento in cui si leggono: `ctx.vini` è sempre l'elenco di adesso. Si è nella casa se c'è `ctx.casa?.id`.
 * Una vista che li mostra esporta anche `personali`, i nomi di quelli che usa (per esempio ['casa', 'vini']): quando ne cambia
 * uno si ridisegna da sola, con un `segnale` nuovo. Chi non lo fa (Scansiona, Cerca) resta com'è. Tra questi c'è anche 'dati', il catalogo,
 * per chi si mostra senza aspettarlo e lo usa quando arriva.
 */
export const VISTE = {
  home, scheda, cerca, scansiona, accesso, lista, correggi, nuovo, modifica, assaggio,
  gusto, insieme, stasera, impara, info,
};
const SERVONO_DATI = new Set(['scheda', 'cerca', 'scansiona', 'lista', 'correggi', 'nuovo', 'modifica', 'assaggio', 'gusto', 'insieme', 'stasera']);

/** `apriSessione({ alCambio, alGuasto })`: accesso e archivio, da caricare dopo il primo disegno; senza, l'app funziona lo stesso. */
export async function avvia({ carica = caricaDati, apriSessione = null } = {}) {
  const contenitore = document.getElementById('vista');
  const stato = {
    dati: null, utente: null, casa: null, vini: [], assaggi: [], caricati: false, archivio: null,
    accesso: apriSessione && { stato: 'in-arrivo' }, // null: l'accesso non c'è
  };

  // Un solo scaricamento alla volta; se fallisce, il prossimo che ne ha bisogno riprova.
  let caricamento = null;
  const dati = () => (caricamento ??= carica().then((d) => alCambio({ dati: d }), (e) => { caricamento = null; throw e; }));

  // Ogni pagina della cronologia ha il suo numero. La 0 è quella da cui si è entrati: lì Indietro porta alla home.
  let passo = history.state?.passo ?? 0;
  // `da`: l'indirizzo della pagina prima, per chi deve sapere se tornare indietro o andare avanti.
  const numera = (altro) => history.replaceState({ passo, ...altro }, '');
  const indietro = () => (passo > 0 ? history.back() : vai('#home'));
  function vai(rotta, { sostituisci = false } = {}) {
    if (!sostituisci) { location.hash = rotta; return; }
    const prima = rottaDa(location.hash).vista;
    history.replaceState(history.state, '', rotta);
    altezze.delete(passo);
    disegna({ resta: rottaDa(rotta).vista === prima });
  }

  const altezze = new Map(); // passo → dove si era nella pagina
  let turno = 0;
  let pronta = false; // la pagina di adesso è disegnata
  let interruttore = null;
  let invecchiata = false; // i dati personali sono cambiati e la pagina non lo mostra ancora
  /** `resta`: stessa pagina, si resta dove si è. `rimetti`: la funzione di ricorda(), quando la pagina si ridisegna da sola. */
  async function disegna({ resta = false, rimetti = null } = {}) {
    const mio = ++turno;
    pronta = false;
    invecchiata = false;
    interruttore?.abort();
    interruttore = new AbortController();
    const { signal: segnale } = interruttore;
    const rotta = rottaDa(location.hash);
    const ctx = () => {
      const c = { ...rotta, vai, indietro, rinfresca: invecchia, segnale };
      for (const campo of Object.keys(stato)) Object.defineProperty(c, campo, { enumerable: true, get: () => stato[campo] });
      return c;
    };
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
    intitola(rotta.vista !== 'home' && nodo.querySelector('h1').textContent);
    if (rimetti) rimetti();
    else if (resta) nodo.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    else if (mio > 1) {
      window.scrollTo(0, altezze.get(passo) ?? 0);
      if (!nodo.contains(document.activeElement)) contenitore.focus({ preventScroll: true });
    }
    pronta = true;
    rinfresca(); // se intanto è cambiato qualcosa
  }

  // ── I dati personali ──
  const rinfresca = quandoLibero(contenitore, () => { if (invecchiata && pronta) disegna({ rimetti: ricorda(contenitore) }); });
  const invecchia = () => { invecchiata = true; rinfresca(); };
  function alCambio(campi) {
    Object.assign(stato, campi);
    if (campi.utente === null) { // di chi esce non resta niente
      striscia.replaceChildren();
      togliAnnulla();
      togliBozze();
      tieniEtichetta(null);
      stasera.dimentica();
      info.dimentica();
    }
    if (!VISTE[rottaDa(location.hash).vista].personali?.some((c) => c in campi)) return;
    invecchia();
  }
  const striscia = el('div', { class: 'striscia', role: 'alert' });
  function alGuasto({ azione }) {
    striscia.replaceChildren(icona('attenzione'),
      el('p', {}, azione === 'salvare' ? 'Una modifica non è stata salvata. Controlla e riprova.' : 'Non riesco ad aggiornare i dati della casa. Chiudi l’app e riaprila.'),
      el('button', { type: 'button', class: 'tasto', onclick: () => striscia.replaceChildren() }, 'Chiudi'));
  }

  montaIcone();
  document.body.append(striscia);
  contenitore.tabIndex = -1;
  numera();
  history.scrollRestoration = 'manual'; // al punto giusto ci riporta disegna(), quando la pagina c'è
  window.addEventListener('hashchange', (e) => {
    if (pronta) altezze.set(passo, window.scrollY);
    if (history.state?.passo === undefined) { passo++; numera({ da: new URL(e.oldURL).hash }); altezze.delete(passo); } else passo = history.state.passo;
    disegna();
  });
  dati().catch(() => {}); // si porta avanti mentre si guarda la home; l'errore lo mostra la vista che ne ha bisogno
  await disegna();
  if (!apriSessione) return;
  try {
    await apriSessione({ alCambio, alGuasto });
  } catch (e) {
    console.error('Accesso:', e?.code ?? e); // il resto dell'app va avanti
    alCambio({ accesso: { stato: 'guasto', riprova: () => location.reload() } });
  }
}

/** Il service worker, per usare l'app senza rete. In prova sul PC no, se non con ?sw=1: si vedrebbero file vecchi. */
export async function offline({ hostname, search }, sw) {
  if (!sw) return;
  const inProva = sulPc(hostname) && new URLSearchParams(search).get('sw') !== '1';
  if (inProva) await (await sw.getRegistration('./'))?.unregister();
  else await sw.register('./sw.js', { scope: './' });
}
