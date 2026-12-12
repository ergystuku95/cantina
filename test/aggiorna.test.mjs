import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creaContesto } from '../js/catalogo.js';
import { scaricaTutto, costruisciCatalogo, confronta, controllaRiduzione, USER_AGENT } from '../strumenti/aggiorna-catalogo.mjs';

const leggi = (u) => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const ctx = creaContesto(leggi('../dati/denominazioni.json'), leggi('../dati/vitigni.json'));
const pagina = leggi('./fixture/off-pagina-1.json');
const risp = (corpo, ok = true, status = 200) => ({ ok, status, json: async () => corpo });

function finta(chiamate, fn) {
  return async (url, opz) => { chiamate.push({ url, headers: opz?.headers ?? {} }); return fn(url, chiamate.length); };
}

test('costruisciCatalogo: solo vini, senza doppioni, ordinato', () => {
  const c = costruisciCatalogo(pagina.products, ctx);
  assert.deepEqual(c.map((v) => v.codice), ['8001234567890', '8002222222222', '8003333333333']);
  const ch = c[1];
  assert.equal(ch.nome, 'Chianti Classico');
  assert.equal(ch.marca, 'Castello');
  assert.equal(ch.gradi, null);
  assert.equal(ch.foto, null);
  const [p1, birra] = [pagina.products[0], pagina.products[2]];
  assert.equal(costruisciCatalogo([p1, p1, birra], ctx).length, 1);
});

test('controllaRiduzione', () => {
  assert.throws(() => controllaRiduzione(Array(1000), Array(700)));
  assert.doesNotThrow(() => controllaRiduzione(Array(1000), Array(850)));
  assert.doesNotThrow(() => controllaRiduzione([], []));
});

test('confronta', () => {
  const a = { codice: '1', nome: 'A' }, b = { codice: '2', nome: 'B' }, c = { codice: '3', nome: 'C' };
  const r = confronta([a, b], [a, { ...b, nome: 'B2' }, c]);
  assert.deepEqual(r, { nuovi: 1, tolti: 0, cambiati: 1 });
  assert.deepEqual(confronta([a, b], [a]), { nuovi: 0, tolti: 1, cambiati: 0 });
});

test('scaricaTutto: pause, User-Agent, due ricerche, unione', async () => {
  const chiamate = [], pause = [];
  const f = finta(chiamate, (url) => risp({ ...pagina, products: url.includes('wines-from-italy') ? [pagina.products[5]] : pagina.products }));
  const prodotti = await scaricaTutto({ fetch: f, attendi: async (ms) => { pause.push(ms); }, pausaMs: 7000 });
  assert.equal(chiamate.length, 2);
  assert.equal(pause.length, 1);
  assert.ok(pause.every((ms) => ms >= 7000));
  assert.match(chiamate[0].headers['User-Agent'], /^Cantina\/1\.0/);
  assert.equal(chiamate[0].headers['User-Agent'], USER_AGENT);
  assert.match(chiamate[0].url, /categories_tags=en%3Awines|categories_tags=en:wines/);
  assert.match(chiamate[0].url, /page_size=100/);
  assert.match(chiamate[0].url, /fields=code,/);
  assert.ok(prodotti.length >= pagina.products.length);
});

test('scaricaTutto: più pagine fino a page_count', async () => {
  const chiamate = [];
  const f = finta(chiamate, (url) => {
    const p = Number(/page=(\d+)/.exec(url)[1]);
    return risp({ count: 3, page: p, page_count: 2, page_size: 100, products: [{ code: String(p) }] });
  });
  const r = await scaricaTutto({ fetch: f, attendi: async () => {}, pausaMs: 1 });
  assert.equal(chiamate.length, 4);
  assert.equal(r.length, 4);
});

test('scaricaTutto: pagina vuota ferma', async () => {
  const chiamate = [];
  const f = finta(chiamate, () => risp({ page_count: 9, products: [] }));
  await scaricaTutto({ fetch: f, attendi: async () => {}, pausaMs: 1 });
  assert.equal(chiamate.length, 2);
});

test('scaricaTutto: ritenta 2 volte poi errore', async () => {
  const chiamate = [], pause = [];
  const f = finta(chiamate, () => risp({}, false, 503));
  await assert.rejects(scaricaTutto({ fetch: f, attendi: async (ms) => { pause.push(ms); }, pausaMs: 7000 }));
  assert.equal(chiamate.length, 3);
  assert.ok(pause.some((ms) => ms >= 30000));
});

test('scaricaTutto: un errore poi ok', async () => {
  const chiamate = [];
  const f = finta(chiamate, (url, n) => (n === 1 ? risp({}, false, 500) : risp({ page_count: 1, products: [{ code: '1' }] })));
  const r = await scaricaTutto({ fetch: f, attendi: async () => {}, pausaMs: 1 });
  assert.equal(r.length, 2);
});

test('main: scrive, poi aggiorna solo controllato se invariato', async () => {
  const { mkdtempSync, copyFileSync, readFileSync: rd } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { main } = await import('../strumenti/aggiorna-catalogo.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'cantina-'));
  for (const n of ['denominazioni', 'vitigni']) copyFileSync(new URL(`../dati/${n}.json`, import.meta.url), join(dir, `${n}.json`));
  const f = async () => risp({ ...pagina, products: pagina.products });
  const base = { cartella: dir, fetchFn: f, attendi: async () => {}, pausaMs: 1 };
  await main({ ...base, oggi: '2026-01-01' });
  assert.deepEqual(JSON.parse(rd(join(dir, 'meta.json'), 'utf8')), { aggiornato: '2026-01-01', controllato: '2026-01-01', vini: 3, nuovi: 3, tolti: 0 });
  await main({ ...base, oggi: '2026-02-01' });
  const m = JSON.parse(rd(join(dir, 'meta.json'), 'utf8'));
  assert.equal(m.aggiornato, '2026-01-01');
  assert.equal(m.controllato, '2026-02-01');
  assert.equal(rd(join(dir, 'catalogo.json'), 'utf8').split('\n').length, 6);
});
