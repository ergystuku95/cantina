import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLOSSARIO } from '../js/glossario.js';
import { DOMANDE } from '../js/vocabolario.js';
import { disegnaVista, testoDi } from './aiuti-dom.mjs';

test('impara: quattro passi, le cinque cose da sentire con le loro parole, il glossario', async () => {
  const doc = await disegnaVista('impara', [], { dati: null, accesso: null }); // si apre senza accesso e senza catalogo
  assert.equal(testoDi(doc.querySelector('h1')), 'Impara');
  const passi = [...doc.querySelectorAll('ol li')];
  assert.deepEqual(passi.map((p) => testoDi(p.querySelector('h3'))), ['Guarda', 'Annusa', 'Assaggia', 'Decidi']);
  for (const p of passi) assert.equal(testoDi(p.querySelector('p')).match(/[.!?](?= |$)/g).length, 1, 'una frase sola');
  const testo = testoDi(doc.querySelector('main'));
  for (const d of DOMANDE) for (const parola of [d.nome, d.spiegazione, ...d.etichette]) assert.ok(testo.includes(parola), `${d.nome}: ${parola}`);
  const voci = [...doc.querySelectorAll('dl dt')].map(testoDi);
  assert.deepEqual(voci, GLOSSARIO.map((v) => v.nome));
  assert.ok(voci.length <= 12);
});

test('impara: si legge in due minuti, e non è un esame', async () => {
  const testo = testoDi((await disegnaVista('impara')).querySelector('main'));
  assert.ok(testo.split(' ').length <= 450, `${testo.split(' ').length} parole`);
  assert.doesNotMatch(testo, /quiz|esame|punteggio|corrett|sbagliato\b/i);
});
