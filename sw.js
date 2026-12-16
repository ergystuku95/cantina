// Service worker: l'app funziona anche senza rete.
// La versione viene sostituita con lo SHA del commit durante la pubblicazione.
const VERSIONE = 'sviluppo';
const CACHE = `cantina-${VERSIONE}`;
// La lettura dell'etichetta pesa diversi MB e cambia solo con la libreria: cache a parte, col numero di tesseract.js,
// così non si riscarica a ogni aggiornamento mensile dei dati.
const CACHE_OCR = 'cantina-ocr-7.0.0';
const CARTELLA_OCR = 'vendor/tesseract/';

// Percorsi relativi: il sito sta in una sottocartella. test/sw.test.mjs controlla che non manchi nessun file.
const ELENCO = [
  './',
  'manifest.webmanifest',
  'css/stile.css',
  'js/app.js',
  'js/candidati.js',
  'js/catalogo.js',
  'js/codici.js',
  'js/collega.js',
  'js/dati-vini.js',
  'js/dom.js',
  'js/esiti-codice.js',
  'js/glossario.js',
  'js/guscio.js',
  'js/icone.js',
  'js/immagini.js',
  'js/italiano.js',
  'js/modello-scheda.js',
  'js/ocr.js',
  'js/off.js',
  'js/profilo.js',
  'js/rotte.js',
  'js/scanner.js',
  'js/testo.js',
  'js/trova.js',
  'js/trovati.js',
  'js/viste/cerca.js',
  'js/viste/home.js',
  'js/viste/in-arrivo.js',
  'js/viste/parti.js',
  'js/viste/profilo-vino.js',
  'js/viste/scansiona-parti.js',
  'js/viste/scansiona.js',
  'js/viste/scheda.js',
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

/** Scarica un file della lettura: { risposta, salvata }. `risposta` non va letta ma copiata: serve anche a chi lo chiede intanto. */
async function scaricaOcr(indirizzo) {
  // Se per 20 secondi non arriva niente si lascia: chi riprova non deve attaccarsi a uno scaricamento morto.
  const interruttore = new AbortController();
  let orologio;
  const vivo = () => { clearTimeout(orologio); orologio = setTimeout(() => interruttore.abort(), FERMO_MS); };
  const salva = async (copia) => {
    const pezzi = [];
    const lettore = copia.body.getReader();
    for (let p = await lettore.read(); !p.done; p = await lettore.read()) { vivo(); pezzi.push(p.value); }
    clearTimeout(orologio);
    const intera = new Response(new Blob(pezzi), { headers: { 'content-type': copia.headers.get('content-type') ?? '' } });
    await (await caches.open(CACHE_OCR)).put(indirizzo, intera);
  };
  vivo();
  try {
    const risposta = await fetch(indirizzo, { signal: interruttore.signal });
    if (!risposta.ok) { clearTimeout(orologio); return { risposta }; }
    return { risposta, salvata: salva(risposta.clone()).catch((e) => { clearTimeout(orologio); console.warn('Copia non salvata:', e); }) };
  } catch (e) {
    clearTimeout(orologio);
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
