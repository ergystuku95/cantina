import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { caricaDati } from '../js/dati-vini.js';

const leggi = (f) => readFileSync(new URL(`./fixture/valida/${f}`, import.meta.url), 'utf8');

test('caricaDati: file, mappe e indici', async () => {
  const chiesti = [];
  const dati = await caricaDati({ fetch: async (u) => { chiesti.push(u); return new Response(leggi(u.replace('dati/', ''))); } });
  assert.deepEqual(chiesti.sort(), ['dati/catalogo.json', 'dati/denominazioni.json', 'dati/meta.json', 'dati/vitigni.json']);
  assert.equal(dati.perCodice.get(dati.catalogo[0].codice), dati.catalogo[0]);
  assert.equal(dati.mappaDen.get(dati.denominazioni[0].id), dati.denominazioni[0]);
  assert.equal(dati.mappaVit.get(dati.vitigni[0].id), dati.vitigni[0]);
  assert.ok(dati.indiceDen[0].frase && dati.indiceVit[0].frase);
  assert.match(dati.meta.aggiornato, /^\d{4}-/);
});

test('caricaDati: se un file manca è un errore, non dati a metà', async () => {
  await assert.rejects(caricaDati({ fetch: async () => new Response('', { status: 404 }) }), /404/);
});
