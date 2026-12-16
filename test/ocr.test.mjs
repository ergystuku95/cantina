import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { leggiTesto, opzioniOcr, PESO_MOTORE } from '../js/ocr.js';
import { ErroreRete } from '../js/off.js';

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
  const locali = ['worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'ita.traineddata'].map((f) => `vendor/tesseract/${f}`);
  assert.ok(locali.every(existsSync));
  const vero = locali.reduce((s, f) => s + statSync(f).size, 0);
  assert.ok(Math.abs(vero - PESO_MOTORE) < vero * 0.02, `${vero} / ${PESO_MOTORE}`);
});

/** Un motore finto: il lavoratore conta quante volte lo si chiude. */
function motore({ leggi = async () => ({ data: { text: 'SOAVE\n' } }), crea } = {}) {
  const m = { chiusi: 0, opzioni: null };
  const worker = { recognize: (...a) => leggi(m.opzioni, ...a), terminate: async () => { m.chiusi++; } };
  m.finti = {
    opzioni: opz, prepara: async () => 'tela', scarica: async () => {}, fermoMs: 30,
    crea: async (o) => { m.opzioni = o; return crea ? crea(o, worker) : worker; },
  };
  return m;
}

test('legge, racconta a che punto è e chiude il lavoratore', async () => {
  const passi = [];
  const m = motore({ leggi: async ({ logger }, tela) => {
    assert.equal(tela, 'tela');
    logger({ status: 'recognizing text', progress: 0.5 });
    return { data: { text: 'SOAVE\n' } };
  } });
  m.finti.scarica = async (o, { avanza }) => { avanza(0.5); avanza(1); };
  assert.equal(await leggiTesto('foto', { ...m.finti, avanza: (p) => passi.push(p) }), 'SOAVE\n');
  assert.deepEqual(passi.map((p) => p.fase), ['scarico', 'scarico', 'lettura']);
  for (let i = 1; i < passi.length; i++) assert.ok(passi[i].quanto > passi[i - 1].quanto && passi[i].quanto <= 1);
  assert.equal(m.chiusi, 1);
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
});

test('lettura fallita o bloccata: errore, mai un’attesa infinita', async () => {
  const rotto = motore({ leggi: async () => { throw 'RuntimeError: memory access out of bounds'; } });
  await assert.rejects(leggiTesto('foto', rotto.finti), (e) => e instanceof Error && /memory/.test(e.message));
  assert.equal(rotto.chiusi, 1);
  // se il modello non si carica tesseract.js lo dice solo a errorHandler, e la sua promessa non finisce mai
  const senzaModello = motore({ crea: (o) => { setTimeout(() => o.errorHandler('Error: 404'), 1); return new Promise(() => {}); } });
  await assert.rejects(leggiTesto('foto', { ...senzaModello.finti, fermoMs: 5000 }), /404/);
  const fermo = motore({ leggi: () => new Promise(() => {}) });
  await assert.rejects(leggiTesto('foto', fermo.finti), /fermata/);
  assert.equal(fermo.chiusi, 1);
});

test('scaricare il motore: file giusti, avanzamento, e senza rete un ErroreRete', async () => {
  const { scaricaMotore } = await import('../js/ocr.js');
  const chiesti = [];
  const passi = [];
  await scaricaMotore(opz, { avanza: (x) => passi.push(x), fetch: async (u) => { chiesti.push(u); return new Response(new Uint8Array(1000)); } });
  assert.deepEqual(chiesti.sort(), [opz.workerPath, opz.corePath, `${opz.langPath}/ita.traineddata`].sort());
  assert.ok(passi.length >= 3 && passi.at(-1) === 1);
  await assert.rejects(scaricaMotore(opz, { fetch: async () => { throw new TypeError('Load failed'); } }), (e) => e instanceof ErroreRete && e.tipo === 'senza-rete');
  await assert.rejects(scaricaMotore(opz, { fetch: async () => new Response('', { status: 404 }) }), (e) => e instanceof ErroreRete && e.tipo === 'non-risponde');
  const a = new AbortController();
  a.abort();
  await assert.rejects(scaricaMotore(opz, { segnale: a.signal, fetch: async (u, { signal }) => { signal.throwIfAborted(); } }), (e) => e.name === 'AbortError');
});
