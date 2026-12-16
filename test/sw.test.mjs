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
      put: async (r, risposta) => { if (stato.piena) throw new Error('QuotaExceededError'); m.set(chiave(r), risposta); },
    };
  };
  const richieste = []; // quelle dell'installazione, con ?v=
  const stato = { piena: false, saltata: false, guasto: null };
  const scaricati = [];
  const ascoltatori = {};
  class Richiesta {
    constructor(url, opzioni = {}) { this.url = new URL(url, BASE).href; this.method = 'GET'; this.mode = 'cors'; Object.assign(this, opzioni); }
  }
  const contesto = vm.createContext({
    URL, Response, Request: Richiesta, Promise, Set, console: { warn() {} },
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
      if (!(u in rete)) throw new TypeError('Load failed');
      return new Response(rete[u]);
    },
    self: {
      addEventListener: (tipo, f) => { ascoltatori[tipo] = f; }, skipWaiting: async () => { stato.saltata = true; }, clients: { claim: async () => {} },
      registration: { scope: BASE },
    },
  });
  vm.runInContext(codice, contesto);
  const lancia = async (tipo, campi = {}) => {
    const attese = [];
    let risposta;
    ascoltatori[tipo]({ ...campi, waitUntil: (p) => attese.push(p), respondWith: (p) => { risposta = p; } });
    const r = await risposta;
    await Promise.all(attese);
    return r && r.text();
  };
  const chiedi = (url, opzioni) => lancia('fetch', { request: new Richiesta(url, opzioni) });
  return { contesto, stato, magazzini, richieste, scaricati, lancia, chiedi, apri, elenco: [...vm.runInContext('ELENCO', contesto)], cache: vm.runInContext('CACHE', contesto) };
}

test('l’elenco contiene ogni file dell’app, e ogni file dell’elenco esiste', () => {
  const { elenco } = avviaSw();
  const file = (cartella) => readdirSync(cartella, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
    .map((d) => `${d.parentPath}/${d.name}`.replaceAll('\\', '/'));
  for (const f of [...file('js'), ...file('css'), ...file('dati'), 'manifest.webmanifest', 'vendor/zxing.js', 'vendor/firebase.js',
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

test('lettura dell’etichetta: in cache al primo uso', async () => {
  const u = `${BASE}vendor/tesseract/worker.min.js`;
  const sw = avviaSw({ [u]: 'worker' });
  assert.equal(await sw.chiedi(u), 'worker');
  assert.equal(await sw.chiedi(u), 'worker');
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
