import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const codice = readFileSync('sw.js', 'utf8');
const BASE = 'https://example.github.io/cantina/';

/** Il service worker dentro un finto browser: cache in memoria e rete finta. */
function avviaSw(rete = {}) {
  const magazzini = new Map();
  const chiave = (r) => new URL(typeof r === 'string' ? r : r.url, BASE).href;
  const apri = (nome) => {
    if (!magazzini.has(nome)) magazzini.set(nome, new Map());
    const m = magazzini.get(nome);
    return {
      match: async (r) => m.get(chiave(r))?.clone(),
      put: async (r, risposta) => {
        if (stato.piena) throw new Error('QuotaExceededError');
        const copia = new Response(await risposta.text(), risposta); // come quello vero: legge tutto, poi salva
        await stato.salvataggio;
        m.set(chiave(r), copia);
      },
    };
  };
  const richieste = []; // quelle dell'installazione, con ?v=
  const stato = { piena: false, saltata: false, guasto: null, salvataggio: null }; // `salvataggio`: promessa che trattiene le copie
  const scaricati = [];
  const modi = []; // l'opzione cache di ogni scaricamento
  const ascoltatori = {};
  class Richiesta {
    constructor(url, opzioni = {}) { this.url = new URL(url, BASE).href; this.method = 'GET'; this.mode = 'cors'; Object.assign(this, opzioni); }
  }
  const contesto = vm.createContext({
    URL, Response, Request: Richiesta, Promise, Set, Blob, AbortController, console: { warn() {} },
    setTimeout: (f, ms) => setTimeout(f, ms / 1000), clearTimeout, // i secondi del service worker qui sono millesimi
    location: new URL(`${BASE}sw.js`),
    caches: { open: async (n) => apri(n), keys: async () => [...magazzini.keys()], delete: async (n) => magazzini.delete(n) },
    fetch: async (r, opzioni) => {
      const u = chiave(r);
      if (u.includes('?v=')) {
        const pulito = u.replace(/\?v=.*/, '');
        richieste.push({ url: u, cache: opzioni?.cache ?? r.cache });
        if (stato.guasto && pulito.endsWith(stato.guasto.file)) return stato.guasto.risposta();
        return new Response(`prima ${pulito}`);
      }
      scaricati.push(u);
      modi.push(opzioni?.cache);
      if (!(u in rete)) throw new TypeError('Load failed');
      if (typeof rete[u] === 'function') return rete[u](opzioni?.signal);
      return rete[u] instanceof Response ? rete[u] : new Response(rete[u]);
    },
    self: {
      addEventListener: (tipo, f) => { ascoltatori[tipo] = f; }, skipWaiting: async () => { stato.saltata = true; }, clients: { claim: async () => {} },
      registration: { scope: BASE },
    },
  });
  vm.runInContext(codice, contesto);
  /** { risposta, finito }: la risposta si può leggere prima che il lavoro lasciato a waitUntil sia finito. */
  const manda = (tipo, campi = {}) => {
    const attese = [];
    let risposta, attivo = true;
    ascoltatori[tipo]({
      ...campi, respondWith: (p) => { risposta = p; },
      waitUntil: (p) => { if (!attivo) throw new Error('InvalidStateError: evento già finito'); attese.push(p); },
    });
    attivo = false;
    return { risposta, finito: Promise.all(attese) };
  };
  const lancia = async (tipo, campi) => {
    const { risposta, finito } = manda(tipo, campi);
    const r = await risposta;
    await finito;
    return r && r.text();
  };
  const avvia = (url) => manda('fetch', { request: new Richiesta(url) });
  const chiedi = (url, opzioni) => lancia('fetch', { request: new Richiesta(url, opzioni) });
  return { contesto, stato, magazzini, richieste, scaricati, modi, lancia, chiedi, avvia, apri, elenco: [...vm.runInContext('ELENCO', contesto)], cache: vm.runInContext('CACHE', contesto) };
}

test('l’elenco contiene ogni file dell’app, e ogni file dell’elenco esiste', () => {
  const { elenco } = avviaSw();
  const file = (cartella) => readdirSync(cartella, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
    .map((d) => `${d.parentPath}/${d.name}`.replaceAll('\\', '/'));
  const alPrimoUso = 'dati/xwines-it.json';
  assert.ok(!elenco.includes(alPrimoUso), 'non si scarica installando l’app');
  for (const f of [...file('js'), ...file('css'), ...file('dati').filter((d) => d !== alPrimoUso), 'manifest.webmanifest', 'vendor/zxing.js', 'vendor/firebase.js',
    'icone/apple-touch-icon.png', 'icone/icona-192.png', 'icone/icona-512.png']) assert.ok(elenco.includes(f), `manca in sw.js: ${f}`);
  assert.ok(elenco.includes('./'));
  for (const f of elenco) {
    assert.doesNotMatch(f, /^\/|^https?:/, 'percorsi relativi: il sito sta in /cantina/');
    assert.ok(existsSync(f), `non esiste: ${f}`);
  }
  assert.equal(new Set(elenco).size, elenco.length);
  assert.ok(!elenco.some((f) => f.startsWith('vendor/tesseract/')));
});

test('la versione sta nel nome della cache e la pubblicazione la sostituisce', () => {
  assert.equal(codice.match(/'sviluppo'/g).length, 1);
  assert.match(avviaSw().cache, /sviluppo/);
  assert.match(readFileSync('.github/workflows/pubblica.yml', 'utf8'), /'sviluppo'/);
});

test('install: file della stessa versione, anche se il sito ne ha in giro di vecchi', async () => {
  const sw = avviaSw();
  await sw.lancia('install');
  // ?v= fa saltare la cache di GitHub Pages, 'reload' quella del browser; in cache va l'indirizzo pulito
  assert.deepEqual(sw.richieste.map((r) => r.url).sort(), sw.elenco.map((f) => `${new URL(f, BASE).href}?v=sviluppo`).sort());
  assert.ok(sw.richieste.every((r) => r.cache === 'reload'));
  assert.deepEqual([...sw.magazzini.get(sw.cache).keys()].sort(), sw.elenco.map((f) => new URL(f, BASE).href).sort());
  assert.equal(sw.stato.saltata, true);
});

test('install: se manca anche un solo file non si installa, e resta la versione di prima', async () => {
  for (const risposta of [() => new Response('non c’è', { status: 404 }), () => { throw new TypeError('Load failed'); }]) {
    const sw = avviaSw();
    sw.stato.guasto = { file: 'js/trova.js', risposta };
    await assert.rejects(sw.lancia('install'));
    assert.equal(sw.stato.saltata, false);
  }
  const piena = avviaSw();
  piena.stato.piena = true;
  await assert.rejects(piena.lancia('install'));
  assert.equal(piena.stato.saltata, false);
});

test('activate: via le vecchie cache dell’app, non quelle di altri siti', async () => {
  const sw = avviaSw();
  await sw.lancia('install');
  const ocr = vm.runInContext('CACHE_OCR', sw.contesto);
  for (const n of ['cantina-vecchia', 'cantina-ocr-0.0.1', ocr, 'altro-sito']) sw.apri(n);
  await sw.lancia('activate');
  assert.deepEqual([...sw.magazzini.keys()].sort(), ['altro-sito', sw.cache, ocr].sort());
});

test('guscio: prima la cache, senza rete', async () => {
  const sw = avviaSw();
  await sw.lancia('install');
  assert.match(await sw.chiedi(`${BASE}js/app.js`), /js\/app\.js/);
  assert.equal(await sw.chiedi(`${BASE}?x=1`, { mode: 'navigate' }), `prima ${BASE}`);
  assert.equal(await sw.chiedi(`${BASE}index.html`, { mode: 'navigate' }), `prima ${BASE}`);
  assert.deepEqual(sw.scaricati, []);
});

test('dati: subito la copia, intanto si aggiorna', async () => {
  const u = `${BASE}dati/catalogo.json`;
  const sw = avviaSw({ [u]: 'nuovo' });
  await sw.lancia('install');
  assert.equal(await sw.chiedi(u), `prima ${u}`);
  assert.equal(await sw.chiedi(u), 'nuovo');
});

test('dati senza rete: resta la copia', async () => {
  const u = `${BASE}dati/catalogo.json`;
  const sw = avviaSw();
  await sw.lancia('install');
  assert.equal(await sw.chiedi(u), `prima ${u}`);
  assert.equal(await sw.chiedi(u), `prima ${u}`);
});

test('le medie di X-Wines: in cache al primo uso, poi anche senza rete', async () => {
  const u = `${BASE}dati/xwines-it.json`;
  const rete = { [u]: 'medie' };
  const sw = avviaSw(rete);
  await sw.lancia('install');
  assert.equal(await sw.chiedi(u), 'medie');
  delete rete[u];
  assert.equal(await sw.chiedi(u), 'medie');
});

test('lettura dell’etichetta: in cache al primo uso', async () => {
  const u = `${BASE}vendor/tesseract/worker.min.js`;
  const sw = avviaSw({ [u]: 'worker' });
  assert.equal(await sw.chiedi(u), 'worker');
  assert.equal(await sw.chiedi(u), 'worker');
  assert.equal(sw.scaricati.length, 1);
});

const OCR = `${BASE}vendor/tesseract/worker.min.js`;
const testo = async ({ risposta }) => (await risposta).text();
/** Vero se la promessa è già finita. */
const pronta = (p) => Promise.race([p.then(() => true, () => true), new Promise((r) => setTimeout(() => r(false), 5))]);

test('lettura dell’etichetta: i byte arrivano mentre il file si scarica, non alla fine', async () => {
  let manda;
  const corpo = new ReadableStream({ start: (c) => { manda = c; } });
  const sw = avviaSw({ [OCR]: new Response(corpo) });
  const { risposta, finito } = sw.avvia(OCR);
  manda.enqueue(new TextEncoder().encode('wor'));
  assert.equal(await pronta(risposta), true, 'la risposta non aspetta la copia');
  const lettore = (await risposta).body.getReader();
  assert.equal(new TextDecoder().decode((await lettore.read()).value), 'wor');
  assert.equal(await pronta(finito), false, 'il service worker resta vivo finché la copia non è salvata');
  manda.enqueue(new TextEncoder().encode('ker'));
  manda.close();
  await finito;
  assert.equal(await sw.chiedi(OCR), 'worker');
  assert.equal(sw.scaricati.length, 1);
});

test('lettura dell’etichetta: chi chiede un file che si sta salvando non lo scarica di nuovo', async () => {
  const sw = avviaSw({ [OCR]: 'worker' });
  let salva;
  sw.stato.salvataggio = new Promise((r) => { salva = r; });
  const insieme = [sw.avvia(OCR), sw.avvia(OCR)]; // anche nello stesso istante
  assert.equal(await testo(insieme[0]), 'worker');
  const dopo = sw.avvia(OCR); // il motore che parte appena finita la barra
  await pronta(dopo.risposta);
  salva();
  assert.deepEqual([await testo(insieme[1]), await testo(dopo)], ['worker', 'worker']);
  await Promise.all([...insieme, dopo].map((x) => x.finito));
  assert.equal(sw.scaricati.length, 1);
});

test('lettura dell’etichetta: chi riprova a metà riceve subito i byte già arrivati, poi gli altri', async () => {
  let manda;
  const sw = avviaSw({ [OCR]: new Response(new ReadableStream({ start: (c) => { manda = c; } })) });
  const annullata = sw.avvia(OCR);
  manda.enqueue(new TextEncoder().encode('wor'));
  (await annullata.risposta).body.cancel(); // Annulla; non si aspetta: l'altra copia sta ancora leggendo
  const ancora = sw.avvia(OCR);
  assert.equal(await pronta(ancora.risposta), true, 'non aspetta la fine del file');
  const lettore = (await ancora.risposta).body.getReader();
  assert.equal(new TextDecoder().decode((await lettore.read()).value), 'wor');
  manda.enqueue(new TextEncoder().encode('ker'));
  manda.close();
  assert.equal(new TextDecoder().decode((await lettore.read()).value), 'ker');
  await ancora.finito;
  assert.equal(await sw.chiedi(OCR), 'worker');
  assert.equal(sw.scaricati.length, 1);
});

test('lettura dell’etichetta: uno scaricamento morto si lascia, e chi riprova riparte da capo', async () => {
  const morto = (segnale) => new Response(new ReadableStream({
    start: (c) => { c.enqueue(new TextEncoder().encode('wo')); segnale.addEventListener('abort', () => c.error(segnale.reason)); },
  }));
  const mai = (segnale) => new Promise((ok, ko) => segnale.addEventListener('abort', () => ko(segnale.reason)));
  for (const guasto of [morto, mai]) {
    const rete = { [OCR]: guasto };
    const sw = avviaSw(rete);
    const prima = sw.avvia(OCR);
    await assert.rejects(testo(prima), { name: 'AbortError' });
    await prima.finito;
    rete[OCR] = 'worker';
    assert.equal(await sw.chiedi(OCR), 'worker');
  }
});

test('lettura dell’etichetta: finché un file si muove, uno che tarda non si ferma; fermi tutti, si lasciano tutti', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); // qui 1 ms è un secondo del service worker
  const CORE = `${BASE}vendor/tesseract/tesseract-core-lstm.wasm.js`;
  const flussi = {};
  const segnali = {};
  const file = (nome) => (segnale) => new Response(new ReadableStream({
    start: (c) => { flussi[nome] = c; segnali[nome] = segnale; c.enqueue(new TextEncoder().encode('a')); segnale.addEventListener('abort', () => c.error(segnale.reason)); },
  }));
  const respira = () => new Promise((r) => setImmediate(r));
  const sw = avviaSw({ [OCR]: file('tarda'), [CORE]: file('va') });
  const tarda = sw.avvia(OCR);
  const va = sw.avvia(CORE);
  await Promise.all([tarda.risposta, va.risposta]);
  for (let i = 0; i < 4; i++) { // 60 secondi: 'tarda' non manda niente, 'va' un pezzo ogni 15
    t.mock.timers.tick(15);
    flussi.va.enqueue(new TextEncoder().encode('b'));
    for (let j = 0; j < 5; j++) await respira();
  }
  assert.equal(segnali.tarda.aborted, false);
  flussi.va.close();
  assert.equal(await testo(va), 'abbbb');
  for (let j = 0; j < 5; j++) await respira();
  t.mock.timers.tick(21);
  await assert.rejects(testo(tarda), { name: 'AbortError' }, 'nessuno riceve più niente da 20 secondi');
  await Promise.all([tarda.finito, va.finito]);
  assert.equal(await sw.chiedi(CORE), 'abbbb');
  assert.equal(sw.scaricati.length, 2);
});

test('lettura dell’etichetta: un file vuoto è un errore di rete, e non resta in memoria', async () => {
  const rete = { [OCR]: () => new Response('') };
  const sw = avviaSw(rete);
  const vuoto = sw.avvia(OCR);
  await assert.rejects(vuoto.risposta, { name: 'TypeError' });
  await vuoto.finito;
  rete[OCR] = 'worker';
  assert.equal(await sw.chiedi(OCR), 'worker');
});

test('lettura dell’etichetta: si scarica saltando la cache del browser, e il nome della copia segue le due librerie', async () => {
  const sw = avviaSw({ [OCR]: 'worker' });
  await sw.chiedi(OCR);
  assert.deepEqual(sw.modi, ['reload']);
  const { devDependencies: v } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(vm.runInContext('CACHE_OCR', sw.contesto), `cantina-ocr-${v['tesseract.js']}-${v['tesseract.js-core']}`);
});

test('lettura dell’etichetta: copia non riuscita, o rete caduta, e poi si riprova dalla rete', async () => {
  const piena = avviaSw({ [OCR]: 'worker' });
  piena.stato.piena = true;
  const due = [piena.avvia(OCR), piena.avvia(OCR)];
  assert.deepEqual([await testo(due[0]), await testo(due[1])], ['worker', 'worker']);
  await Promise.all(due.map((x) => x.finito));
  assert.equal(await piena.chiedi(OCR), 'worker');

  const rete = {};
  const sw = avviaSw(rete);
  const giu = sw.avvia(OCR);
  await assert.rejects(giu.risposta, TypeError);
  await giu.finito;
  rete[OCR] = new Response('non c’è', { status: 404 });
  assert.equal(await sw.chiedi(OCR), 'non c’è');
  rete[OCR] = 'worker';
  assert.equal(await sw.chiedi(OCR), 'worker', 'un 404 non resta in memoria');
});

test('lettura dell’etichetta: con ?prova= è lo stesso file', async () => {
  const sw = avviaSw({ [OCR]: 'worker' });
  await sw.chiedi(OCR);
  assert.equal(await sw.chiedi(`${OCR}?prova=1`), 'worker');
  assert.equal(sw.scaricati.length, 1);
});

test('memoria piena: la risposta della rete arriva lo stesso', async () => {
  const worker = `${BASE}vendor/tesseract/worker.min.js`;
  const meta = `${BASE}dati/meta.json`;
  const sw = avviaSw({ [worker]: 'worker', [meta]: 'nuovo' });
  sw.stato.piena = true;
  assert.equal(await sw.chiedi(worker), 'worker');
  assert.equal(await sw.chiedi(meta), 'nuovo');
});

test('mai toccate: altri siti, altre cartelle dello stesso sito, scritture', async () => {
  const sw = avviaSw();
  for (const [u, o] of [['https://world.openfoodfacts.org/api/v2/product/1'], ['https://firestore.googleapis.com/x'],
    ['https://example.github.io/altro/x.js'], [`${BASE}js/app.js`, { method: 'POST' }]]) {
    assert.equal(await sw.chiedi(u, o), undefined, u);
  }
  assert.deepEqual(sw.scaricati, []);
});
