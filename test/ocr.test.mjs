import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { creaLavoratore, giaScaricato, leggiTesto, opzioniOcr, PESO_MOTORE, scaricaMotore } from '../js/ocr.js';
import { conOnLine, rete } from './aiuti-rete.mjs';

const BASE = 'https://example.github.io/cantina/#scansiona';
const opz = opzioniOcr(BASE, true);

test('opzioni: file del sito, nella sua sottocartella, e core preciso', () => {
  const q = 'https://example.github.io/cantina/vendor/tesseract';
  assert.equal(opz.workerPath, `${q}/worker.min.js`);
  assert.equal(opz.corePath, `${q}/tesseract-core-simd-lstm.wasm.js`);
  assert.equal(opzioniOcr(BASE, false).corePath, `${q}/tesseract-core-lstm.wasm.js`);
  assert.equal(opz.langPath, q);
  assert.equal(opz.gzip, false);
  assert.equal(opz.workerBlobURL, false);
  assert.equal(opz.cacheMethod, 'none', 'la copia la tiene già il service worker');
});

test('il peso dichiarato è quello vero, e i file ci sono', () => {
  const locali = ['tesseract.esm.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'ita.traineddata'].map((f) => `vendor/tesseract/${f}`);
  assert.ok(locali.every(existsSync));
  const vero = locali.reduce((s, f) => s + statSync(f).size, 0);
  assert.ok(Math.abs(vero - PESO_MOTORE) < vero * 0.005, `${vero} / ${PESO_MOTORE}`);
});

/** Un motore finto: il lavoratore conta quante volte lo si chiude. */
function motore({ leggi = async () => ({ data: { text: 'SOAVE\n' } }), crea } = {}) {
  const m = { chiusi: 0, opzioni: null, tela: { width: 1200, height: 1600 } };
  const worker = { recognize: (...a) => leggi(m.opzioni, ...a), terminate: async () => { m.chiusi++; } };
  m.finti = {
    opzioni: opz, prepara: async () => m.tela, giaScaricato: async () => false, scarica: async () => {}, fermoMs: 30,
    crea: async (o, alNascere) => { m.opzioni = o; return crea ? crea(o, worker, alNascere) : worker; },
  };
  return m;
}

test('legge, racconta a che punto è e chiude il lavoratore', async () => {
  const passi = [];
  const m = motore({ leggi: async ({ logger }, tela) => {
    assert.deepEqual(tela, { width: 1200, height: 1600 });
    logger({ status: 'recognizing text', progress: 0.5 });
    return { data: { text: 'SOAVE\n' } };
  } });
  m.finti.scarica = async (o, { avanza }) => { avanza(0.5); avanza(1); };
  assert.equal(await leggiTesto('foto', { ...m.finti, avanza: (p) => passi.push(p) }), 'SOAVE\n');
  // finito lo scaricamento la nota sparisce subito, mentre il motore si avvia
  assert.deepEqual(passi, [{ fase: 'scarico', quanto: 0.25 }, { fase: 'lettura', quanto: 0.5 }, { fase: 'lettura', quanto: 0.75 }]);
  assert.equal(m.chiusi, 1);
  assert.deepEqual(m.tela, { width: 0, height: 0 }, 'la memoria della foto torna libera');
});

test('se i file sono già nel telefono non dice che li scarica', async () => {
  const passi = [];
  const m = motore();
  m.finti.giaScaricato = async (o) => { assert.equal(o, opz); return true; };
  m.finti.scarica = async (o, { avanza }) => { avanza(1); };
  await leggiTesto('foto', { ...m.finti, avanza: (p) => passi.push(p) });
  assert.deepEqual(passi, [{ fase: 'lettura', quanto: 0.5 }]);

  const copie = new Set();
  const caches = { match: async (u) => (copie.has(u) ? new Response('x') : undefined) };
  for (const f of ['tesseract.esm.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js']) copie.add(`${opz.langPath}/${f}`);
  assert.equal(await giaScaricato(opz, caches), false, 'manca la lingua');
  copie.add(`${opz.langPath}/ita.traineddata`);
  assert.equal(await giaScaricato(opz, caches), true);
  assert.equal(await giaScaricato(opz, undefined), false, 'senza memoria si scarica');
  assert.equal(await giaScaricato(opz, { match: async () => { throw new Error('SecurityError'); } }), false);
});

test('annullare chiude il lavoratore, anche se arriva dopo', async () => {
  const a = new AbortController();
  const m = motore({ leggi: () => new Promise(() => {}) });
  const p = leggiTesto('foto', { ...m.finti, fermoMs: 5000, segnale: a.signal });
  setTimeout(() => a.abort(), 5);
  await assert.rejects(p, (e) => e.name === 'AbortError');
  assert.equal(m.chiusi, 1);

  const b = new AbortController();
  let arriva;
  const tardi = motore({ crea: (o, w) => new Promise((r) => { arriva = () => r(w); }) });
  const q = leggiTesto('foto', { ...tardi.finti, fermoMs: 5000, segnale: b.signal });
  setTimeout(() => b.abort(), 5);
  await assert.rejects(q, (e) => e.name === 'AbortError');
  arriva();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(tardi.chiusi, 1);
  assert.equal(tardi.tela.width, 0);
});

test('lettura fallita o bloccata: errore, mai un’attesa infinita', async () => {
  const rotto = motore({ leggi: async () => { throw 'RuntimeError: memory access out of bounds'; } });
  await assert.rejects(leggiTesto('foto', rotto.finti), (e) => e instanceof Error && /memory/.test(e.message));
  assert.equal(rotto.chiusi, 1);
  // se il modello non si carica tesseract.js lo dice solo a errorHandler, e la sua promessa non finisce mai
  const senzaModello = motore({ crea: (o) => { setTimeout(() => o.errorHandler('Error: 404'), 1); return new Promise(() => {}); } });
  await assert.rejects(leggiTesto('foto', { ...senzaModello.finti, fermoMs: 5000 }), /404/);
  assert.equal(senzaModello.tela.width, 0);
  // …ma il Worker è già nato: va chiuso lo stesso
  let uccisi = 0;
  const nato = motore({ crea: (o, w, alNascere) => { alNascere({ terminate: () => { uccisi++; } }); setTimeout(() => o.errorHandler('Error: 404'), 1); return new Promise(() => {}); } });
  await assert.rejects(leggiTesto('foto', { ...nato.finti, fermoMs: 5000 }), /404/);
  assert.equal(uccisi, 1);
  const fermo = motore({ leggi: () => new Promise(() => {}) });
  await assert.rejects(leggiTesto('foto', fermo.finti), /fermata/);
  assert.equal(fermo.chiusi, 1);
});

test('scaricare il motore: tutti i file, anche quello che lo avvia, e avanzamento', async () => {
  const chiesti = [];
  const passi = [];
  await scaricaMotore(opz, { avanza: (x) => passi.push(x), fetch: async (u) => { chiesti.push(u); return new Response(new Uint8Array(1000)); } });
  assert.deepEqual(chiesti.sort(), [`${opz.langPath}/tesseract.esm.min.js`, opz.workerPath, opz.corePath, `${opz.langPath}/ita.traineddata`].sort());
  assert.ok(passi.length >= 4 && passi.at(-1) === 1);
});

test('scaricare il motore: senza rete, sito irraggiungibile, risposta sbagliata, annullato', async () => {
  const giu = async () => { throw new TypeError('Load failed'); };
  await conOnLine(false, () => assert.rejects(scaricaMotore(opz, { fetch: giu }), rete('senza-rete')));
  await conOnLine(true, () => assert.rejects(scaricaMotore(opz, { fetch: giu }), rete('irraggiungibile')));
  await assert.rejects(scaricaMotore(opz, { fetch: async () => new Response('', { status: 404 }) }), rete('non-risponde'));
  const a = new AbortController();
  a.abort();
  await assert.rejects(scaricaMotore(opz, { segnale: a.signal, fetch: async (u, { signal }) => { signal.throwIfAborted(); } }), (e) => e.name === 'AbortError');
});

/** Un file che manda `quanti` pezzi, uno ogni `ogniMs`, e poi finisce o resta appeso; si ferma se lo si annulla. */
const file = (quanti, ogniMs, finisce, annullati = []) => async (u, { signal }) => new Response(new ReadableStream({
  async start(c) {
    signal.addEventListener('abort', () => { annullati.push(u); try { c.error(signal.reason); } catch { /* già finito */ } });
    for (let i = 0; i < quanti && !signal.aborted; i++) { c.enqueue(new Uint8Array(10)); await new Promise((r) => setTimeout(r, ogniMs)); }
    if (finisce && !signal.aborted) c.close();
  },
}));

test('scaricare il motore: se non arriva più niente si ferma tutto; lento ma vivo va bene', async () => {
  const annullati = [];
  await assert.rejects(scaricaMotore(opz, { fetch: file(2, 1, false, annullati), fermoMs: 60 }), rete('non-risponde'));
  assert.equal(annullati.length, 4);
  const mai = (u, { signal }) => new Promise((ok, ko) => signal.addEventListener('abort', () => ko(new DOMException('x', 'AbortError')))); // come Safari, senza il motivo
  await assert.rejects(scaricaMotore(opz, { fetch: mai, fermoMs: 20 }), rete('non-risponde'));
  // in tutto dura più del limite, ma ogni pezzo arriva in tempo
  await scaricaMotore(opz, { fetch: file(8, 20, true), fermoMs: 100 });
});

test('il modulo che non si carica è la rete, non la foto; e si può riprovare', async () => {
  const chiesti = [];
  const modulo = { default: { createWorker: async (...a) => a } };
  const importa = async (u) => { chiesti.push(u); if (chiesti.length === 1) throw new TypeError('Failed to fetch dynamically imported module'); return modulo; };
  await conOnLine(true, () => assert.rejects(creaLavoratore(opz, () => {}, importa), rete('irraggiungibile')));
  assert.deepEqual(await creaLavoratore(opz, () => {}, importa), ['ita', 1, opz]);
  await creaLavoratore(opz, () => {}, importa);
  const [primo, secondo, terzo] = chiesti;
  assert.match(primo, /vendor\/tesseract\/tesseract\.esm\.min\.js$/);
  assert.notEqual(secondo, primo, 'un import fallito il browser può ricordarlo: serve un altro indirizzo');
  assert.equal(secondo.replace(/\?.*/, ''), primo);
  assert.equal(terzo, secondo, 'quello riuscito si tiene');
});

test('se la rete cade mentre il motore si avvia è la rete, non la foto', async () => {
  // Quello che arriva da tesseract.js: lingua (Chrome, Safari, risposta sbagliata), core, worker che non si carica (senza messaggio).
  const guasti = ['TypeError: Failed to fetch', 'TypeError: Load failed', 'Error: Network error while fetching x/ita.traineddata. Response code: 503',
    "NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope'", undefined];
  for (const guasto of guasti) {
    const m = motore({ crea: (o) => { setTimeout(() => o.errorHandler(guasto), 1); return new Promise(() => {}); } });
    await conOnLine(true, () => assert.rejects(leggiTesto('foto', { ...m.finti, fermoMs: 5000 }), rete('irraggiungibile'), String(guasto)));
    const n = motore({ crea: async () => { throw guasto; } });
    await conOnLine(false, () => assert.rejects(leggiTesto('foto', n.finti), rete('senza-rete'), String(guasto)));
  }
  // motore già avviato, o guasto di altro tipo: non è la rete
  const dopo = motore({ leggi: async () => { throw 'TypeError: Failed to fetch'; } });
  await assert.rejects(leggiTesto('foto', dopo.finti), (e) => !rete('irraggiungibile')(e));
  const memoria = motore({ crea: async () => { throw 'RangeError: WebAssembly.Memory(): could not allocate memory'; } });
  await assert.rejects(leggiTesto('foto', memoria.finti), (e) => !rete('irraggiungibile')(e) && /memory/.test(e.message));
});

test('il Worker di tesseract.js si prende mentre nasce, e quello della pagina torna com’era', async () => {
  const nati = [];
  class Finto { constructor(u) { this.u = u; } }
  const prima = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  globalThis.Worker = Finto;
  try {
    const createWorker = (l, m, { workerPath }) => { const w = new globalThis.Worker(workerPath); assert.ok(w instanceof Finto); return new Promise(() => {}); };
    creaLavoratore(opz, (w) => nati.push(w), async () => ({ default: { createWorker } }));
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(nati.map((w) => w.u), [opz.workerPath]);
    assert.equal(globalThis.Worker, Finto);
  } finally {
    if (prima) Object.defineProperty(globalThis, 'Worker', prima); else delete globalThis.Worker;
  }
});
