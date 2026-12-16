import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creaIndice, collegaDenominazione, collegaVitigno, tipologiaDa } from '../js/collega.js';

const leggi = (f) => JSON.parse(readFileSync(new URL(`./fixture/${f}`, import.meta.url), 'utf8'));
const dens = leggi('denominazioni-mini.json');
const vits = leggi('vitigni-mini.json');
const indiceDen = creaIndice(dens);
const indiceVit = creaIndice(vits);
const den = (id) => dens.find((d) => d.id === id) ?? null;
const pick = (o) => ({ id: o.id, sicurezza: o.sicurezza });
const collega = (t, cat = []) => collegaDenominazione(t, cat, indiceDen);

test('creaIndice: ordinato per lunghezza, esatte prima, frasi vuote saltate', () => {
  const ix = creaIndice([{ id: 'a', nome: 'Ab', varianti: ['Ab', '', '!!'] }, { id: 'b', nome: 'Abcdef' }]);
  assert.deepEqual(ix.map((e) => e.frase), ['abcdef', 'ab', 'ab']);
  assert.deepEqual(ix.map((e) => e.esatta), [true, true, false]);
});

test('nome esatto → certo, con posizioni nel testo normalizzato', () => {
  const r = collega('Chianti Classico DOCG 2021');
  assert.deepEqual(pick(r), { id: 'chianti-classico', sicurezza: 'certo' });
  assert.equal(r.da, 0);
  assert.equal(r.a, 'chianti classico'.length);
});

test('vince la frase più lunga (Chianti Classico contro Chianti)', () => {
  assert.equal(collega('Chianti Classico').id, 'chianti-classico');
  assert.equal(collega('Chianti Superiore').id, 'chianti');
});

test('variante → probabile', () => {
  assert.equal(collega("Montepulciano d'Abr. rosso").sicurezza, 'probabile');
  assert.equal(collega("Montepulciano d'Abr. rosso").id, 'montepulciano-d-abruzzo');
  assert.equal(collega('MDA 2020').sicurezza, 'probabile');
});

test('parole intere: romagna non è roma, coriandolo non è cori', () => {
  assert.equal(collega('Romagna Sangiovese').id, 'romagna');
  assert.equal(collega('Roma Rosso DOC').id, 'roma');
  assert.equal(collega('Vino al coriandolo'), null);
  assert.equal(collega('Cori bianco').id, 'cori');
  assert.equal(collega('Villa romana'), null);
});

test('DOC/DOCG/IGT attaccati non rompono i confini', () => {
  assert.equal(collega('Cori DOC').id, 'cori');
  assert.equal(collega('Cori, DOCG').id, 'cori');
});

test('categoria OFF come ripiego → probabile, senza posizioni', () => {
  const r = collegaDenominazione('Rosso', ['it:montepulciano-d-abruzzo'], indiceDen);
  assert.deepEqual(r, { id: 'montepulciano-d-abruzzo', sicurezza: 'probabile', da: null, a: null });
  const r2 = collegaDenominazione('Rosso', ['en:Terre-di-Chieti'], indiceDen);
  assert.equal(r2.id, 'terre-di-chieti');
  assert.equal(collegaDenominazione('Rosso', ['en:wines', 'en:red-wines'], indiceDen), null);
});

test('il testo vince sulla categoria', () => {
  assert.equal(collegaDenominazione('Chianti', ['it:cori'], indiceDen).sicurezza, 'certo');
});

test('nessuna denominazione → null', () => {
  assert.equal(collega('Vino rosso da tavola'), null);
  assert.equal(collega(''), null);
});

test('vitigno: dalla denominazione quando non è nel testo', () => {
  const t1 = 'Vino Nobile di Montepulciano DOCG', d1 = collega(t1);
  assert.equal(d1.id, 'vino-nobile-di-montepulciano');
  assert.deepEqual(pick(collegaVitigno(t1, den(d1.id), d1, indiceVit)), { id: 'sangiovese', sicurezza: 'certo' });
});

test('vitigno nel testo fuori dalla denominazione', () => {
  const t2 = 'Pecorino Terre di Chieti IGT', d2 = collega(t2);
  assert.deepEqual(pick(collegaVitigno(t2, den(d2.id), d2, indiceVit)), { id: 'pecorino', sicurezza: 'certo' });
  const t3 = 'Montepulciano Terre di Chieti IGT', d3 = collega(t3);
  assert.equal(collegaVitigno(t3, den(d3.id), d3, indiceVit).id, 'montepulciano');
});

test('vitigno: variante → probabile; ripiego eredita la sicurezza della denominazione', () => {
  const t = 'Sangiovese Grosso Romagna';
  const d = collega(t);
  assert.deepEqual(pick(collegaVitigno(t, den(d.id), d, indiceVit)), { id: 'sangiovese', sicurezza: 'probabile' });
  const d2 = collega('MDA 2020');
  assert.deepEqual(pick(collegaVitigno('MDA 2020', den(d2.id), d2, indiceVit)), { id: 'montepulciano', sicurezza: 'probabile' });
});

test('vitigno: da null cerca in tutto il testo; null senza nulla', () => {
  const d = { id: 'chianti', sicurezza: 'probabile', da: null, a: null };
  assert.equal(collegaVitigno('Chianti Trebbiano', den('chianti'), d, indiceVit).id, 'trebbiano');
  assert.equal(collegaVitigno('Vino rosso', null, null, indiceVit), null);
  const dv = collega('Verdicchio dei Castelli di Jesi');
  assert.equal(collegaVitigno('Verdicchio dei Castelli di Jesi', den(dv.id), dv, indiceVit), null);
});

test('tipologiaDa: categorie', () => {
  assert.equal(tipologiaDa(['en:wines', 'en:white-wines'], 'x'), 'bianco');
  assert.equal(tipologiaDa(['en:red-wines'], 'x'), 'rosso');
  assert.equal(tipologiaDa(['en:rose-wines'], 'x'), 'rosato');
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'x'), 'spumante');
  assert.equal(tipologiaDa(['en:dessert-wines'], 'x'), 'dolce');
  assert.equal(tipologiaDa(['en:sweet-wines'], 'x'), 'dolce');
});

test('tipologiaDa: parole del nome e priorità', () => {
  assert.equal(tipologiaDa([], 'Prosecco Brut'), 'spumante');
  assert.equal(tipologiaDa([], 'Cerasuolo d\'Abruzzo'), 'rosato');
  assert.equal(tipologiaDa([], 'Rosé di Puglia'), 'rosato');
  assert.equal(tipologiaDa([], 'Metodo Classico'), 'spumante');
  assert.equal(tipologiaDa([], 'Vin Santo'), 'dolce');
  assert.equal(tipologiaDa([], "Moscato d'Asti dolce frizzante"), 'dolce');
  assert.equal(tipologiaDa([], 'Rosato frizzante'), 'spumante');
  assert.equal(tipologiaDa([], 'Bianco secco'), 'bianco');
  assert.equal(tipologiaDa([], 'Rossetto'), null);
  assert.equal(tipologiaDa([], 'Vino generico'), null);
});

test('tipologiaDa: le categorie battono il nome', () => {
  assert.equal(tipologiaDa(['en:red-wines'], 'Bianco'), 'rosso');
});

test('R13: nome esatto presente insieme a una variante più lunga → certo', () => {
  const r = collega('Verdicchio dei Castelli di Jesi Classico Superiore');
  assert.equal(r.id, 'verdicchio-dei-castelli-di-jesi');
  assert.equal(r.sicurezza, 'certo');
  assert.equal(r.a, 'verdicchio dei castelli di jesi classico'.length);
  assert.equal(collega('Verdicchio dei Castelli di Jesi').sicurezza, 'certo');
  assert.equal(collega('MDA Montepulciano d Abruzzo').sicurezza, 'certo');
  assert.equal(collega('MDA 2020').sicurezza, 'probabile');
});

test('R14: vitigno dentro il nome della denominazione, se tra i suoi vitigni', () => {
  const t = 'Lambrusco di Sorbara DOC', d = collega(t);
  assert.deepEqual(pick(collegaVitigno(t, den(d.id), d, indiceVit)), { id: 'lambrusco', sicurezza: 'certo' });
  const dp = { ...d, sicurezza: 'probabile' };
  assert.equal(collegaVitigno(t, den(d.id), dp, indiceVit).sicurezza, 'probabile');
});

test('R14: vitigno dentro il nome ma non tra i vitigni della denominazione → ignorato', () => {
  const t = 'Vino Nobile di Montepulciano', d = collega(t);
  assert.equal(collegaVitigno(t, den(d.id), d, indiceVit).id, 'sangiovese');
});

// ---- R34: una denominazione dentro il nome di un'uva non conta ----
const D = [
  { id: 'avola', nome: 'Avola', varianti: [], vitigni: [] },
  { id: 'sicilia', nome: 'Sicilia', varianti: [], vitigni: ['nero-d-avola'] },
  { id: 'prosecco', nome: 'Prosecco', varianti: [], vitigni: ['glera'] },
  { id: 'piave', nome: 'Piave', varianti: [], vitigni: ['raboso'] },
  { id: 'canelli', nome: 'Canelli', varianti: [], vitigni: ['moscato-bianco'] },
];
const V = [
  { id: 'nero-d-avola', nome: "Nero d'Avola", varianti: [] },
  { id: 'glera', nome: 'Glera', varianti: ['Prosecco bianco'] },
  { id: 'raboso', nome: 'Raboso', varianti: ['Raboso Piave'] },
  { id: 'moscato-bianco', nome: 'Moscato bianco', varianti: ['Moscato di Canelli'] },
];
const iD = creaIndice(D), iV = creaIndice(V), mD = new Map(D.map((d) => [d.id, d]));
const c34 = (t) => collegaDenominazione(t, [], iD, iV, mD);

test('R34: Nero d\'Avola non è la denominazione Avola', () => {
  assert.equal(c34("Nero d'Avola"), null);
  assert.equal(c34("Nero d'Avola rosso 2020"), null);
});
test('R34: se l\'uva è tra i vitigni della denominazione, resta', () => {
  assert.equal(c34('Prosecco bianco').id, 'prosecco');
  assert.equal(c34('Moscato di Canelli').id, 'canelli');
  assert.equal(c34('Raboso Piave').id, 'piave');
});
test('R34: un\'altra occorrenza fuori dall\'uva conta; si continua a cercare', () => {
  assert.deepEqual(pick(c34("Avola IGT Nero d'Avola")), { id: 'avola', sicurezza: 'certo' });
  assert.equal(c34("Nero d'Avola Sicilia").id, 'sicilia');
});
test('R34: senza indice uve il comportamento resta quello di prima', () => {
  assert.equal(collegaDenominazione("Nero d'Avola", [], iD).id, 'avola');
});
test('R34: anche il controllo "certo" ignora l\'occorrenza dentro l\'uva', () => {
  const D2 = [{ id: 'avola', nome: 'Avola', varianti: ['Siracusa'], vitigni: [] }];
  const r = collegaDenominazione("Siracusa Nero d'Avola", [], creaIndice(D2), iV, new Map(D2.map((d) => [d.id, d])));
  assert.equal(r.id, 'avola');
  assert.equal(r.sicurezza, 'probabile');
});
test('tipologia: chiaretto e rosé', () => {
  assert.equal(tipologiaDa([], 'Bardolino Chiaretto'), 'rosato');
  assert.equal(tipologiaDa([], 'Rosé di Puglia'), 'rosato');
  assert.equal(tipologiaDa([], 'Rosè'), 'rosato');
});
test('R34: la categoria it:avola non salva Nero d\'Avola; it:sicilia sì', () => {
  assert.equal(collegaDenominazione("Nero d'Avola", ['it:avola'], iD, iV, mD), null);
  assert.equal(collegaDenominazione("Nero d'Avola", ['it:avola', 'it:sicilia'], iD, iV, mD).id, 'sicilia');
  assert.equal(collegaDenominazione('Rosso', ['it:avola'], iD, iV, mD).id, 'avola');
});
