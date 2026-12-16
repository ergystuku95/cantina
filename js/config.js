// La configurazione pubblica del progetto Firebase; null finché il progetto vero non esiste: l'app funziona senza accesso.
export const firebaseConfig = null;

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
