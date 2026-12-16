import { test } from 'node:test';
import assert from 'node:assert/strict';
import { altro, conAltro, daChi, iniziale, nomeDi, pulisciNome } from '../js/persone.js';

const CASA = { id: 'c', membri: ['uno', 'due'], nomi: { uno: 'Anna', due: 'Dora' } };

test('altro: l’altra persona della casa, col suo nome se l’ha scritto', () => {
  assert.deepEqual(altro(CASA, 'uno'), { uid: 'due', nome: 'Dora' });
  assert.deepEqual(altro(CASA, 'due'), { uid: 'uno', nome: 'Anna' });
  assert.deepEqual(altro({ ...CASA, nomi: {} }, 'uno'), { uid: 'due', nome: null });
  assert.deepEqual(altro({ id: 'c', membri: ['uno', 'due'] }, 'uno'), { uid: 'due', nome: null });
});

test('altro: null se si è soli o la casa non c’è', () => {
  for (const casa of [null, { attesa: true }, { negato: true }, { id: 'c', membri: ['uno'] }]) assert.equal(altro(casa, 'uno'), null);
});

test('un nome letto dalla casa è testo corto, qualunque cosa ci sia scritto', () => {
  const con = (nome) => nomeDi({ ...CASA, nomi: { due: nome } }, 'due');
  assert.equal(con('  Maria   Grazia '), 'Maria Grazia');
  assert.equal(con('<b>Dora</b>'), '<b>Dora</b>');
  assert.equal([...con('🍷'.repeat(30))].length, 20);
  for (const x of ['', '   ', 5, null, {}, undefined]) assert.equal(con(x), null);
  assert.equal(nomeDi({ ...CASA, nomi: Object.create({ due: 'ereditato' }) }, 'due'), null);
  assert.equal(pulisciNome('a'.repeat(25)), 'a'.repeat(20));
});

test('come si dice: col nome o senza', () => {
  assert.equal(conAltro({ uid: 'due', nome: 'Dora' }), 'con Dora');
  assert.equal(conAltro({ uid: 'due', nome: null }), 'con l’altra persona');
  assert.equal(daChi(CASA, 'uno', 'uno'), 'da te');
  assert.equal(daChi(CASA, 'uno', 'due'), 'da Dora');
  assert.equal(daChi({ ...CASA, nomi: {} }, 'uno', 'due'), 'dall’altra persona');
  assert.equal(daChi(CASA, 'uno', null), null);
  assert.equal(iniziale('èlia'), 'È');
});
