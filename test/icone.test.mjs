import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { icona, montaIcone, NOMI_ICONE } from '../js/icone.js';
import { DOMANDE, PROFUMI, ABBINAMENTI, CIBI } from '../js/vocabolario.js';

const pagina = () => {
  const doc = new JSDOM('<!doctype html><body><main></main></body>').window.document;
  globalThis.document = doc;
  return doc;
};

test('montaIcone inserisce lo sprite una volta sola, con 100 icone', () => {
  const doc = pagina();
  montaIcone(doc);
  montaIcone(doc);
  assert.equal(doc.querySelectorAll('body > svg').length, 1);
  assert.equal(doc.querySelectorAll('symbol').length, 100);
  assert.equal(NOMI_ICONE.size, 100);
});

test('icona: svg decorativo che rimanda allo sprite', () => {
  const doc = pagina();
  montaIcone(doc);
  const i = icona('cerca', 'm');
  assert.equal(i.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(i.getAttribute('aria-hidden'), 'true');
  assert.deepEqual([...i.classList], ['i', 'm']);
  assert.equal(i.querySelector('use').getAttribute('href'), '#i-cerca');
  assert.ok(doc.getElementById('i-cerca'));
});

test('icona: un nome che non esiste è un errore', () => {
  pagina();
  assert.throws(() => icona('pippo'), /pippo/);
});

test('ogni voce del vocabolario ha la sua icona', () => {
  for (const x of [...DOMANDE, ...PROFUMI, ...ABBINAMENTI, ...CIBI]) assert.ok(NOMI_ICONE.has(x.id), x.id);
});

test('ogni icona("…") scritta nel codice esiste', () => {
  const file = readdirSync('js', { recursive: true }).filter((f) => f.endsWith('.js'));
  for (const f of file) {
    for (const [, nome] of readFileSync(`js/${f}`, 'utf8').matchAll(/\bicona\('([^']+)'/g)) {
      assert.ok(NOMI_ICONE.has(nome), `${f}: ${nome}`);
    }
  }
});
