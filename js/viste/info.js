// "Info": da dove vengono i dati, la copia dei propri, chi aggiungere alla casa.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { dataEstesa, oggi } from '../assaggio.js';
import { altro } from '../persone.js';
import { bottone, indietro, riquadro } from './parti.js';
import { risposta } from './scansiona-parti.js';
import { segnaGuasto } from './casa-parti.js';

export const personali = ['dati', 'utente', 'casa', 'accesso', 'caricati'];

const NON_RIUSCITO = 'Non ci sono riuscito. Controlla la rete e riprova.';
const errore = (testo) => [icona('attenzione'), testo];

// ── Aggiungere l'altra persona ──
const CODICE = /^[A-Za-z0-9]{28}$/;

const fatto = () => el('div', { class: 'riquadro risposta' }, icona('con-amici', 'xg'), el('h2', { tabindex: '-1' }, 'Fatto: ora siete in due.'), ' ',
  el('p', {}, 'L’altra persona vede la casa appena apre l’app.'));

// Quello che si è scritto e a che punto si è: la pagina può ridisegnarsi in ogni momento, e non si deve ricominciare.
// { pagina, codice, errore, fase: 'scrive' | 'conferma' | 'manda', da: quando è arrivata la domanda, rifai: ridisegna la zona che si vede }
let inCorso = null;
/** Chi esce dall'account non lascia il codice a chi entra dopo. */
export const dimentica = () => { inCorso = null; };

const DOPPIO_TOCCO_MS = 500; // "Sì, aggiungi" sta dove stava "Aggiungi alla casa": il secondo di due tocchi non conferma

/** Il codice dell'altra persona, una conferma, e com'è andata. Che è andata bene si scrive con la pagina: resta anche se arriva la casa nuova. */
function aggiungi(ctx) {
  const pagina = history.state?.passo;
  if (!inCorso || inCorso.pagina !== pagina) inCorso = { pagina, codice: '', errore: null, fase: 'scrive' };
  const a = inCorso;
  const zona = el('section', { 'data-aggiungi-membro': '', 'aria-label': 'Aggiungi alla casa' });
  const campo = el('input', { id: 'codice-membro', name: 'codice-membro', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
    value: a.codice, oninput: () => { a.codice = campo.value; } });
  const codice = () => a.codice.replace(/\s/g, '');
  const passa = (fase, errore = null) => { Object.assign(a, { fase, errore }); a.rifai(); };

  const modulo = () => el('form', { class: 'riquadro', novalidate: true, onsubmit: controlla }, el('h2', {}, icona('crea-account'), 'Aggiungi alla casa'),
    el('p', {}, 'Chiedi all’altra persona il suo codice personale: lo trova nell’app, in «Il tuo account».'),
    el('div', { class: 'campo' }, el('label', { class: 'etichetta-campo', for: 'codice-membro' }, icona('codice-personale'), 'Il suo codice'), campo),
    el('p', { class: 'errore', role: 'alert' }, a.errore && errore(a.errore)), el('button', { type: 'submit', class: 'tasto primario' }, 'Aggiungi alla casa'));
  function domanda() {
    const manda = a.fase === 'manda';
    const si = bottone(manda ? 'Un attimo…' : 'Sì, aggiungi', manda ? null : 'spunta', 'primario', () => { if (Date.now() - a.da >= DOPPIO_TOCCO_MS) invia(); });
    const no = bottone('Annulla', null, '', () => passa('scrive'));
    si.disabled = no.disabled = manda;
    return risposta({ segno: 'con-amici', titolo: 'Aggiungere questa persona?', testo: 'Vedrà la lista e i tuoi voti. Poi dall’app non si può togliere.' }, si, no);
  }
  const mostra = () => zona.replaceChildren(history.state?.aggiunta ? fatto() : a.fase === 'scrive' ? modulo() : domanda());
  a.rifai = () => { mostra(); (a.fase === 'scrive' && !history.state?.aggiunta ? campo : zona.querySelector('h2')).focus(); };

  function controlla(e) {
    e.preventDefault();
    if (!CODICE.test(codice())) { passa('scrive', 'Il codice ha 28 lettere e numeri: copialo tutto.'); return; }
    if (codice() === ctx.utente.uid) { passa('scrive', 'È il tuo codice: serve quello dell’altra persona.'); return; }
    a.da = Date.now();
    passa('conferma');
  }
  async function invia() {
    passa('manda');
    const quiAncora = () => inCorso === a && history.state?.passo === pagina; // se no si è andati altrove, o si è usciti
    try {
      await ctx.archivio.aggiungiMembro(ctx.casa.id, codice());
    } catch (e) {
      segnaGuasto(e);
      const testo = e?.code === 'permission-denied' ? 'Questo codice non è ancora autorizzato.' : NON_RIUSCITO;
      if (quiAncora()) passa('scrive', testo); else Object.assign(a, { fase: 'scrive', errore: testo });
      return;
    }
    if (!quiAncora()) return;
    dimentica();
    history.replaceState({ ...history.state, aggiunta: true }, '');
    if (document.querySelector('[data-aggiungi-membro]')) a.rifai(); else ctx.rinfresca(); // la casa nuova può essere arrivata prima della risposta
  }
  mostra();
  return zona;
}

// ── La copia dei propri dati ──
/**
 * Sul telefono il foglio di condivisione ("Salva su File"), se no un file scaricato. Il foglio si apre solo subito dopo un tocco: se
 * preparando il file è passato troppo tempo dà NotAllowedError, e ci vuole un tocco nuovo. `dalTocco`: il file c'era già, se dice di no
 * non è per il tempo.
 */
async function consegna(file, dalTocco) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name !== 'NotAllowedError' || !dalTocco) throw e; }
  }
  el('a', { href: URL.createObjectURL(file), download: file.name }).click(); // è piccolo: lo libera il browser quando si chiude l'app
}

function iMieiDati(ctx) {
  const guasto = el('p', { class: 'errore', role: 'alert' });
  const detto = el('p', { class: 'nota', role: 'status' });
  let file = null;
  const tasto = bottone('Scarica i miei dati', 'scarica', 'tonale', async () => {
    guasto.replaceChildren();
    detto.replaceChildren();
    tasto.disabled = true;
    try {
      const pronto = file !== null;
      file ??= new File([JSON.stringify(await ctx.archivio.esporta(ctx.casa.id, ctx.utente.uid), null, 2)], `cantina-${oggi()}.json`, { type: 'application/json' });
      await consegna(file, pronto);
      file = null;
      detto.replaceChildren('Fatto.');
    } catch (e) {
      if (e?.name === 'NotAllowedError') detto.replaceChildren('Il file è pronto: tocca di nuovo per salvarlo.');
      else {
        file = null;
        if (e?.name !== 'AbortError') { segnaGuasto(e); guasto.replaceChildren(...errore(NON_RIUSCITO)); } // AbortError: ha chiuso il foglio
      }
    }
    tasto.replaceChildren(icona('scarica'), file ? 'Salva il file' : 'Scarica i miei dati');
    tasto.disabled = false;
  });
  return el('section', { class: 'riquadro miei-dati', 'aria-labelledby': 't-miei' }, el('h2', { id: 't-miei' }, icona('lista'), 'I tuoi dati'), ' ',
    el('p', {}, `Un file con i vini della casa, i tuoi assaggi e il tuo nome.${altro(ctx.casa, ctx.utente.uid) ? ' Il nome e i voti dell’altra persona non ci sono.' : ''}`), guasto, tasto, detto);
}

// ── Le fonti ──
const fuori = (href, testo) => el('a', { class: 'collegamento', href, target: '_blank', rel: 'noopener noreferrer' }, testo);

function fonti(dati) {
  const { vini, aggiornato } = dati?.meta ?? {};
  const fonte = (nome, testi, ...link) => [el('h3', { class: 'gruppo-titolo' }, nome), ' ', testi.filter(Boolean).map((t) => [el('p', {}, t), ' ']), link.length > 0 && el('p', { class: 'link' }, link.map((l) => [l, ' ']))];
  return riquadro('fonti', 'fonti', 'Da dove vengono i dati',
    fonte('Vini', ['Dati: Open Food Facts, licenza ODbL. Il catalogo dell’app deriva da questi dati e ha la stessa licenza.',
      aggiornato && `Ci sono ${vini.toLocaleString('it-IT', { useGrouping: 'always' })} vini, aggiornati il ${dataEstesa(aggiornato)}.`],
    fuori('https://world.openfoodfacts.org/', 'Open Food Facts'), fuori('https://opendatacommons.org/licenses/odbl/1-0/', 'Licenza ODbL')),
    fonte('Foto delle bottiglie', ['Open Food Facts, licenza CC BY-SA.'], fuori('https://creativecommons.org/licenses/by-sa/3.0/deed.it', 'Licenza CC BY-SA')),
    fonte('Denominazioni', ['L’elenco viene da Wikipedia, dai siti delle Regioni (per esempio Piemonte e Lombardia), da Federdoc, Quattrocalici e altri siti del vino. Non è l’elenco ufficiale del Ministero.']),
    fonte('Schede e prezzi', ['Sono indicativi: scritti con l’aiuto di Claude, un’intelligenza artificiale, e controllati sulle fonti che trovi in ogni scheda.']),
    fonte('X-Wines', ['de Azambuja, R.X.; Morais, A.J.; Filipe, V. X-Wines: A Wine Dataset for Recommender Systems and Machine Learning. Big Data Cogn. Comput. 2023, 7, 20'],
      fuori('https://doi.org/10.3390/bdcc7010020', 'Apri l’articolo')),
    fonte('Icone', ['Lucide, licenza ISC. Alcune sono ridisegnate nello stesso stile.'], fuori('https://lucide.dev/', 'Lucide')));
}

/** La versione è nel nome della copia che tiene il service worker. Se ce n'è una in arrivo è la seconda. */
async function versione(riga) {
  const nomi = await globalThis.caches?.keys().catch(() => []) ?? [];
  const nome = nomi.map((n) => n.match(/^cantina-(?!ocr-)(.+)$/)?.[1]).find(Boolean);
  if (nome) riga.replaceChildren(`Versione ${/^[0-9a-f]{40}$/.test(nome) ? nome.slice(0, 7) : nome}`);
}

export function disegna(contenitore, ctx) {
  const { casa, utente, accesso } = ctx;
  const inCasa = Boolean(casa?.id && ctx.caricati);
  const riga = el('p', { class: 'nota versione' });
  contenitore.replaceChildren(...[
    indietro(ctx), el('h1', {}, 'Info'),
    inCasa && (casa.membri.length === 1 || history.state?.aggiunta) && aggiungi(ctx),
    inCasa && iMieiDati(ctx),
    fonti(ctx.dati),
    accesso && accesso.stato !== 'in-arrivo' && el('a', { class: 'tasto', href: rotta('accesso') }, icona(utente ? 'da-solo' : 'accedi'), utente ? 'Il tuo account' : 'Accedi'),
    riga,
  ].filter(Boolean));
  versione(riga);
}
