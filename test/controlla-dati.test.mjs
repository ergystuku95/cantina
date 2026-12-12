import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  controllaDenominazioni, controllaVitigni, controllaCatalogo, controllaMeta,
} from '../strumenti/controlla-dati.mjs';
import { REGIONI } from '../js/vocabolario.js';

const leggi = (p) => JSON.parse(readFileSync(new URL(`./fixture/${p}`, import.meta.url), 'utf8'));
const vit = leggi('valida/vitigni.json');
const den = leggi('valida/denominazioni.json');
const cat = leggi('valida/catalogo.json');
const idVit = new Set(vit.map((v) => v.id));
const idDen = new Set(den.map((d) => d.id));
const riga0 = vit[0].righe[0];
const scheda = { ...riga0 };
delete scheda.zona; delete scheda.regioni; delete scheda.etichetta;
const clone = (o) => structuredClone(o);
const conScheda = (tip, mod) => {
  const s = clone(scheda); mod?.(s);
  return [{ ...clone(den[0]), tipologie: [tip], schede: { [tip]: s } }, den[1]];
};
const haErrore = (errs, ...parti) => errs.some((e) => parti.every((p) => e.includes(p)));

test('REGIONI ha 20 regioni', () => assert.equal(REGIONI.length, 20));

test('denominazioni valide', () => {
  assert.deepEqual(controllaDenominazioni(den, idVit), []);
  assert.deepEqual(controllaDenominazioni(conScheda('rosso'), idVit), []);
});

test('denominazioni: id, tipo, regione', () => {
  assert.ok(controllaDenominazioni([{ ...den[0], tipo: 'DOP' }], idVit)[0].includes('tipo'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], tipo: 'DOP' }], idVit), 'montepulciano-d-abruzzo', "'DOP'"));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], id: 'Brutto Id' }], idVit), 'id'));
  assert.ok(haErrore(controllaDenominazioni([den[0], den[0]], idVit), 'duplicato'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], regione: 'Atlantide' }], idVit), 'regione'));
});

test('denominazioni: tipologie, vitigni, principale, larga, varianti', () => {
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], tipologie: [] }], idVit), 'tipologie'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], tipologie: ['verde'] }], idVit), 'tipologie'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], tipologie: ['rosso', 'rosso'] }], idVit), 'tipologie'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], vitigni: ['fantasma'] }], idVit), 'vitigni', 'fantasma'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], vitignoPrincipale: 'altro' }], idVit), 'vitignoPrincipale'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], larga: 'si' }], idVit), 'larga'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], varianti: [''] }], idVit), 'varianti'));
  assert.ok(haErrore(controllaDenominazioni([{ ...den[0], varianti: 'x' }], idVit), 'varianti'));
});

test('schede: chiavi e tannino', () => {
  const sbagliata = [{ ...den[0], schede: { bianco: clone(scheda) } }, den[1]];
  assert.ok(haErrore(controllaDenominazioni(sbagliata, idVit), 'schede', 'bianco'));
  const bianco = conScheda('bianco', (s) => { s.palato.tannino = 3; });
  assert.ok(haErrore(controllaDenominazioni(bianco, idVit), 'tannino'));
  assert.deepEqual(controllaDenominazioni(conScheda('bianco', (s) => { s.palato.tannino = null; }), idVit), []);
  assert.ok(haErrore(controllaDenominazioni(conScheda('rosso', (s) => { s.palato.tannino = null; }), idVit), 'tannino'));
  assert.deepEqual(controllaDenominazioni(conScheda('rosato', (s) => { s.palato.tannino = null; }), idVit), []);
  assert.deepEqual(controllaDenominazioni(conScheda('spumante', (s) => { s.palato.tannino = 2; }), idVit), []);
});

test('schede: campi', () => {
  const err = (tip, mod) => controllaDenominazioni(conScheda(tip, mod), idVit);
  assert.ok(haErrore(err('rosso', (s) => { s.palato.corpo = 6; }), 'corpo'));
  assert.ok(haErrore(err('rosso', (s) => { s.palato.acidita = 2.5; }), 'acidita'));
  assert.ok(haErrore(err('rosso', (s) => { delete s.palato.alcol; }), 'alcol'));
  assert.ok(haErrore(err('rosso', (s) => { s.profumi = ['agrumi', 'fiori']; }), 'profumi'));
  assert.ok(haErrore(err('rosso', (s) => { s.profumi = ['agrumi', 'fiori', 'miele', 'erbe', 'spezie', 'minerale', 'frutta-rossa']; }), 'profumi'));
  assert.ok(haErrore(err('rosso', (s) => { s.profumi = ['agrumi', 'fiori', 'fiori']; }), 'profumi'));
  assert.ok(haErrore(err('rosso', (s) => { s.profumi = ['agrumi', 'fiori', 'xx']; }), 'profumi'));
  assert.ok(haErrore(err('rosso', (s) => { s.parole = ''; }), 'parole'));
  assert.ok(haErrore(err('rosso', (s) => { s.abbinamenti = []; }), 'abbinamenti'));
  assert.ok(haErrore(err('rosso', (s) => { s.abbinamenti = ['pizza', 'pizza']; }), 'abbinamenti'));
  assert.ok(haErrore(err('rosso', (s) => { s.abbinamenti = ['niente']; }), 'abbinamenti'));
  assert.ok(haErrore(err('rosso', (s) => { s.temperatura = '16-18 °C'; }), 'temperatura'));
  assert.ok(haErrore(err('rosso', (s) => { s.temperatura = '16–18°C'; }), 'temperatura'));
  assert.ok(haErrore(err('rosso', (s) => { s.prezzo.enoteca = [20, 8]; }), 'enoteca'));
  assert.ok(haErrore(err('rosso', (s) => { s.prezzo.supermercato = [0, 8]; }), 'supermercato'));
  assert.ok(haErrore(err('rosso', (s) => { s.prezzo.supermercato = [4]; }), 'supermercato'));
  assert.ok(haErrore(err('rosso', (s) => { s.provaAnche = ['chianti']; }), 'provaAnche'));
  assert.ok(haErrore(err('rosso', (s) => { s.provaAnche = ['a', 'b', 'c', 'd', 'e']; }), 'provaAnche'));
  assert.ok(haErrore(err('rosso', (s) => { s.provaAnche = ['chianti', 'chianti']; }), 'provaAnche'));
  assert.ok(haErrore(err('rosso', (s) => { s.provaAnche = ['chianti', 'inesistente']; }), 'provaAnche', 'inesistente'));
  assert.ok(haErrore(err('rosso', (s) => { s.fonti = []; }), 'fonti'));
  assert.ok(haErrore(err('rosso', (s) => { s.fonti = [{ titolo: 'x', url: 'http://x.it' }]; }), 'fonti'));
  assert.ok(haErrore(err('rosso', (s) => { s.fonti = [{ titolo: '', url: 'https://x.it' }]; }), 'fonti'));
});

test('vitigni validi e righe', () => {
  assert.deepEqual(controllaVitigni(vit), []);
  assert.deepEqual(controllaVitigni(vit, idDen), []);
  const riga = vit[0].righe[0];
  assert.ok(controllaVitigni([{ ...vit[0], righe: [{ ...riga, zona: 'Abruzzo' }] }]).length > 0);
  assert.ok(haErrore(controllaVitigni([{ ...vit[0], righe: [riga, clone(riga)] }]), 'zona'));
  assert.ok(haErrore(controllaVitigni([{ ...vit[0], righe: [riga, { ...clone(riga), zona: 'Zona', regioni: ['Atlantide'] }] }]), 'regioni'));
  assert.ok(haErrore(controllaVitigni([{ ...vit[0], righe: [{ ...clone(riga), regioni: ['Abruzzo'] }] }]), 'regioni'));
  assert.deepEqual(controllaVitigni([{ ...vit[0], righe: [riga, { ...clone(riga), zona: 'Zona', regioni: ['Abruzzo'], etichetta: 'Z' }] }]), []);
  assert.ok(haErrore(controllaVitigni([{ ...vit[0], righe: [{ ...clone(riga), etichetta: '' }] }]), 'etichetta'));
  assert.ok(haErrore(controllaVitigni([{ ...vit[0], colore: 'verde' }]), 'colore'));
  assert.ok(haErrore(controllaVitigni([vit[0], vit[0]]), 'duplicato'));
});

test('vitigni: colore decide il tannino, provaAnche verso denominazioni', () => {
  const riga = vit[0].righe[0];
  const bianco = { ...vit[0], colore: 'bianco', righe: [{ ...clone(riga) }] };
  assert.ok(haErrore(controllaVitigni([bianco]), 'tannino'));
  const rossoNull = clone(vit[0]); rossoNull.righe[0].palato.tannino = null;
  assert.ok(haErrore(controllaVitigni([rossoNull]), 'tannino'));
  assert.ok(haErrore(controllaVitigni(vit, new Set(['chianti'])), 'provaAnche', 'montepulciano-d-abruzzo'));
});

test('denominazioni: provaAnche controllato sui propri id', () => {
  assert.ok(haErrore(controllaDenominazioni(conScheda('rosso', (s) => { s.provaAnche = ['chianti', 'inesistente']; }), idVit), 'provaAnche', 'inesistente'));
});

test('catalogo', () => {
  assert.deepEqual(controllaCatalogo(cat, idDen, idVit), []);
  const v = cat[0];
  const err = (m) => controllaCatalogo([{ ...clone(v), ...m }], idDen, idVit);
  assert.ok(controllaCatalogo([{ ...v, codice: '12AB' }], idDen, idVit).length > 0);
  assert.ok(haErrore(err({ codice: '123456789' }), 'codice'));
  assert.deepEqual(err({ codice: '12345678' }), []);
  assert.deepEqual(err({ codice: '123456789012' }), []);
  assert.ok(haErrore(err({ nome: '' }), 'nome'));
  assert.ok(haErrore(err({ marca: 5 }), 'marca'));
  assert.ok(haErrore(err({ formato: 5 }), 'formato'));
  assert.ok(haErrore(err({ gradi: '13' }), 'gradi'));
  assert.ok(haErrore(err({ tipologia: 'verde' }), 'tipologia'));
  assert.deepEqual(err({ tipologia: null }), []);
  assert.ok(haErrore(err({ den: { id: 'x', sicurezza: 'certo' } }), 'den'));
  assert.ok(haErrore(err({ den: { id: 'chianti', sicurezza: 'forse' } }), 'sicurezza'));
  assert.ok(haErrore(err({ vit: { id: 'x', sicurezza: 'certo' } }), 'vit'));
  assert.deepEqual(err({ vit: { id: 'montepulciano', sicurezza: 'probabile' } }), []);
  assert.ok(haErrore(err({ foto: 'http://x.it/a.jpg' }), 'foto'));
  assert.ok(haErrore(controllaCatalogo([v, v], idDen, idVit), 'duplicato'));
});

test('catalogo: senza set di riferimento non controlla i rimandi', () => {
  assert.deepEqual(controllaCatalogo([{ ...cat[0], den: { id: 'x', sicurezza: 'certo' } }], null, null), []);
});

test('meta', () => {
  const m = leggi('valida/meta.json');
  assert.deepEqual(controllaMeta(m), []);
  assert.ok(haErrore(controllaMeta({ ...m, aggiornato: '12/12/2026' }), 'aggiornato'));
  assert.ok(haErrore(controllaMeta({ ...m, vini: -1 }), 'vini'));
  assert.ok(haErrore(controllaMeta({ ...m, nuovi: 1.5 }), 'nuovi'));
  assert.ok(haErrore(controllaMeta({ ...m, tolti: undefined }), 'tolti'));
});

const cli = (dir) => spawnSync(process.execPath, ['strumenti/controlla-dati.mjs', ...(dir ? [dir] : [])], { encoding: 'utf8' });

test('CLI: dati validi → exit 0', () => {
  const r = cli('test/fixture/valida');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /denominazioni/);
});

test('CLI: dati errati → exit 1 con messaggio', () => {
  const r = cli('test/fixture/errata');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /tipo 'DOP' non valido/);
});

test('CLI: file referenziato mancante → un solo avviso, niente errori a pioggia', () => {
  const d = mkdtempSync(join(tmpdir(), 'cantina-'));
  copyFileSync('test/fixture/valida/catalogo.json', join(d, 'catalogo.json'));
  const r = cli(d);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /non controllo/i);
});

test('CLI: nessun file → niente da controllare, exit 0', () => {
  const d = mkdtempSync(join(tmpdir(), 'cantina-'));
  const r = cli(d);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /niente da controllare/i);
});

test('CLI: JSON illeggibile → exit 1', () => {
  const d = mkdtempSync(join(tmpdir(), 'cantina-'));
  writeFileSync(join(d, 'meta.json'), '{ rotto');
  const r = cli(d);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /meta\.json/);
});
