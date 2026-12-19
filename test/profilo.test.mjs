import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { profiloBottiglia, tipologiaDedotta } from '../js/profilo.js';
import { controllaDenominazioni, controllaVitigni } from '../strumenti/controlla-dati.mjs';

const leggi = (f) => JSON.parse(readFileSync(new URL(`./fixture/${f}`, import.meta.url), 'utf8'));
const dens = leggi('profilo-den.json');
const vits = leggi('profilo-vit.json');
const D = new Map(dens.map((d) => [d.id, d]));
const V = new Map(vits.map((v) => [v.id, v]));
const c = (id) => (id ? { id, sicurezza: 'certo' } : null);
const prof = (den, vit, tipologia = null) => profiloBottiglia({ den: c(den), vit: c(vit), tipologia }, D, V);

test('le fixture sono valide', () => {
  assert.deepEqual(controllaDenominazioni(dens, new Set(V.keys())), []);
  assert.deepEqual(controllaVitigni(vits, new Set(D.keys())), []);
});

test('denominazione non larga con scheda → profilo della denominazione', () => {
  const p = profiloBottiglia({ den: { id: 'verdicchio-dei-castelli-di-jesi' }, vit: null, tipologia: 'bianco' }, D, V);
  assert.equal(p.origine.tipo, 'denominazione');
  assert.equal(p.stato, 'completo');
  assert.equal(p.tipologia, 'bianco');
  assert.equal(p.avviso, null);
  assert.equal(p.parole, 'Scheda Verdicchio');
  assert.equal('zona' in p, false);
});

test('denominazione larga + vitigno noto → riga della regione', () => {
  const p = profiloBottiglia({ den: { id: 'terre-di-chieti' }, vit: { id: 'pecorino' }, tipologia: 'bianco' }, D, V);
  assert.deepEqual([p.origine.tipo, p.origine.nome], ['vitigno', "Pecorino d'Abruzzo"]);
  assert.equal(p.avviso, null);
  assert.equal('regioni' in p || 'etichetta' in p, false);
});

test('denominazione larga + vitigno ignoto → scheda con avviso', () => {
  const p = profiloBottiglia({ den: { id: 'terre-di-chieti' }, vit: null, tipologia: 'bianco' }, D, V);
  assert.equal(p.avviso, 'Profilo generico: dipende dal vitigno');
  assert.equal(p.origine.tipo, 'denominazione');
});

test('senza scheda → in-arrivo', () => {
  assert.equal(profiloBottiglia({ den: { id: 'chianti' }, vit: null, tipologia: 'rosso' }, D, V).stato, 'in-arrivo');
  assert.deepEqual(prof('chianti', null, 'rosso').base, {
    nome: 'Chianti', tipo: 'DOCG', regione: 'Toscana', vitigni: ['Sangiovese'] });
});

test('niente di niente → sconosciuto', () => {
  assert.equal(profiloBottiglia({ den: null, vit: null, tipologia: null }, D, V).stato, 'sconosciuto');
  assert.equal(prof('non-esiste', 'neppure').stato, 'sconosciuto');
});

test('R15: Chianti + sangiovese noto → profilo del vitigno con avviso', () => {
  const p = prof('chianti', 'sangiovese', 'rosso');
  assert.equal(p.stato, 'completo');
  assert.deepEqual(p.origine, { tipo: 'vitigno', nome: 'In generale' });
  assert.equal(p.avviso, 'La scheda di Chianti è in arrivo: questo è il profilo tipico del vitigno');
});

test('R16: Cerasuolo rosato + montepulciano → in-arrivo, non la riga rossa', () => {
  assert.equal(prof('cerasuolo-d-abruzzo', 'montepulciano', 'rosato').stato, 'in-arrivo');
});

test('tipologia assente: Pecorino in Terre di Chieti diventa bianco', () => {
  const p = prof('terre-di-chieti', 'pecorino');
  assert.equal(p.tipologia, 'bianco');
  assert.equal(p.origine.nome, "Pecorino d'Abruzzo");
});

test('tipologia assente: Prosecco + glera resta spumante con la scheda Prosecco', () => {
  const p = prof('prosecco', 'glera');
  assert.equal(p.tipologia, 'spumante');
  assert.equal(p.origine.tipo, 'denominazione');
  assert.equal(p.parole, 'Scheda Prosecco');
});

test('tipologia assente: Cerasuolo + montepulciano resta rosato', () => {
  assert.equal(prof('cerasuolo-d-abruzzo', 'montepulciano').stato, 'in-arrivo');
});

test('tipologia assente e vitigno ignoto: si usa la prima della denominazione', () => {
  assert.equal(prof('terre-di-chieti', null).tipologia, 'rosso');
});

test('vitigno minore (righe vuote) = vitigno ignoto', () => {
  const p = prof('terre-minori', 'minore', 'bianco');
  assert.equal(p.avviso, 'Profilo generico: dipende dal vitigno');
  assert.equal(prof('verdicchio-dei-castelli-di-jesi', 'verdicchio', 'bianco').origine.tipo, 'denominazione');
  assert.equal(prof(null, 'minore').stato, 'sconosciuto');
});

test('riga di regione contro riga generica', () => {
  assert.equal(prof('terre-di-chieti', 'pecorino', 'bianco').origine.nome, "Pecorino d'Abruzzo");
  assert.equal(prof(null, 'pecorino').origine.nome, 'In generale');
  // denominazione larga di un'altra regione → riga generica
  const altra = new Map(D);
  altra.set('terre-di-chieti', { ...D.get('terre-di-chieti'), regione: 'Marche' });
  const p = profiloBottiglia({ den: c('terre-di-chieti'), vit: c('pecorino'), tipologia: 'bianco' }, altra, V);
  assert.equal(p.origine.nome, 'In generale');
});

test('white, blanc o weiss accanto a un’uva rossa: il colore non si sa, come senza tipo', () => {
  const vino = (nome, den = null) => profiloBottiglia({ nome, den: c(den), vit: c('montepulciano'), tipologia: null }, D, V);
  for (const nome of ['Montepulciano Blanc', 'Montepulciano White', 'Montepulciano Weiss', 'Montepulciano Weiß']) {
    assert.equal(tipologiaDedotta({ nome }, null, V.get('montepulciano')), null, nome);
    assert.equal(vino(nome).stato, 'sconosciuto', nome);
  }
  assert.deepEqual(tipologiaDedotta({ nome: 'Montepulciano Blanc' }, D.get('terre-di-chieti'), V.get('montepulciano')), { id: 'rosso', da: 'caso' },
    'come un Terre di Chieti senza uva');
  assert.deepEqual(tipologiaDedotta({ nome: 'Montepulciano Weisswein' }, null, V.get('montepulciano')), { id: 'bianco', da: 'nome' }, 'vino bianco');
  assert.equal(vino('Montepulciano').tipologia, 'rosso');
});

test('senza denominazione, vitigno noto → riga generica', () => {
  const p = prof(null, 'sangiovese');
  assert.deepEqual([p.stato, p.tipologia, p.origine.tipo, p.avviso], ['completo', 'rosso', 'vitigno', null]);
});
