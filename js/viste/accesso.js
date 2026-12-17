// Entrare, il codice personale, la casa, uscire.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { iniziale, nomeDi, NOME_MAX, pulisciNome } from '../persone.js';
import { bottone, indietro, pagina } from './parti.js';
import { risposta } from './scansiona-parti.js';
import { modulo, spiegaErrore } from './accesso-modulo.js';
import { NON_SALVATO, segnaGuasto } from './casa-parti.js';

export const personali = ['utente', 'casa', 'accesso'];

const unAttimo = () => el('p', { class: 'attesa', role: 'status' }, 'Un attimo…');

/** Il codice con il tasto per copiarlo. Se il telefono non lascia copiare, lo si seleziona. */
function codicePersonale(uid) {
  const codice = el('code', { class: 'codice' }, uid);
  const detto = el('p', { class: 'nota', role: 'status' });
  const copia = bottone('Copia', 'copia', 'primario', async () => {
    try {
      await navigator.clipboard.writeText(uid);
      copia.replaceChildren(icona('spunta'), 'Copiato');
      detto.replaceChildren();
    } catch {
      document.getSelection().selectAllChildren(codice);
      detto.replaceChildren('Tieni premuto sul codice per copiarlo.');
    }
  });
  return { testo: el('p', {}, 'Il tuo codice personale: ', codice), detto, copia };
}

function conCodice(segno, titolo, spiega, uid, ...altri) {
  const { testo, detto, copia } = codicePersonale(uid);
  const frase = el('p', {}, spiega);
  return el('section', { class: 'riquadro risposta' }, icona(segno, 'xg'), titolo ? [el('h2', {}, titolo), frase, testo] : [testo, frase], detto,
    el('div', { class: 'tasti' }, copia, altri));
}

const campoNome = (valore) => el('div', { class: 'campo' },
  el('label', { class: 'etichetta-campo', for: 'nome' }, icona('da-solo'), 'Come ti chiami?'),
  el('input', { id: 'nome', name: 'nome', type: 'text', value: valore, maxlength: NOME_MAX, autocomplete: 'given-name', autocapitalize: 'words', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' }));

/** Il proprio nome, da scrivere o cambiare. Il tasto dice se quello che si legge è già salvato. */
function ilMioNome(ctx) {
  let salvato = nomeDi(ctx.casa, ctx.utente.uid);
  const gruppo = campoNome(salvato ?? '');
  const input = gruppo.querySelector('input');
  const guasto = el('p', { class: 'errore', role: 'alert' });
  const tasto = el('button', { type: 'submit', class: 'tasto tonale' });
  const aggiorna = () => {
    const uguale = pulisciNome(input.value) === salvato;
    tasto.disabled = uguale;
    tasto.replaceChildren(...(uguale && salvato ? [icona('spunta'), 'Salvato'] : ['Salva']));
  };
  async function salva(e) {
    e.preventDefault();
    if (tasto.disabled) return;
    guasto.replaceChildren();
    tasto.disabled = true;
    try {
      const nome = pulisciNome(input.value);
      await ctx.archivio.salvaNome(ctx.casa.id, ctx.utente.uid, nome);
      salvato = nome;
    } catch (errore) {
      segnaGuasto(errore);
      guasto.replaceChildren(icona('attenzione'), NON_SALVATO);
    }
    aggiorna();
  }
  input.addEventListener('input', aggiorna);
  aggiorna();
  return el('form', { class: 'mio-nome', onsubmit: salva }, gruppo, el('p', { class: 'nota' }, 'Lo legge solo chi è nella casa, accanto ai tuoi voti.'), guasto, tasto);
}

function senzaCasa(ctx) {
  const nome = campoNome('');
  const guasto = el('p', { class: 'errore', role: 'alert' });
  const crea = bottone('Crea la casa', 'in-casa', 'tonale', async () => {
    guasto.replaceChildren();
    crea.disabled = true;
    crea.replaceChildren('Creo la casa…');
    try {
      await ctx.accesso.creaCasa(nome.querySelector('input').value); // la casa arriva da sola, e la pagina si ridisegna
    } catch (e) {
      if (e?.code === 'permission-denied') {
        const chiedi = risposta({ segno: 'con-amici', titolo: 'La casa la crea l’altra persona', testo: 'Mandale il codice qui sopra.' });
        sezione.replaceWith(chiedi);
        chiedi.querySelector('h2').focus({ preventScroll: true });
        return;
      }
      guasto.replaceChildren(icona('attenzione'), spiegaErrore(e));
      crea.disabled = false;
      crea.replaceChildren(icona('in-casa'), 'Crea la casa');
    }
  });
  const sezione = risposta({ segno: 'in-casa', titolo: 'Se no, crea tu la casa', testo: 'Tiene insieme la lista, i vini e i voti di tutti e due.' }, nome, guasto, crea);
  return el('div', {},
    conCodice('codice-personale', 'L’altra persona ha già la casa?', 'Mandale questo codice. Quando ti aggiunge, questa pagina si aggiorna da sola.', ctx.utente.uid), sezione);
}

function laCasa(ctx) {
  const { casa, utente } = ctx;
  const riprova = () => bottone('Riprova', 'ricomprerei', '', () => ctx.accesso.riprova());
  if (ctx.accesso?.stato === 'guasto') {
    return risposta({ segno: 'non-risponde', titolo: 'Non riesco ad aprire i dati della casa', testo: 'Tocca Riprova: l’app si ricarica.' }, riprova());
  }
  if (!casa) return senzaCasa(ctx);
  if (casa.negato) {
    return conCodice('codice-personale', null, 'Mandalo a chi gestisce l’app. Quando ti risponde, tocca Riprova.', utente.uid, riprova());
  }
  if (casa.senzaRete) {
    return risposta({ segno: 'senza-rete', titolo: 'Serve la rete la prima volta', testo: 'Poi funziona anche senza. Quando la rete torna, questa pagina si aggiorna da sola.' });
  }
  if (casa.errore) return risposta({ segno: 'non-risponde', titolo: 'Non riesco a leggere la casa', testo: 'Riprova tra poco.' }, riprova());
  if (!casa.id) return unAttimo();
  const sola = casa.membri.length === 1;
  return el('section', { class: 'riquadro' }, el('div', { class: 'casa' }, icona('in-casa', 'g'),
    el('div', {}, el('p', {}, el('b', {}, 'La casa è pronta'), sola ? 'Per ora ci sei solo tu.' : 'Siete in due.'),
      sola && el('a', { class: 'collegamento', href: rotta('info') }, 'Aggiungi l’altra persona', icona('avanti', 'm')))), ilMioNome(ctx));
}

/** "Esci", con una domanda se ci sono modifiche che il server non ha ancora: uscendo si perderebbero. */
function uscita(ctx) {
  const zona = el('div', { class: 'uscita' });
  const esci = () => { zona.replaceChildren(unAttimo()); return ctx.accesso.esci(); };
  const inizio = () => zona.replaceChildren(bottone('Esci', 'esci', '', async () => {
    zona.replaceChildren(unAttimo());
    if (!await ctx.accesso.inSospeso()) { esci(); return; }
    const domanda = risposta({ segno: 'attenzione', titolo: 'Esci lo stesso?', testo: 'Alcune modifiche non sono ancora arrivate al server: se esci adesso le perdi.' },
      bottone('Resta', null, 'primario', inizio), bottone('Esci lo stesso', 'esci', '', esci));
    zona.replaceChildren(domanda);
    domanda.querySelector('h2').focus();
  }));
  inizio();
  return zona;
}

export function disegna(contenitore, ctx) {
  const { utente, accesso } = ctx;
  if (utente) {
    contenitore.replaceChildren(
      indietro(ctx), el('h1', {}, 'Il tuo account'),
      utente.email ? el('p', { class: 'account' }, el('span', { class: 'persona', 'aria-hidden': 'true' }, iniziale(nomeDi(ctx.casa, utente.uid) ?? utente.email)), utente.email) : '',
      laCasa(ctx), uscita(ctx));
  } else if (!accesso) contenitore.replaceChildren(indietro(ctx), el('h1', {}, 'Accesso'), el('p', {}, 'L’accesso arriva presto.'));
  else if (accesso.stato === 'in-arrivo') contenitore.replaceChildren(indietro(ctx), el('h1', {}, 'Accesso'), unAttimo());
  else if (accesso.stato === 'guasto') {
    contenitore.replaceChildren(...pagina(ctx, 'Non riesco ad aprire l’accesso', 'Controlla la rete e riprova. Scansionare e cercare funziona lo stesso.',
      bottone('Riprova', 'ricomprerei', 'primario', () => accesso.riprova())));
  } else modulo(contenitore, ctx);
}
