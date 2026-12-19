import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conCodice, rottaDa, rotta, NOMI_VISTE } from '../js/rotte.js';

const HOME = { vista: 'home', parametri: [] };

test('rottaDa: vista e parametri', () => {
  assert.deepEqual(rottaDa('#scheda/catalogo/8001234567890'), { vista: 'scheda', parametri: ['catalogo', '8001234567890'] });
  assert.deepEqual(rottaDa('#scheda/den/offida/rosso'), { vista: 'scheda', parametri: ['den', 'offida', 'rosso'] });
  assert.deepEqual(rottaDa('#cerca'), { vista: 'cerca', parametri: [] });
  assert.deepEqual(rottaDa('#assaggio/abc'), { vista: 'assaggio', parametri: ['abc'] });
  assert.deepEqual(rottaDa('#lista/in-casa'), { vista: 'lista', parametri: ['in-casa'] });
  assert.deepEqual(rottaDa('#correggi/catalogo/8001234567890/den'), { vista: 'correggi', parametri: ['catalogo', '8001234567890', 'den'] });
  assert.deepEqual(rottaDa('#nuovo/etichetta/den/offida'), { vista: 'nuovo', parametri: ['etichetta', 'den', 'offida'] });
  assert.deepEqual(rottaDa('#modifica/abc'), { vista: 'modifica', parametri: ['abc'] });
});

test('rottaDa: vuota, sconosciuta o rotta → home', () => {
  for (const h of ['', '#', undefined, '#boh', '#toString', '#scheda', '#scheda/den', '#scheda/den/', '#scheda/boh/x', '#cerca/%E0%A4%A',
    '#assaggio', '#correggi/den/x', '#correggi/casa', '#nuovo/etichetta/den', '#nuovo/boh/den/offida', '#nuovo/scheda/casa/x', '#modifica']) {
    assert.deepEqual(rottaDa(h), HOME, String(h));
  }
});

test('rotta e rottaDa sono una l’inverso dell’altra', () => {
  const parametri = ['casa', "è un/vino d'oro #1 100%"];
  assert.deepEqual(rottaDa(rotta('scheda', ...parametri)), { vista: 'scheda', parametri });
  assert.equal(rotta('home'), '#home');
});

test('il codice a barre che segue la ricerca sta in fondo all’indirizzo, e non è un parametro', () => {
  const scansionato = conCodice(rotta('cerca', 'cos’è?'), { codice: '4012345678901' });
  assert.deepEqual(rottaDa(scansionato), { vista: 'cerca', parametri: ['cos’è?'], codice: '4012345678901', digitato: false });
  assert.deepEqual(rottaDa(conCodice('#cerca', { codice: '96385074', digitato: true })), { vista: 'cerca', parametri: [], codice: '96385074', digitato: true });
  assert.equal(conCodice(rotta('cerca', 'x?'), {}), rotta('cerca', 'x?'));
  for (const h of ['#cerca?codice=abc', '#cerca?boh=4012345678901', '#cerca?']) assert.deepEqual(rottaDa(h), { vista: 'cerca', parametri: [] }, h);
});

test('tutte le rotte del progetto', () => {
  assert.deepEqual([...NOMI_VISTE].sort(), ['accesso', 'assaggio', 'cerca', 'correggi', 'gusto', 'home', 'impara', 'info', 'insieme',
    'lista', 'modifica', 'nuovo', 'scansiona', 'scheda', 'stasera']);
});
