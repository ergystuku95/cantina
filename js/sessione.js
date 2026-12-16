// Tiene insieme accesso e archivio: chi è entrato, la sua casa, i vini e gli assaggi. Al guscio racconta solo cosa cambia.
import * as firebase from './firebase.js';
import { creaArchivio } from './archivio.js';

const SILENZIO_MS = 15_000;
const BLOCCATO_MS = 60_000; // su una rete che non risponde Firebase Auth si arrende da solo dopo 30 s
const NESSUNO = { utente: null, casa: null, vini: [], assaggi: [], caricati: false, archivio: null };
const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `alCambio(campi)`: i campi dello stato che cambiano, tra utente, casa, vini, assaggi, caricati, archivio e accesso.
 * caricati: vini e assaggi sono arrivati almeno una volta; prima, un elenco vuoto non vuol dire che non c'è niente.
 * `alGuasto(errore)`: una scrittura rifiutata o una lettura interrotta (vedi archivio.js).
 * accesso: { stato: 'in-arrivo' | 'pronto' | 'guasto', entra, registra, recupera, inSospeso, esci, creaCasa(nome), riprova }.
 */
export function apriSessione(scelta, { alCambio, alGuasto }, {
  fb = firebase, crea = creaArchivio, silenzioMs = SILENZIO_MS, bloccatoMs = BLOCCATO_MS, ricarica = () => location.reload(),
} = {}) {
  const legame = fb.avvia(scelta);
  let utente = null;
  let archivio = null;
  let casa = null;
  let ferma = []; // gli ascolti di vini e assaggi
  let fermaCasa = () => {};

  // Entrare e uscire uno alla volta: chi entra non deve trovare la copia di chi sta ancora uscendo.
  let fila = Promise.resolve();
  const inFila = (fai) => (fila = fila.then(fai).catch((e) => {
    console.error('Accesso:', e?.code ?? e?.name); // il messaggio può contenere l'email
    alCambio({ accesso: accesso('guasto') });
  }));

  const accesso = (stato, riprova = stato === 'guasto' ? ricarica : () => inFila(guardaCasa)) => ({
    stato, riprova, entra: fb.accedi, registra: fb.registrati, recupera: fb.recuperaPassword,
    inSospeso: async () => { await archivio?.scritte(); return fb.inSospeso(); },
    esci, creaCasa: (nome) => archivio.creaCasa(utente.uid, nome),
  });

  function spegni() {
    archivio?.chiudi();
    utente = archivio = casa = null;
    ferma = [];
    fermaCasa = () => {};
  }

  function conCasa(nuova) {
    if (uguali(nuova, casa) || (nuova?.errore && casa?.id)) return; // un guasto non toglie quello che si sta vedendo
    const stessa = nuova?.id && nuova.id === casa?.id;
    casa = nuova;
    if (stessa) { alCambio({ casa }); return; }
    for (const f of ferma) f();
    alCambio({ casa, vini: [], assaggi: [], caricati: false });
    const mancano = new Set(['vini', 'assaggi']);
    const arriva = (nome) => (elenco) => alCambio({ [nome]: elenco, ...(mancano.delete(nome) && !mancano.size && { caricati: true }) });
    ferma = casa?.id ? [archivio.osservaVini(casa.id, arriva('vini')), archivio.osservaAssaggi(casa.id, arriva('assaggi'))] : [];
  }
  function guardaCasa() {
    if (!archivio) return; // nessuno è ancora entrato
    fermaCasa();
    conCasa({ attesa: true });
    fermaCasa = archivio.osservaCasa(utente.uid, conCasa);
  }

  async function entrato(chi) {
    if (chi.uid === utente?.uid) return;
    spegni();
    await fb.preparaCopia(chi.uid);
    utente = chi;
    archivio = crea(legame.db);
    archivio.osservaErrori(alGuasto);
    casa = { attesa: true };
    alCambio({ ...NESSUNO, utente, casa, archivio, accesso: accesso('pronto') });
    guardaCasa();
  }
  function uscito() {
    spegni();
    alCambio({ ...NESSUNO, accesso: accesso('pronto') });
  }
  function esci() {
    return inFila(async () => {
      spegni();
      alCambio({ ...NESSUNO, accesso: accesso('in-arrivo') });
      await fb.esci();
      uscito();
    });
  }

  // Se Firebase tace lo si dice, ma si continua ad aspettarlo: quando risponde si entra. Ricaricare farebbe ricominciare l'attesa.
  const inizio = Date.now();
  let orologio;
  let risposto = false; // il tasto Riprova può restare sotto il dito anche dopo
  function riprova() {
    if (risposto) return;
    if (Date.now() - inizio < bloccatoMs) aspetta(); else ricarica();
  }
  function aspetta() {
    clearTimeout(orologio);
    alCambio({ accesso: accesso('in-arrivo') });
    orologio = setTimeout(() => alCambio({ accesso: accesso('guasto', riprova) }), silenzioMs);
  }
  aspetta();
  fb.osservaUtente((chi) => {
    risposto = true;
    clearTimeout(orologio);
    inFila(() => (chi ? entrato(chi) : uscito()));
  });
}
