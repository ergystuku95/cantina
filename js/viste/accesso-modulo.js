// Il modulo per entrare o creare l'account. Email e password restano nei loro campi: mai in console, nell'indirizzo o nei messaggi.
import { el, intitola } from '../dom.js';
import { icona } from '../icone.js';
import { bottone, indietro } from './parti.js';

const MINIMO = 8;
const SPAM = 'Se l’indirizzo è registrato, trovi un’email per cambiare la password. Guarda anche nello spam.';
const RETE = new Set(['auth/network-request-failed', 'auth/timeout', 'unavailable', 'deadline-exceeded']);
// Quale dei due è sbagliato non si dice: aiuterebbe chi prova a indovinare.
const CREDENZIALI = 'Email o password sbagliate.';
const FRASI = {
  'auth/invalid-credential': CREDENZIALI, 'auth/wrong-password': CREDENZIALI, 'auth/user-not-found': CREDENZIALI, 'auth/user-disabled': CREDENZIALI,
  'auth/invalid-email': 'Controlla l’email: sembra scritta male.',
  'auth/email-already-in-use': 'C’è già un account con questa email: tocca «Ho già un account».',
  'auth/admin-restricted-operation': 'Non si possono creare nuovi account.',
  'auth/weak-password': 'Password troppo facile: prova con una più lunga.',
  'auth/too-many-requests': 'Troppi tentativi. Aspetta qualche minuto e riprova.',
};

export const mancaRete = (e) => RETE.has(e?.code);

/** L'errore in italiano. In console va solo il codice: il resto dell'errore può contenere l'email. */
export function spiegaErrore(e) {
  if (mancaRete(e)) return navigator.onLine === false ? 'Sei senza rete: qui serve internet.' : 'Non riesco a raggiungere il server. Riprova tra poco.';
  if (FRASI[e?.code]) return FRASI[e.code];
  console.error('Accesso:', e?.code ?? e?.name);
  return 'Qualcosa è andato storto. Riprova.';
}

const gruppo = (id, testo, segno, ...figli) => el('div', { class: 'gruppo' },
  el('label', { class: 'etichetta-campo', for: id }, icona(segno), testo), figli);

const MODI = {
  entra: { titolo: 'Accedi', tasto: 'Entra', segno: 'accedi', attesa: 'Entro…', riempi: 'current-password', azione: 'entra', altro: 'crea', cambia: 'Crea account', segnoAltro: 'crea-account' },
  crea: { titolo: 'Crea account', tasto: 'Crea account', segno: 'crea-account', attesa: 'Creo l’account…', riempi: 'new-password', azione: 'registra', altro: 'entra', cambia: 'Ho già un account', segnoAltro: 'accedi' },
};

export function modulo(contenitore, ctx, modo = 'entra', scritta = '') {
  const m = MODI[modo];
  const email = el('input', {
    id: 'email', name: 'email', type: 'email', inputmode: 'email', autocomplete: 'username', required: true,
    autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next',
  });
  email.value = scritta;
  const password = el('input', {
    id: 'password', name: 'password', type: 'password', autocomplete: m.riempi, required: true, minlength: modo === 'crea' && MINIMO,
    autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-describedby': modo === 'crea' && 'regola',
  });
  const occhio = el('button', {
    type: 'button', 'aria-label': 'Mostra la password', 'aria-pressed': 'false',
    onclick: () => {
      const mostra = password.type === 'password';
      password.type = mostra ? 'text' : 'password';
      occhio.setAttribute('aria-pressed', String(mostra));
      occhio.replaceChildren(icona(mostra ? 'nascondi' : 'vedi'));
    },
  }, icona('vedi'));

  const guasto = el('p', { class: 'errore', role: 'alert' });
  const nota = el('p', { class: 'nota', role: 'status' });
  const invio = el('button', { type: 'submit', class: 'tasto primario' });
  const pronto = () => { invio.disabled = false; invio.replaceChildren(icona(m.segno), m.tasto); };
  const dice = (testo) => guasto.replaceChildren(...(testo ? [icona('attenzione'), testo] : []));
  /** L'email scritta, o null dopo aver detto che manca. */
  function emailScritta() {
    const v = email.value.trim();
    if (/^\S+@\S+\.\S+$/.test(v)) return v;
    dice('Scrivi la tua email per intero.');
    return null;
  }

  async function invia(e) {
    e.preventDefault();
    if (invio.disabled) return;
    nota.replaceChildren();
    const chi = emailScritta();
    if (!chi) return;
    if (!password.value) { dice('Scrivi la password.'); return; }
    if (modo === 'crea' && password.value.length < MINIMO) { dice(`La password deve avere almeno ${MINIMO} caratteri.`); return; }
    dice('');
    invio.disabled = true;
    invio.replaceChildren(m.attesa);
    document.activeElement?.blur?.(); // via la tastiera: copre i messaggi
    try {
      await ctx.accesso[m.azione](chi, password.value); // se va bene cambia `utente`, e la pagina si ridisegna
    } catch (errore) {
      dice(spiegaErrore(errore));
      pronto();
    }
  }

  async function dimenticata() {
    nota.replaceChildren();
    const chi = emailScritta();
    if (!chi) return;
    dice('');
    nota.replaceChildren('Un attimo…');
    const errore = await ctx.accesso.recupera(chi).then(() => null, (x) => x);
    if (mancaRete(errore)) { nota.replaceChildren(); dice(spiegaErrore(errore)); } else nota.replaceChildren(SPAM);
  }

  pronto();
  contenitore.replaceChildren(
    indietro(ctx),
    el('h1', { tabindex: '-1' }, m.titolo),
    el('form', { class: 'riquadro modulo', novalidate: true, onsubmit: invia },
      gruppo('email', 'Email', 'email', el('div', { class: 'campo' }, email)),
      gruppo('password', 'Password', 'password', el('div', { class: 'campo con-tasto' }, password, occhio),
        modo === 'crea' && el('p', { class: 'nota', id: 'regola' }, `Almeno ${MINIMO} caratteri.`)),
      guasto, invio,
      modo === 'entra' && el('button', { type: 'button', class: 'collegamento', onclick: dimenticata }, 'Password dimenticata'),
      nota),
    bottone(m.cambia, m.segnoAltro, 'tonale', () => {
      modulo(contenitore, ctx, m.altro, email.value);
      intitola(MODI[m.altro].titolo);
      contenitore.querySelector('h1').focus({ preventScroll: true }); // non al campo: la tastiera coprirebbe la pagina
    }),
  );
}
