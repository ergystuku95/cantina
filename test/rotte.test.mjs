import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rottaDa, rotta, NOMI_VISTE } from '../js/rotte.js';

const HOME = { vista: 'home', parametri: [] };

test('rottaDa: vista e parametri', () => {
  assert.deepEqual(rottaDa('#scheda/catalogo/8001234567890'), { vista: 'scheda', parametri: ['catalogo', '8001234567890'] });
  assert.deepEqual(rottaDa('#scheda/den/offida/rosso'), { vista: 'scheda', parametri: ['den', 'offida', 'rosso'] });
  assert.deepEqual(rottaDa('#cerca'), { vista: 'cerca', parametri: [] });
  assert.deepEqual(rottaDa('#assaggio/abc'), { vista: 'assaggio', parametri: ['abc'] });
  assert.deepEqual(rottaDa('#lista/in-casa'), { vista: 'lista', parametri: ['in-casa'] });
  assert.deepEqual(rottaDa('#correggi/catalogo/8001234567890/den'), { vista: 'correggi', parametri: ['catalogo', '8001234567890', 'den'] });
  assert.deepEqual(rottaDa('#nuovo/etichetta/den/offida'), { vista: 'nuovo', parametri: ['etichetta', 'den', 'offida'] });
});

test('rottaDa: vuota, sconosciuta o rotta → home', () => {
  for (const h of ['', '#', undefined, '#boh', '#toString', '#scheda', '#scheda/den', '#scheda/den/', '#scheda/boh/x', '#cerca/%E0%A4%A',
    '#assaggio', '#correggi/den/x', '#correggi/casa', '#nuovo/etichetta/den', '#nuovo/boh/den/offida', '#nuovo/scheda/casa/x']) {
    assert.deepEqual(rottaDa(h), HOME, String(h));
  }
});

test('rotta e rottaDa sono una l’inverso dell’altra', () => {
  const parametri = ['casa', "è un/vino d'oro #1 100%"];
  assert.deepEqual(rottaDa(rotta('scheda', ...parametri)), { vista: 'scheda', parametri });
  assert.equal(rotta('home'), '#home');
});

test('tutte le rotte del progetto', () => {
  assert.deepEqual([...NOMI_VISTE].sort(), ['accesso', 'assaggio', 'cerca', 'correggi', 'gusto', 'home', 'impara', 'info', 'insieme',
    'lista', 'nuovo', 'scansiona', 'scheda', 'stasera']);
});
