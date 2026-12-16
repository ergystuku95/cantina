import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trova } from '../js/trova.js';
import { datiProva } from './aiuti-dom.mjs';

const nomi = (g) => g.map((x) => x.nome);
const vino = (nome, marca = null, i = 0) => ({ codice: String(9000000000000 + i), nome, marca, den: null, vit: null, tipologia: null });

test('trova nei tre gruppi', () => {
  const r = trova(datiProva(), 'pecorino');
  assert.deepEqual(nomi(r.vitigni), ['Pecorino']);
  assert.deepEqual(nomi(r.vini), ['Pecorino Terre di Chieti']);
  assert.deepEqual(r.denominazioni, []);
  assert.deepEqual(nomi(trova(datiProva(), 'CHIÀNTI').denominazioni), ['Chianti']);
});

test('per produttore, e con più parole', () => {
  const d = datiProva();
  assert.equal(trova(d, 'cantina prova').vini.length, 2);
  assert.deepEqual(nomi(trova(d, 'prova pecor').vini), ['Pecorino Terre di Chieti']);
});

test('solo per inizio di parola', () => {
  const d = datiProva();
  assert.deepEqual(trova(d, 'corino').vini, []);
  assert.equal(trova(d, 'chie').denominazioni[0].id, 'terre-di-chieti');
});

test('anche per variante del nome', () => {
  const d = datiProva((g) => g.vitigni[0].varianti.push('Vissanello'));
  assert.deepEqual(nomi(trova(d, 'vissan').vitigni), ['Pecorino']);
});

test('servono almeno 2 lettere', () => {
  for (const t of ['', ' ', 'p', "'", undefined]) {
    assert.deepEqual(trova(datiProva(), t), { denominazioni: [], vitigni: [], vini: [], altri: { denominazioni: 0, vitigni: 0, vini: 0 } });
  }
});

test('prima i nomi che iniziano col testo', () => {
  const d = datiProva((g) => { g.catalogo = [vino('Gran Rosso Conero', null, 1), vino('Bianco', 'Rosso srl', 2), vino('Rosso Piceno', null, 3)]; });
  assert.deepEqual(nomi(trova(d, 'rosso').vini), ['Rosso Piceno', 'Gran Rosso Conero', 'Bianco']);
});

test('al massimo 20 per gruppo, e dice quanti ne restano', () => {
  const d = datiProva((g) => { g.catalogo = Array.from({ length: 33 }, (_, i) => vino(`Rosso ${i}`, null, i)); });
  const r = trova(d, 'rosso');
  assert.equal(r.vini.length, 20);
  assert.equal(r.altri.vini, 13);
});

test('l’indice si calcola una volta sola', () => {
  let letture = 0;
  const d = datiProva((g) => {
    g.catalogo = Array.from({ length: 3700 }, (_, i) => {
      const v = vino('', 'Cantina', i);
      Object.defineProperty(v, 'nome', { enumerable: true, get() { letture++; return `Vino ${i}`; } });
      return v;
    });
  });
  trova(d, 'vino 12');
  const prima = letture;
  trova(d, 'vino 3');
  trova(d, 'cantina');
  assert.equal(letture, prima);
});
