// L'accesso con email e password e il collegamento a Firestore. Il resto dell'app conosce solo { uid, email }.
import * as SDK from '../vendor/firebase.js';

let F; // le funzioni di Firebase: nei test sono finte
let scelta;
let app;
const legame = { auth: null, db: null }; // db cambia quando si cancella la copia locale

/** Vero se la promessa riesce entro `ms`. */
const riesce = (promessa, ms) => new Promise((fine) => {
  const orologio = setTimeout(() => fine(false), ms);
  promessa.then(() => true, () => false).then((si) => { clearTimeout(orologio); fine(si); });
});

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
export const inSospeso = async (ms = 3000) => !await riesce(F.waitForPendingWrites(legame.db), ms);

// ── La copia locale ha un padrone: i dati di uno non devono restare per l'altro ──
const CHIAVE = 'cantina-copia-di';
const padrone = () => { try { return localStorage.getItem(CHIAVE); } catch { return null; } };
const segna = (uid) => { try { if (uid) localStorage.setItem(CHIAVE, uid); else localStorage.removeItem(CHIAVE); } catch { /* vietata */ } };

/** Vero se la copia è stata cancellata. Se no (un'altra scheda la tiene aperta) non la si riapre: si lavora in memoria. */
async function cancellaCopia(ms) {
  const vecchio = legame.db;
  await F.terminate(vecchio);
  const fatto = await riesce(F.clearIndexedDbPersistence(vecchio), ms);
  legame.db = apriDb({ suDisco: fatto });
  return fatto;
}

/** Da chiamare prima di leggere i dati di `uid`: se la copia è di un altro, o non si sa, si riparte da zero. */
export async function preparaCopia(uid, ms = 5000) {
  if (padrone() !== uid && await cancellaCopia(ms)) segna(uid);
}

export async function esci(ms = 5000) {
  await F.signOut(legame.auth);
  if (await cancellaCopia(ms)) segna(null);
}
