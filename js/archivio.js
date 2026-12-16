// La casa, i vini e gli assaggi su Firestore. Si scrive prima nella copia locale: funziona anche senza rete.
import * as SDK from '../vendor/firebase.js';
import { entro } from './firebase.js';
import { assaggioDaSalvare, campiAssaggio, campiVino, unisciVino, vinoDaSalvare } from './dati-casa.js';
import { pulisciNome } from './persone.js';

// Quello che vale quando nel documento manca: chi legge passa sempre da leggiVino.
const VINO_VUOTO = {
  codice: null, nome: '', produttore: null, den: null, vit: null, tipologia: null, annata: null, stato: 'visto', aggiuntoDa: null,
  inCasa: 0, prezzo: null, negozio: null, aggiunto: null, miniatura: null,
};
// Finché il server non risponde, la data di creazione è quella del telefono.
const leggi = (d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id });
const leggiVino = (d) => ({ ...VINO_VUOTO, ...leggi(d) });

const SILENZIO_MS = 5000;
const SERVER_MS = 2500;

/**
 * Le funzioni dell'archivio per un Firestore aperto. `F`: le funzioni di Firebase (i test usano quelle di npm).
 * Chi salva riceve l'id appena la copia locale è scritta; se poi il server rifiuta, lo sa chi ha chiamato osservaErrori.
 * Ogni osserva* restituisce la funzione per smettere.
 */
export function creaArchivio(db, F = SDK, { silenzioMs = SILENZIO_MS, serverMs = SERVER_MS } = {}) {
  const raccolta = (casaId, nome) => F.collection(db, 'case', casaId, nome);
  const nellaCopia = (rif) => F.getDocFromCache(rif).catch(() => null);

  // ── Errori: { azione: 'salvare' | 'leggere', cosa: 'vino' | 'assaggio' | 'casa', id?, codice } ──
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
   * cb(casa): { id, membri, nomi: { uid: nome } }; null se non c'è; { negato: true } solo se il server dice che questa persona non può entrare;
   * { senzaRete: true } se non è mai stata letta e il server non risponde; { errore: true } per ogni altro guasto.
   */
  function osservaCasa(uid, cb) {
    // "Nessuna casa" letto dalla copia può essere vecchio: si dà al server il tempo di rispondere.
    let orologio;
    const di = (casa) => { clearTimeout(orologio); cb(casa); };
    return ascolta(
      F.query(F.collection(db, 'case'), F.where('membri', 'array-contains', uid)), { includeMetadataChanges: true },
      ({ docs: [casa], metadata }) => {
        if (casa) di({ id: casa.id, membri: casa.data().membri, nomi: { ...casa.data().nomi } });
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
  const conNome = (uid, nome) => ({ nomi: { [uid]: pulisciNome(nome) } });
  async function creaCasa(uid, nome) {
    await sulServer((t) => t.set(F.doc(db, 'case', uid), { membri: [uid], ...(pulisciNome(nome) && conNome(uid, nome)) }, { merge: true }));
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
  /** Come si chiama `uid`, per tutti e due; vuoto toglie il nome. */
  async function salvaNome(casaId, uid, nome) {
    const rif = F.doc(db, 'case', casaId);
    await scrivi(rif, 'casa', F.setDoc(rif, conNome(uid, nome), { merge: true }));
  }
  const aggiorna = (nome, cosa, controlla) => async (casaId, id, campi) => {
    const puliti = controlla(campi);
    const rif = F.doc(raccolta(casaId, nome), id);
    return Object.keys(puliti).length ? scrivi(rif, cosa, F.updateDoc(rif, puliti)) : id;
  };
  const aggiornaVino = aggiorna('vini', 'vino', campiVino);
  const aggiornaAssaggio = aggiorna('assaggi', 'assaggio', campiAssaggio);

  /** Quello che dice il server entro `serverMs`, o null. Se la pagina va in secondo piano si smette di aspettare: il telefono può fermarla. */
  function dalServer(rif) {
    const pagina = globalThis.document;
    const nascosta = () => pagina?.visibilityState === 'hidden';
    if (globalThis.navigator?.onLine === false || nascosta()) return null;
    return new Promise((fine) => {
      const guarda = () => { if (nascosta()) fine(null); };
      pagina?.addEventListener('visibilitychange', guarda);
      entro(() => F.getDocFromServer(rif), serverMs).then((d) => { pagina?.removeEventListener('visibilitychange', guarda); fine(d); });
    });
  }
  /** Il vino della casa: dalla copia o, se qui non si conosce, dal server. null se non c'è o non si può sapere. */
  async function vinoDiCasa(rif) {
    const qui = await nellaCopia(rif);
    if (qui?.exists()) return leggiVino(qui);
    const la = await dalServer(rif);
    return la?.exists() ? leggiVino(la) : null;
  }
  function scriviVino(rif, dati) {
    // Se la casa ce l'ha e qui non si è potuto sapere, quello che non si scrive resta: si lascia fuori ciò che non dice niente.
    // R42, accettato: lì vincono comunque uno stato oltre 'visto', bottiglie, den/vit/tipologia automatici, nome, produttore, aggiuntoDa, aggiunto.
    const mergeFields = [...Object.keys(dati).filter((c) => dati[c] !== VINO_VUOTO[c]), 'aggiunto'];
    return scrivi(rif, 'vino', F.setDoc(rif, { ...dati, aggiunto: F.serverTimestamp() }, { mergeFields }));
  }
  async function salva(rif, casaId, dati) {
    const vecchio = await vinoDiCasa(rif);
    return vecchio ? aggiornaVino(casaId, rif.id, unisciVino(vecchio, dati)) : scriviVino(rif, dati);
  }
  // Lo stesso vino, un salvataggio alla volta: il secondo tocco deve vedere quello che ha scritto il primo.
  const file = new Map();
  async function salvaVino(casaId, vino) {
    const dati = vinoDaSalvare(vino);
    const tutti = raccolta(casaId, 'vini');
    const id = dati.codice ?? vino.id;
    if (!id) return scriviVino(F.doc(tutti), dati);
    const mio = (file.get(id) ?? Promise.resolve()).then(() => salva(F.doc(tutti, id), casaId, dati));
    const posto = mio.catch(() => {}).then(() => { if (file.get(id) === posto) file.delete(id); });
    file.set(id, posto);
    return mio;
  }
  /** Si chiude quando i salvataggi che aspettano il server sono nella copia: da lì Firestore li conta tra le scritture in sospeso. */
  const scritte = async () => { await Promise.all(file.values()); };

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
    osservaCasa, trovaCasa, creaCasa, aggiungiMembro, salvaNome, osservaVini, salvaVino, aggiornaVino, scritte,
    osservaAssaggi, salvaAssaggio, aggiornaAssaggio, eliminaAssaggio, osservaErrori, esporta, chiudi,
  };
}
