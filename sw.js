// Service worker: l'app funziona anche senza rete.
// La versione viene sostituita con lo SHA del commit durante la pubblicazione.
const VERSIONE = 'sviluppo';
const CACHE = `cantina-${VERSIONE}`;
// La lettura dell'etichetta pesa diversi MB e cambia solo con le librerie: cache a parte, coi numeri di tesseract.js e
// tesseract.js-core, così non si riscarica a ogni aggiornamento mensile dei dati.
const CACHE_OCR = 'cantina-ocr-7.0.0-7.0.0';
const CARTELLA_OCR = 'vendor/tesseract/';

// Percorsi relativi: il sito sta in una sottocartella. test/sw.test.mjs controlla che non manchi nessun file.
// Manca apposta dati/xwines-it.json: serve solo a una riga della scheda, e si salva al primo uso come tutti i dati.
const ELENCO = [
  './',
  'manifest.webmanifest',
  'css/stile.css',
  'js/app.js',
  'js/archivio.js',
  'js/assaggio.js',
  'js/bozze.js',
  'js/candidati.js',
  'js/catalogo.js',
  'js/chi-ha-bevuto.js',
  'js/codici.js',
  'js/collega.js',
  'js/config.js',
  'js/dati-casa.js',
  'js/dati-vini.js',
  'js/dom.js',
  'js/esiti-codice.js',
  'js/etichetta-letta.js',
  'js/firebase.js',
  'js/glossario.js',
  'js/guscio.js',
  'js/gusti-casa.js',
  'js/gusto-frasi.js',
  'js/gusto-parole.js',
  'js/gusto-voci.js',
  'js/gusto.js',
  'js/icone.js',
  'js/immagini.js',
  'js/insieme.js',
  'js/italiano.js',
  'js/lista.js',
  'js/mancano.js',
  'js/miniatura.js',
  'js/modello-scheda.js',
  'js/ocr.js',
  'js/off.js',
  'js/persone.js',
  'js/profilo.js',
  'js/ridisegna.js',
  'js/rotte.js',
  'js/scanner.js',
  'js/sessione.js',
  'js/stasera-manca.js',
  'js/stasera-parole.js',
  'js/stasera.js',
  'js/testo.js',
  'js/trova.js',
  'js/trovati.js',
  'js/vini-casa.js',
  'js/viste/accesso-modulo.js',
  'js/viste/accesso.js',
  'js/viste/altri.js',
  'js/viste/aperti.js',
  'js/viste/assaggio-dopo.js',
  'js/viste/assaggio-modulo.js',
  'js/viste/assaggio-parti.js',
  'js/viste/assaggio-salva.js',
  'js/viste/assaggio.js',
  'js/viste/azioni.js',
  'js/viste/casa-parti.js',
  'js/viste/cerca.js',
  'js/viste/correggi.js',
  'js/viste/giudizi.js',
  'js/viste/gusto.js',
  'js/viste/home.js',
  'js/viste/impara.js',
  'js/viste/info.js',
  'js/viste/insieme.js',
  'js/viste/lista.js',
  'js/viste/modifica.js',
  'js/viste/nuovo.js',
  'js/viste/parti.js',
  'js/viste/per-te.js',
  'js/viste/profilo-vino.js',
  'js/viste/ricerca.js',
  'js/viste/scansiona-parti.js',
  'js/viste/scansiona.js',
  'js/viste/scheda.js',
  'js/viste/stasera.js',
  'js/viste/voti.js',
  'js/vocabolario.js',
  'dati/catalogo.json',
  'dati/denominazioni.json',
  'dati/meta.json',
  'dati/vitigni.json',
  'icone/apple-touch-icon.png',
  'icone/icona-192.png',
  'icone/icona-512.png',
  'icone/icona.svg',
  'vendor/firebase.js',
  'vendor/zxing.js',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Dopo una pubblicazione GitHub Pages può dare ancora per un po' i file vecchi: ?v= li chiede nuovi, e 'reload' salta
    // la cache del browser. Se ne manca uno l'installazione fallisce e resta la versione di prima, intera.
    await Promise.all(ELENCO.map(async (f) => {
      const risposta = await fetch(`${f}?v=${VERSIONE}`, { cache: 'reload' });
      if (!risposta.ok) throw new Error(`${f}: risposta ${risposta.status}`);
      await cache.put(f, risposta);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    // Solo le cache di questa app: sullo stesso indirizzo possono esserci altri siti.
    const vecchie = (await caches.keys()).filter((n) => n.startsWith('cantina-') && n !== CACHE && n !== CACHE_OCR);
    await Promise.all(vecchie.map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Se la memoria è piena si resta senza copia, non senza risposta.
async function conserva(nome, richiesta, risposta) {
  const copia = risposta.clone();
  try { await (await caches.open(nome)).put(richiesta, copia); } catch (e) { console.warn('Copia non salvata:', e); }
}

async function primaLaCache(richiesta) {
  return (await (await caches.open(CACHE)).match(richiesta)) ?? fetch(richiesta);
}

const FERMO_MS = 20_000;
// Se per 20 secondi non arriva niente si lascia: chi riprova non deve attaccarsi a uno scaricamento morto. L'orologio è uno per
// tutti i file in arrivo: finché uno si muove la rete c'è, e gli altri aspettano il loro turno.
const scaricamenti = new Set();
let orologio;
function vivo() {
  clearTimeout(orologio);
  orologio = setTimeout(() => { for (const i of scaricamenti) i.abort(); }, FERMO_MS);
}
function finito(interruttore) {
  scaricamenti.delete(interruttore);
  if (!scaricamenti.size) clearTimeout(orologio);
}

/** Scarica un file della lettura: { risposta, salvata }. `risposta` non va letta ma copiata: serve anche a chi lo chiede intanto. */
async function scaricaOcr(indirizzo) {
  const interruttore = new AbortController();
  scaricamenti.add(interruttore);
  vivo();
  try {
    const risposta = await fetch(indirizzo, { signal: interruttore.signal, cache: 'reload' });
    if (!risposta.ok) { finito(interruttore); return { risposta }; }
    const lettore = risposta.clone().body.getReader();
    const primo = await lettore.read();
    if (primo.done) throw new TypeError(`${indirizzo}: file vuoto`); // non si salva, e la pagina lo vede come rete caduta
    const salva = async () => {
      const pezzi = [];
      for (let p = primo; !p.done; p = await lettore.read()) { vivo(); pezzi.push(p.value); }
      finito(interruttore);
      const intera = new Response(new Blob(pezzi), { headers: { 'content-type': risposta.headers.get('content-type') ?? '' } });
      await (await caches.open(CACHE_OCR)).put(indirizzo, intera);
    };
    return { risposta, salvata: salva().catch((e) => { finito(interruttore); console.warn('Copia non salvata:', e); }) };
  } catch (e) {
    finito(interruttore);
    throw e;
  }
}

// I file della lettura in arrivo: indirizzo → promessa di { risposta, salvata }, finché la copia non è salvata.
const inArrivo = new Map();

// In cache al primo uso. La risposta parte subito, così la pagina vede i byte arrivare. Chi chiede un file già in arrivo
// (il motore che parte, o chi annulla e riprova) riceve gli stessi byte dall'inizio: si scarica una volta sola.
function ocr(evento, indirizzo) {
  const prima = inArrivo.get(indirizzo);
  const giro = (async () => {
    const gia = await prima?.catch(() => null);
    if (gia?.salvata) return gia;
    const copia = await (await caches.open(CACHE_OCR)).match(indirizzo);
    return copia ? { risposta: copia } : scaricaOcr(indirizzo);
  })();
  inArrivo.set(indirizzo, giro);
  evento.waitUntil(giro.then(({ salvata }) => salvata).catch(() => {}).then(() => {
    if (inArrivo.get(indirizzo) === giro) inArrivo.delete(indirizzo);
  }));
  // Solo quella in arrivo serve anche ad altri: le altre si danno così, senza tenerne una copia in memoria.
  evento.respondWith(giro.then(({ risposta, salvata }) => (salvata ? risposta.clone() : risposta)));
}

// Subito la copia, e intanto si scarica quella nuova per la prossima volta.
function dati(evento) {
  const nuova = (async () => {
    const risposta = await fetch(evento.request, { cache: 'no-cache' });
    if (risposta.ok) await conserva(CACHE, evento.request, risposta);
    return risposta;
  })();
  evento.waitUntil(nuova.catch(() => {}));
  evento.respondWith((async () => (await (await caches.open(CACHE)).match(evento.request)) ?? nuova)());
}

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  const { scope } = self.registration;
  // Open Food Facts, Firebase e tutto ciò che non è dell'app passano senza toccarli.
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const percorso = request.url.slice(scope.length).replace(/[?#].*$/, '');
  if (percorso === '' || percorso === 'index.html') evento.respondWith(primaLaCache(scope));
  else if (percorso.startsWith('dati/')) dati(evento);
  else if (percorso.startsWith(CARTELLA_OCR)) ocr(evento, scope + percorso);
  else evento.respondWith(primaLaCache(request));
});
