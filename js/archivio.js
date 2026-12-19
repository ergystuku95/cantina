// La casa, i vini e gli assaggi su Firestore. Si scrive prima nella copia locale: funziona anche senza rete.
import * as SDK from '../vendor/firebase.js';
import { entro } from './firebase.js';
import { assaggioDaSalvare, campiAssaggio, campiVino, unisciVino, vinoDaSalvare } from './dati-casa.js';
import { nomeDi, pulisciNome } from './persone.js';

// Quello che vale quando nel documento manca: chi legge passa sempre da leggiVino. `statoDal`, da quando il vino è in quello stato, può
// mancare: non è mai cambiato, e vale `aggiunto`.
const VINO_VUOTO = {
  codice: null, nome: '', produttore: null, den: null, vit: null, tipologia: null, annata: null, stato: 'visto', aggiuntoDa: null,
  inCasa: 0, prezzo: null, negozio: null, aggiunto: null, miniatura: null,
};
// Finché il server non risponde, la data di creazione è quella del telefono.
const leggi = (d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id });
const vinoScritto = (d) => ({ ...VINO_VUOTO, ...leggi(d) });
// Se tutti e due tolgono l'ultima bottiglia senza rete, il numero scritto va sotto zero: chi legge vede zero.
const leggiVino = (d) => { const v = vinoScritto(d); return { ...v, inCasa: Math.max(0, v.inCasa) }; };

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
  async function aggiornaAssaggio(casaId, id, campi) {
    const puliti = campiAssaggio(campi);
    const rif = F.doc(raccolta(casaId, 'assaggi'), id);
    return Object.keys(puliti).length ? scrivi(rif, 'assaggio', F.updateDoc(rif, puliti)) : id;
  }

  /**
   * Cambia un vino che c'è. `vecchio`: com'è nella copia, null se non si sa. Le bottiglie si scrivono come differenza, così quello che fanno
   * due telefoni si somma anche senza rete; solo se il numero è già sotto zero si riparte da zero.
   */
  async function cambiaVino(rif, vecchio, { bottiglie, ...campi }) {
    const dati = {
      ...campi,
      ...(bottiglie && { inCasa: vecchio?.inCasa < 0 ? Math.max(0, bottiglie) : F.increment(bottiglie) }),
      ...(campi.stato && campi.stato !== vecchio?.stato && { statoDal: F.serverTimestamp() }),
    };
    return Object.keys(dati).length ? scrivi(rif, 'vino', F.updateDoc(rif, dati)) : rif.id;
  }
  // Lo stesso vino, una scrittura alla volta: il secondo tocco deve vedere quello che ha scritto il primo.
  const file = new Map();
  function inFila(id, fai) {
    const mio = (file.get(id) ?? Promise.resolve()).then(fai);
    const posto = mio.catch(() => {}).then(() => { if (file.get(id) === posto) file.delete(id); });
    file.set(id, posto);
    return mio;
  }
  /** Si chiude quando le scritture cominciate qui sono nella copia: da lì Firestore le conta tra quelle in sospeso. */
  const scritte = async () => { await Promise.all(file.values()); };

  /** `campi`: vedi campiVino. Nel vino cambia solo quello che si dà; `statoDal` si segna da solo quando lo stato cambia davvero. */
  async function aggiornaVino(casaId, id, campi) {
    const puliti = campiVino(campi);
    const rif = F.doc(raccolta(casaId, 'vini'), id);
    return inFila(id, async () => {
      const qui = await nellaCopia(rif);
      return cambiaVino(rif, qui?.exists() ? vinoScritto(qui) : null, puliti);
    });
  }

  /** Toglie un vino, dopo le scritture che lo aspettano. Come le altre, senza rete aspetta solo la copia. */
  async function eliminaVino(casaId, id) {
    const rif = F.doc(raccolta(casaId, 'vini'), id);
    return inFila(id, () => scrivi(rif, 'vino', F.deleteDoc(rif)));
  }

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
    if (qui?.exists()) return vinoScritto(qui);
    const la = await dalServer(rif);
    return la?.exists() ? vinoScritto(la) : null;
  }
  function scriviVino(rif, dati) {
    // Se la casa ce l'ha e qui non si è potuto sapere, quello che non si scrive resta: si lascia fuori ciò che non dice niente.
    // R42, accettato: lì vincono comunque uno stato oltre 'visto', den/vit/tipologia automatici, nome, produttore, aggiuntoDa, aggiunto. Le
    // bottiglie invece si sommano.
    const detti = Object.fromEntries(Object.entries(dati).filter(([c, v]) => v !== VINO_VUOTO[c]));
    const adesso = F.serverTimestamp();
    const tutto = { ...detti, ...(detti.inCasa && { inCasa: F.increment(detti.inCasa) }), ...(detti.stato && { statoDal: adesso }), aggiunto: adesso };
    return scrivi(rif, 'vino', F.setDoc(rif, tutto, { mergeFields: Object.keys(tutto) })); // non merge: den e vit si sostituiscono interi
  }
  /**
   * Dove va una bottiglia con un codice: nel vino della casa che ce l'ha già, anche con un altro id; se no in quello indicato, se un codice
   * non ce l'ha (scritto a mano, e riconosciuto dopo); se no è un vino nuovo, e il codice è il suo id.
   */
  async function dove(tutti, codice, id) {
    const stesso = await F.getDocsFromCache(F.query(tutti, F.where('codice', '==', codice))).catch(() => null);
    if (stesso?.docs.length) return stesso.docs[0].id;
    const indicato = id ? await nellaCopia(F.doc(tutti, id)) : null;
    return indicato?.exists() && !indicato.data().codice ? id : codice;
  }
  /** Aggiunge un vino, o lo unisce a quello che c'è già: lo stesso codice, o lo stesso `id`. Restituisce il suo id. */
  async function salvaVino(casaId, vino) {
    const dati = vinoDaSalvare(vino);
    const tutti = raccolta(casaId, 'vini');
    const { codice } = dati;
    if (!codice && !vino.id) return scriviVino(F.doc(tutti), dati);
    return inFila(codice ?? vino.id, async () => {
      const rif = F.doc(tutti, codice ? await dove(tutti, codice, vino.id) : vino.id);
      const vecchio = await vinoDiCasa(rif);
      return vecchio ? cambiaVino(rif, vecchio, unisciVino(vecchio, dati)) : scriviVino(rif, dati);
    });
  }

  async function salvaAssaggio(casaId, assaggio) {
    const rif = F.doc(raccolta(casaId, 'assaggi'));
    return scrivi(rif, 'assaggio', F.setDoc(rif, { ...assaggioDaSalvare(assaggio), creato: F.serverTimestamp() }));
  }
  async function eliminaAssaggio(casaId, id) {
    const rif = F.doc(raccolta(casaId, 'assaggi'), id);
    await scrivi(rif, 'assaggio', F.deleteDoc(rif));
  }

  // ── Copia dei propri dati ── Della casa e dei vini, niente che dica chi è l'altra persona. `conChi` dice solo 'altro', non chi.
  // L'id della casa è il codice di chi l'ha creata (vedi creaCasa): se è dell'altra persona resta fuori.
  async function esporta(casaId, uid) {
    const [casa, vini, assaggi] = await Promise.all([
      trovaCasa(uid), F.getDocs(raccolta(casaId, 'vini')), F.getDocs(F.query(raccolta(casaId, 'assaggi'), F.where('autore', '==', uid)))]);
    const inIso = (dati) => Object.fromEntries(Object.entries(dati).map(([c, v]) => [c, v?.toDate ? v.toDate().toISOString() : v]));
    const soloMio = ({ aggiuntoDa, ...vino }) => (aggiuntoDa === uid ? { ...vino, aggiuntoDa } : vino);
    return {
      esportato: new Date().toISOString(), casa: { ...((casaId === uid || !casa?.membri?.includes(casaId)) && { id: casaId }), nome: nomeDi(casa, uid) },
      vini: vini.docs.map(leggiVino).map(soloMio).map(inIso), assaggi: assaggi.docs.map(leggi).map(inIso),
    };
  }

  return {
    osservaCasa, trovaCasa, creaCasa, aggiungiMembro, salvaNome, osservaVini, salvaVino, aggiornaVino, eliminaVino, scritte,
    osservaAssaggi, salvaAssaggio, aggiornaAssaggio, eliminaAssaggio, osservaErrori, esporta, chiudi,
  };
}
