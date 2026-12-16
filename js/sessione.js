// Tiene insieme accesso e archivio: chi è entrato, la sua casa, i vini e gli assaggi. Al guscio racconta solo cosa cambia.
import * as firebase from './firebase.js';
import { creaArchivio } from './archivio.js';

const SILENZIO_MS = 15_000;
const NESSUNO = { utente: null, casa: null, vini: [], assaggi: [], archivio: null };
const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `alCambio(campi)`: i campi dello stato che cambiano, tra utente, casa, vini, assaggi, archivio e accesso.
 * `alGuasto(errore)`: una scrittura rifiutata o una lettura interrotta (vedi archivio.js).
 * accesso: { stato: 'in-arrivo' | 'pronto' | 'guasto', entra, registra, recupera, inSospeso, esci, creaCasa, riprova }.
 */
export function apriSessione(scelta, { alCambio, alGuasto }, { fb = firebase, crea = creaArchivio, silenzioMs = SILENZIO_MS } = {}) {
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

  const accesso = (stato) => ({
    stato, entra: fb.accedi, registra: fb.registrati, recupera: fb.recuperaPassword, inSospeso: () => fb.inSospeso(),
    esci, creaCasa: () => archivio.creaCasa(utente.uid),
    riprova: stato === 'guasto' ? () => location.reload() : guardaCasa,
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
    alCambio({ casa, vini: [], assaggi: [] });
    ferma = casa?.id ? [archivio.osservaVini(casa.id, (vini) => alCambio({ vini })), archivio.osservaAssaggi(casa.id, (assaggi) => alCambio({ assaggi }))] : [];
  }
  function guardaCasa() {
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

  alCambio({ accesso: accesso('in-arrivo') });
  const orologio = setTimeout(() => alCambio({ accesso: accesso('guasto') }), silenzioMs);
  fb.osservaUtente((chi) => {
    clearTimeout(orologio);
    inFila(() => (chi ? entrato(chi) : uscito()));
  });
}
