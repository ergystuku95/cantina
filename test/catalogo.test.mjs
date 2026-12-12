import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { voceDaProdotto, eVino, creaContesto } from '../js/catalogo.js';

const leggi = (n) => JSON.parse(readFileSync(new URL(`../dati/${n}.json`, import.meta.url), 'utf8'));
const ctx = creaContesto(leggi('denominazioni'), leggi('vitigni'));

test('codice non valido o assente: null', () => {
  assert.equal(voceDaProdotto({ code: '12AB', product_name: 'x', categories_tags: ['en:wines'] }, ctx), null);
  assert.equal(voceDaProdotto({ product_name: 'x' }, ctx), null);
});
test('senza nome: null', () => {
  assert.equal(voceDaProdotto({ code: '8001234567890', product_name: '  ' }, ctx), null);
});
test('eVino', () => {
  assert.equal(eVino({ code: '8001234567890', categories_tags: ['en:beers'] }), false);
  assert.equal(eVino({ categories_tags: ['en:wines'] }), true);
  assert.equal(eVino({}), false);
});
test('Pecorino Terre di Chieti', () => {
  const v = voceDaProdotto({
    code: '8001234567890', product_name: 'Pecorino Terre di Chieti IGT', brands: 'Tollo, Altro', quantity: '75 cl',
    categories_tags: ['en:wines', 'en:white-wines'], nutriments: { alcohol_100g: 13 },
    image_front_small_url: 'https://x.it/a.jpg',
  }, ctx);
  assert.deepEqual([v.den.id, v.vit.id, v.tipologia], ['terre-di-chieti', 'pecorino', 'bianco']);
  assert.deepEqual(Object.keys(v.den).sort(), ['id', 'sicurezza']);
  assert.deepEqual(Object.keys(v.vit).sort(), ['id', 'sicurezza']);
  assert.equal(v.marca, 'Tollo');
  assert.equal(v.formato, '75 cl');
  assert.equal(v.gradi, 13);
  assert.equal(v.foto, 'https://x.it/a.jpg');
  assert.equal(v.codice, '8001234567890');
});
test('campi opzionali: null e valori fuori range', () => {
  const v = voceDaProdotto({ code: '12345678', product_name_it: 'Vino', product_name: 'Wine',
    nutriments: { alcohol: 60 }, image_small_url: 'http://x.it/a.jpg' }, ctx);
  assert.equal(v.nome, 'Vino');
  assert.deepEqual([v.marca, v.formato, v.gradi, v.foto, v.den, v.vit], [null, null, null, null, null, null]);
});
