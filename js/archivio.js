// La casa, i vini e gli assaggi su Firestore. Si scrive prima nella copia locale: funziona anche senza rete.
import * as SDK from '../vendor/firebase.js';
import { assaggioDaSalvare, campiAssaggio, campiVino, unisciVino, vinoDaSalvare } from './dati-casa.js';

const VINO_VUOTO = {
  codice: null, nome: '', produttore: null, den: null, vit: null, tipologia: null, annata: null, stato: 'visto', aggiuntoDa: null,
  inCasa: 0, prezzo: null, negozio: null, aggiunto: null, miniatura: null,
};
// Finché il server non risponde, la data di creazione è quella del telefono.
const leggi = (d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id });
const leggiVino = (d) => ({ ...VINO_VUOTO, ...leggi(d) });

const SILENZIO_MS = 5000;

/**
 * Le funzioni dell'archivio per un Firestore aperto. `F`: le funzioni di Firebase (i test usano quelle di npm).
 * Chi salva riceve l'id appena la copia locale è scritta; se poi il server rifiuta, lo sa chi ha chiamato osservaErrori.
 * Ogni osserva* restituisce la funzione per smettere.
 */
export function creaArchivio(db, F = SDK, { silenzioMs = SILENZIO_MS } = {}) {
  const raccolta = (casaId, nome) => F.collection(db, 'case', casaId, nome);
  const nellaCopia = (rif) => F.getDocFromCache(rif).catch(() => null);

  // ── Errori: { azione: 'salvare' | 'leggere', cosa: 'vino' | 'assaggio', id?, codice } ──
  const ascoltatori = new Set();
  function osservaErrori(cb) {
    ascoltatori.add(cb);
    return () => ascoltatori.delete(cb);
  }
  const segnala = (errore) => { for (const cb of [...ascoltatori]) cb(errore); };

  // ── Ascolti ──
  const ascolti = new Set();
  function ascolta(domanda, opzioni, alDato, alGuasto, allaFine = () => {}) {
    const ferma = F.onSnapshot(domanda, opzioni, alDato, (e) => { ascolti.delete(smetti); alGuasto(e); }); // dopo un errore è già fermo
    const smetti = () => { ascolti.delete(smetti); ferma(); allaFine(); };
    ascolti.add(smetti);
    return smetti;
  }
  const osservaRaccolta = (nome, cosa, leggiUno) => (casaId, cb) => ascolta(raccolta(casaId, nome), {},
    (s) => cb(s.docs.map(leggiUno)), (e) => segnala({ azione: 'leggere', cosa, codice: e.code }));
  const osservaVini = osservaRaccolta('vini', 'vino', leggiVino);
  const osservaAssaggi = osservaRaccolta('assaggi', 'assaggio', leggi);
  function chiudi() {
    for (const smetti of [...ascolti]) smetti();
    ascoltatori.clear();
  }

  // ── La casa ──
  /**
   * cb(casa): { id, membri }; null se non c'è; { negato: true } solo se il server dice che questa persona non può entrare;
   * { senzaRete: true } se non è mai stata letta e il server non risponde; { errore: true } per ogni altro guasto.
   */
  function osservaCasa(uid, cb) {
    // "Nessuna casa" letto dalla copia può essere vecchio: si dà al server il tempo di rispondere.
    let orologio;
    const di = (casa) => { clearTimeout(orologio); cb(casa); };
    return ascolta(
      F.query(F.collection(db, 'case'), F.where('membri', 'array-contains', uid)), { includeMetadataChanges: true },
      ({ docs: [casa], metadata }) => {
        if (casa) di({ id: casa.id, membri: casa.data().membri });
        else if (!metadata.fromCache) di(null);
        else if (globalThis.navigator?.onLine === false) di({ senzaRete: true });
        else { clearTimeout(orologio); orologio = setTimeout(() => cb({ senzaRete: true }), silenzioMs); }
      },
      (e) => di(e.code === 'permission-denied' ? { negato: true } : { errore: true }), () => clearTimeout(orologio));
  }
  const trovaCasa = (uid) => new Promise((ok) => {
    const smetti = osservaCasa(uid, (casa) => { ok(casa); queueMicrotask(() => smetti()); });
  });
  // Queste due passano dal server e senza rete falliscono: una casa a metà confonderebbe. L'id è l'uid di chi la crea: non se ne fanno due.
  const sulServer = (fai) => F.runTransaction(db, async (t) => { fai(t); }, { maxAttempts: 1 });
  async function creaCasa(uid) {
    await sulServer((t) => t.set(F.doc(db, 'case', uid), { membri: [uid] }));
    return uid;
  }
  const aggiungiMembro = (casaId, uid) => sulServer((t) => t.update(F.doc(db, 'case', casaId), { membri: F.arrayUnion(uid) }));

  // ── Scritture ──
  // La promessa di Firestore si chiude quando risponde il server, e senza rete mai: qui si aspetta solo la copia locale.
  // Firestore fa una cosa alla volta: quando nellaCopia risponde, la scrittura c'è già.
  async function scrivi(rif, cosa, scrittura) {
    scrittura.catch((e) => segnala({ azione: 'salvare', cosa, id: rif.id, codice: e.code }));
    await nellaCopia(rif);
    return rif.id;
  }
  const aggiorna = (nome, cosa, controlla) => async (casaId, id, campi) => {
    const puliti = controlla(campi);
    const rif = F.doc(raccolta(casaId, nome), id);
    return Object.keys(puliti).length ? scrivi(rif, cosa, F.updateDoc(rif, puliti)) : id;
  };
  const aggiornaVino = aggiorna('vini', 'vino', campiVino);
  const aggiornaAssaggio = aggiorna('assaggi', 'assaggio', campiAssaggio);

  async function salva(casaId, vino) {
    const dati = vinoDaSalvare(vino);
    const tutti = raccolta(casaId, 'vini');
    const id = dati.codice ?? vino.id;
    const rif = id ? F.doc(tutti, id) : F.doc(tutti);
    const vecchio = id && await nellaCopia(rif);
    if (vecchio?.exists()) return aggiornaVino(casaId, id, unisciVino(leggiVino(vecchio), dati));
    // Si scrivono solo i valori che ci sono: se sul server c'è già e qui non si sapeva, gli altri restano.
    const mergeFields = [...Object.keys(dati).filter((c) => dati[c] !== null), 'aggiunto'];
    return scrivi(rif, 'vino', F.setDoc(rif, { ...dati, aggiunto: F.serverTimestamp() }, { mergeFields }));
  }
  // Uno alla volta: il secondo tocco deve vedere quello che ha scritto il primo.
  let fila = Promise.resolve();
  function salvaVino(casaId, vino) {
    const mio = fila.then(() => salva(casaId, vino));
    fila = mio.catch(() => {});
    return mio;
  }

  async function salvaAssaggio(casaId, assaggio) {
    const rif = F.doc(raccolta(casaId, 'assaggi'));
    return scrivi(rif, 'assaggio', F.setDoc(rif, { ...assaggioDaSalvare(assaggio), creato: F.serverTimestamp() }));
  }
  async function eliminaAssaggio(casaId, id) {
    const rif = F.doc(raccolta(casaId, 'assaggi'), id);
    await scrivi(rif, 'assaggio', F.deleteDoc(rif));
  }

  // ── Copia dei propri dati ──
  async function esporta(casaId, uid) {
    const [casa, vini, assaggi] = await Promise.all([
      trovaCasa(uid), F.getDocs(raccolta(casaId, 'vini')), F.getDocs(F.query(raccolta(casaId, 'assaggi'), F.where('autore', '==', uid)))]);
    const inIso = (dati) => Object.fromEntries(Object.entries(dati).map(([c, v]) => [c, v?.toDate ? v.toDate().toISOString() : v]));
    return {
      esportato: new Date().toISOString(), casa,
      vini: vini.docs.map(leggiVino).map(inIso), assaggi: assaggi.docs.map(leggi).map(inIso),
    };
  }

  return {
    osservaCasa, trovaCasa, creaCasa, aggiungiMembro, osservaVini, salvaVino, aggiornaVino,
    osservaAssaggi, salvaAssaggio, aggiornaAssaggio, eliminaAssaggio, osservaErrori, esporta, chiudi,
  };
}
