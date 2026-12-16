import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cercaCodice, ErroreRete } from '../js/off.js';
import { conOnLine, rete } from './aiuti-rete.mjs';
import { creaContesto } from '../js/catalogo.js';

const leggi = (f) => JSON.parse(readFileSync(new URL(`./fixture/${f}`, import.meta.url), 'utf8'));
const ctx = creaContesto(leggi('denominazioni-mini.json'), leggi('vitigni-mini.json'));
const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const risposta = (corpo, status) => async () => json(corpo, status);
const vino = (altro = {}) => ({ status: 1, product: { code: '8000000000101', product_name: "Montepulciano d'Abruzzo", brands: 'Cantina Prova,Altra',
  quantity: '750 ml', categories_tags: ['en:beverages', 'en:wines', 'en:red-wines'], nutriments: { alcohol: 13 }, image_front_small_url: 'https://example.org/f.jpg', ...altro } });

test('un vino: la voce come quelle del catalogo', async () => {
  const e = await cercaCodice('8000000000101', { fetch: risposta(vino()), ctx });
  assert.equal(e.esito, 'vino');
  assert.deepEqual({ ...e.voce, den: e.voce.den?.id, vit: e.voce.vit?.id }, {
    codice: '8000000000101', nome: "Montepulciano d'Abruzzo", marca: 'Cantina Prova', formato: '750 ml', gradi: 13, tipologia: 'rosso',
    den: 'montepulciano-d-abruzzo', vit: 'montepulciano', foto: 'https://example.org/f.jpg',
  });
});

test('non è un vino, non c’è', async () => {
  assert.deepEqual(await cercaCodice('8000000000001', { fetch: risposta({ status: 1, product: { code: '8000000000001', product_name: 'Birra', categories_tags: ['en:beers'] } }), ctx }), { esito: 'non-vino', nome: 'Birra' });
  assert.equal((await cercaCodice('8000000000002', { fetch: risposta({ status: 0 }), ctx })).esito, 'non-trovato');
  assert.equal((await cercaCodice('8000000000002', { fetch: risposta({ status: 0, status_verbose: 'product not found' }, 404), ctx })).esito, 'non-trovato');
});

test('il nome di ciò che non è un vino: prima quello italiano, entità decodificate', async () => {
  const p = { product_name: 'Vinegar', product_name_it: 'Aceto &quot;vecchio&quot;', categories_tags: ['en:vinegars'] };
  assert.deepEqual(await cercaCodice('8000000000101', { fetch: risposta({ status: 1, product: p }), ctx }), { esito: 'non-vino', nome: 'Aceto "vecchio"' });
  assert.deepEqual(await cercaCodice('8000000000101', { fetch: risposta({ status: 1, product: { categories_tags: ['en:vinegars'] } }), ctx }), { esito: 'non-vino', nome: null });
});

test('un vino senza nome, o un prodotto senza categorie: scheda incompleta, non un errore', async () => {
  const incompleto = { esito: 'non-trovato', incompleto: true };
  assert.deepEqual(await cercaCodice('8000000000101', { fetch: risposta(vino({ product_name: ' ' })), ctx }), incompleto);
  assert.deepEqual(await cercaCodice('8000000000101', { fetch: risposta({ status: 1, product: { product_name: 'Boh', categories_tags: [] } }), ctx }), incompleto);
});

test('la richiesta: indirizzo, campi della v2, niente cache né dati personali', async () => {
  const chieste = [];
  await cercaCodice('8000000000101', { fetch: async (u, o) => { chieste.push([new URL(u), o]); return json(vino()); }, ctx });
  assert.equal(chieste.length, 1);
  const [u, o] = chieste[0];
  assert.equal(u.origin + u.pathname, 'https://world.openfoodfacts.org/api/v2/product/8000000000101');
  const campi = u.searchParams.get('fields').split(',');
  for (const c of ['code', 'product_name', 'product_name_it', 'generic_name', 'generic_name_it', 'brands', 'quantity', 'categories_tags',
    'nutriments', 'image_front_small_url', 'image_small_url']) assert.ok(campi.includes(c), c);
  assert.equal(o.cache, 'no-store');
  assert.equal(o.credentials, 'omit');
  assert.equal(o.method ?? 'GET', 'GET');
});

test('UPC-A: prima con lo zero davanti, poi senza; la voce tiene la forma a 13 cifre', async () => {
  const chieste = [];
  const fetch = async (u) => { chieste.push(new URL(u).pathname.split('/').pop()); return chieste.length === 1 ? json({ status: 0 }, 404) : json(vino({ code: '036000291452' })); };
  const e = await cercaCodice('036000291452', { fetch, ctx });
  assert.deepEqual(chieste, ['0036000291452', '036000291452']);
  assert.equal(e.voce.codice, '0036000291452');
});

test('codice che non è un codice: nessuna richiesta', async () => {
  for (const c of ['1', '1234567890', '../../x', '80000000001?1', '']) {
    assert.equal((await cercaCodice(c, { fetch: () => assert.fail('non doveva chiedere'), ctx })).esito, 'non-trovato');
  }
});

test('senza rete', async () => {
  await assert.rejects(cercaCodice('8000000000003', { fetch: () => Promise.reject(new TypeError('Load failed')), ctx }), ErroreRete);
  const giu = () => Promise.reject(new TypeError('Load failed'));
  await conOnLine(false, () => assert.rejects(cercaCodice('8000000000003', { fetch: giu, ctx }), rete('senza-rete')));
  // il telefono si dice collegato: non si può dire che è senza rete
  await conOnLine(true, () => assert.rejects(cercaCodice('8000000000003', { fetch: giu, ctx }), rete('irraggiungibile')));
  // la risposta si interrompe a metà
  const rotta = async () => ({ ok: true, status: 200, json: () => Promise.reject(new TypeError('Load failed')) });
  await conOnLine(false, () => assert.rejects(cercaCodice('8000000000003', { fetch: rotta, ctx }), rete('senza-rete')));
  await conOnLine(true, () => assert.rejects(cercaCodice('8000000000003', { fetch: rotta, ctx }), rete('irraggiungibile')));
});

test('il catalogo online non risponde: 429, 5xx, HTML, JSON strano', async () => {
  const html = async () => new Response('<!doctype html><h1>Manutenzione</h1>', { status: 200 });
  for (const fetch of [risposta({}, 429), risposta({ status: 0 }, 503), html, risposta(null), risposta({}), risposta({ status: 1 }),
    async () => new Response('non trovato', { status: 404 })]) {
    await assert.rejects(cercaCodice('8000000000003', { fetch, ctx }), rete('non-risponde'));
  }
});

test('troppo lento: dopo il tempo massimo è un errore di rete, e la richiesta si ferma', async () => {
  let fermata = false;
  const lenta = (u, { signal }) => new Promise((ok, ko) => signal.addEventListener('abort', () => { fermata = true; ko(signal.reason); }));
  await conOnLine(true, () => assert.rejects(cercaCodice('8000000000003', { fetch: lenta, ctx, tempoMs: 10 }), rete('non-risponde')));
  assert.equal(fermata, true);
  await conOnLine(false, () => assert.rejects(cercaCodice('8000000000003', { fetch: lenta, ctx, tempoMs: 10 }), rete('senza-rete')));
});

test('il tempo massimo vale per tutta la ricerca, non per ogni forma del codice', async () => {
  const orologi = [];
  const fetch = (u, { signal }) => {
    orologi.push(signal);
    return orologi.length === 1 ? json({ status: 0 }, 404) : new Promise((ok, ko) => signal.addEventListener('abort', () => ko(signal.reason)));
  };
  await assert.rejects(cercaCodice('036000291452', { fetch, ctx, tempoMs: 20 }), rete('non-risponde'));
  assert.equal(orologi.length, 2);
  assert.equal(orologi[0], orologi[1], 'un orologio solo');
});

test('se si cambia pagina la richiesta si ferma, e non è un errore di rete', async () => {
  const lenta = (u, { signal }) => new Promise((ok, ko) => signal.addEventListener('abort', () => ko(signal.reason)));
  const interruttore = new AbortController();
  const p = cercaCodice('8000000000003', { fetch: lenta, ctx, segnale: interruttore.signal });
  interruttore.abort();
  await assert.rejects(p, (e) => e.name === 'AbortError');
  await assert.rejects(cercaCodice('8000000000003', { fetch: () => assert.fail('già chiusa'), ctx, segnale: interruttore.signal }), (e) => e.name === 'AbortError');
});
