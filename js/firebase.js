// L'accesso con email e password e il collegamento a Firestore. Il resto dell'app conosce solo { uid, email }.
import * as SDK from '../vendor/firebase.js';

let F; // le funzioni di Firebase: nei test sono finte
let scelta;
let app;
const legame = { auth: null, db: null }; // db cambia quando si cancella la copia locale
let usato = false; // vero se con questo db qualcuno è già entrato

/** Quello che dà `fai` se riesce entro `ms`, se no null. */
export const entro = (fai, ms) => new Promise((fine) => {
  const orologio = setTimeout(() => fine(null), ms);
  Promise.resolve().then(fai).catch(() => null).then((x) => { clearTimeout(orologio); fine(x); });
});
const riesce = async (fai, ms) => await entro(async () => { await fai(); return true; }, ms) === true;

// Se il telefono non lascia usare IndexedDB, Firestore passa da solo alla memoria.
function apriDb({ suDisco }) {
  const db = F.initializeFirestore(app, suDisco ? { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) } : {});
  if (scelta.emulatori) F.connectFirestoreEmulator(db, ...scelta.emulatori.firestore);
  return db;
}

/** `nuova`: l'esito di scegliConfig. Restituisce { auth, db }, sempre quelli in uso. */
export function avvia(nuova, sdk = SDK) {
  F = sdk;
  scelta = nuova;
  usato = false;
  F.setLogLevel('error'); // negli avvisi di Firestore ci sono gli uid e i dati scritti
  app = F.initializeApp(scelta.config);
  // Senza popupRedirectResolver: qui si entra solo con la password, e le finestre di Google non servono.
  legame.auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] });
  legame.auth.languageCode = 'it';
  if (scelta.emulatori) F.connectAuthEmulator(legame.auth, scelta.emulatori.auth, { disableWarnings: true });
  legame.db = apriDb({ suDisco: true });
  return legame;
}

export const osservaUtente = (cb) => F.onAuthStateChanged(legame.auth, (u) => cb(u && { uid: u.uid, email: u.email }));
export async function accedi(email, password) { await F.signInWithEmailAndPassword(legame.auth, email.trim(), password); }
export async function registrati(email, password) { await F.createUserWithEmailAndPassword(legame.auth, email.trim(), password); }
export async function recuperaPassword(email) { await F.sendPasswordResetEmail(legame.auth, email.trim()); }

/** Vero se entro `ms` il server non ha ricevuto tutto quello che si è scritto, anche in un'altra apertura dell'app. */
export const inSospeso = async (ms = 3000) => !await riesce(() => F.waitForPendingWrites(legame.db), ms);

// ── La copia locale ha un padrone: i dati di uno non devono restare per l'altro ──
const CHIAVE = 'cantina-copia-di';
const padrone = () => { try { return localStorage.getItem(CHIAVE); } catch { return null; } };
const segna = (uid) => { try { if (uid) localStorage.setItem(CHIAVE, uid); else localStorage.removeItem(CHIAVE); } catch { /* vietata */ } };

/** Vero se la copia è stata cancellata. Se no (un'altra scheda la tiene aperta) non la si riapre: si lavora in memoria. */
async function cancellaCopia(ms) {
  const vecchio = legame.db;
  await F.terminate(vecchio);
  const fatto = await riesce(() => F.clearIndexedDbPersistence(vecchio), ms);
  legame.db = apriDb({ suDisco: fatto });
  return fatto;
}

/** Da chiamare quando `uid` entra, prima di leggere i suoi dati: se la copia è di un altro, o non si sa, si riparte da zero. */
export async function preparaCopia(uid, ms = 5000) {
  if (padrone() !== uid) {
    if (await cancellaCopia(ms)) segna(uid);
  } else if (usato) {
    // Chi c'era è uscito da un'altra scheda, che cancellando la copia ha chiuso anche questo db. Adesso la copia è di nuovo sua.
    await F.terminate(legame.db);
    legame.db = apriDb({ suDisco: true });
  }
  usato = true;
}

export async function esci(ms = 5000) {
  await F.signOut(legame.auth);
  if (await cancellaCopia(ms)) segna(null);
  usato = false;
}
