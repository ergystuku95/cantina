// La configurazione pubblica del progetto Firebase. Non è un segreto: la chiave vale solo dai siti dell'app
// e i dati li proteggono le regole di firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyAz7OwQgO7Z9Z9MfbdpWthkGsLRlpm-OGQ',
  authDomain: 'cantina-rubino-26.firebaseapp.com',
  projectId: 'cantina-rubino-26',
  storageBucket: 'cantina-rubino-26.firebasestorage.app',
  messagingSenderId: '621134434268',
  appId: '1:621134434268:web:4f4f9895f84bc351394919',
};

// Con "demo-" davanti Firebase non va mai in rete. Le porte sono quelle di firebase.json (lo controlla un test).
const PROVA = {
  config: { projectId: 'demo-cantina', apiKey: 'demo' },
  emulatori: { auth: 'http://127.0.0.1:9099', firestore: ['127.0.0.1', 8088] },
};

/** Vero se il sito gira su questo computer, per provarlo. */
export const sulPc = (hostname) => ['localhost', '127.0.0.1'].includes(hostname);

/** Dove si entra: { config, emulatori? }, o null se l'accesso non c'è. `?emulatore=1` vale solo sul PC. */
export function scegliConfig({ hostname, search }, config = firebaseConfig) {
  if (sulPc(hostname) && new URLSearchParams(search).get('emulatore') === '1') return PROVA;
  return config && { config };
}
