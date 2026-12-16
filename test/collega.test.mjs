import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creaIndice, collegaDenominazione, collegaVitigno, tipologiaDa, fuoriZona } from '../js/collega.js';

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

test('tipologiaDa: il colore scritto nel nome batte quello della categoria', () => {
  assert.equal(tipologiaDa(['en:red-wines'], 'Bianco'), 'bianco');
  for (const nome of ['Doppio Passo Primitivo Rosato Puglia IGT', 'Fronton Rosé', 'Vino Rosè Trodo Antico', 'Vino rosato']) {
    assert.equal(tipologiaDa(['en:red-wines'], nome), 'rosato', nome);
  }
  for (const nome of ['Vino frizzante bianco', 'Chardonnay Frizzante antico Sigillo', 'Spumante gran dessert', 'Prosecco DOC frizzante']) {
    assert.equal(tipologiaDa(['en:white-wines'], nome), 'spumante', nome);
  }
});

test('tipologiaDa: la categoria più precisa del nome resta', () => {
  assert.equal(tipologiaDa(['en:rose-wines'], 'Lambrusco'), 'rosato');
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'Lambrusco Emilia Rosso Amabile'), 'spumante');
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'Arcole DOC Bianco'), 'spumante');
  assert.equal(tipologiaDa(['en:sweet-wines', 'en:sparkling-wines'], 'Scandiano spergola spumante dolce'), 'dolce');
  // La stessa bottiglia non cambia tipologia se Open Food Facts sa solo che ha le bollicine.
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'martini spumante dolce'), tipologiaDa([], 'Vino spumante dolce'));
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

// ---- Parole che nel nome non dicono la tipologia ----
const Z = (...tipologie) => ({ tipologie });
const PROSECCO = Z('spumante', 'bianco', 'rosato'), ASTI = Z('spumante', 'dolce'), PANTELLERIA = Z('dolce', 'bianco', 'spumante');
const rosati = (...nomi) => nomi.forEach((n) => assert.equal(tipologiaDa([], n), 'rosato', n));

test('"rose" senza accento: rosato solo da sola, non nei nomi di vigne e cantine', () => {
  rosati('Pinot Grigio Rose', 'ROSE', 'Millesimato rose', 'Vino Rose cantina', '75CL Bardolino Lamberti Rose Fle 2009', 'Aragosta rose\' Alghero', 'Vino rose’');
  for (const n of ['Chianti Vigna delle Rose', 'Tenuta Le Rose', 'Vino di Rose', 'Campo dei Rose', 'The Rose']) assert.equal(tipologiaDa([], n), null, n);
  assert.equal(tipologiaDa([], 'Rose Bianco'), 'bianco');
  assert.equal(tipologiaDa([], 'Villa Rose Rosso'), 'rosso');
});

test('"rosé" con l’accento è sempre un rosato', () => {
  rosati('Le Rosé', 'Vin rosé', 'CIRO’ D.O.C. Rosè', 'Rose\u0301 Rubicone', 'ROSÈ');
});

test('"dolce": non in "dolce vita", né accanto a un altro gusto o come nome di un bianco o di un rosso', () => {
  assert.equal(tipologiaDa([], 'Custoza Dolce Vita Bianco'), 'bianco');
  assert.equal(tipologiaDa([], 'Chianti Dolce Vita'), null);
  assert.equal(tipologiaDa([], 'Dolce Stil Novo Rosso'), 'rosso');
  assert.equal(tipologiaDa([], 'Dolce Secco'), null);
  for (const n of ['Vino spumante bianco dolce la romanella dei  fratelli ceracchi', 'La romanella vino spumante rosso dolce', 'Victoria vino dolce', 'Cuvee 21 dolce', 'Asti dolce']) {
    assert.equal(tipologiaDa([], n), 'dolce', n);
  }
});

test('il Cerasuolo di Vittoria è un rosso, il Greco di Bianco un dolce: il nome del posto non conta', () => {
  assert.equal(tipologiaDa([], 'Cerasuolo di Vittoria'), null);
  assert.equal(tipologiaDa([], 'Cerasuolo di vittoria classico'), null);
  assert.equal(tipologiaDa([], 'Greco di Bianco'), null);
  rosati('Cerasuolo d’abruzzo', 'Cerasuolo d\' Abbruzzo');
});

test('Moscato d’Asti è dolce; "Asti" da solo non dice se è spumante', () => {
  for (const n of ['Moscato d\'Asti', 'Moscato D’Asti', 'Moscato d asti', 'Moscato di Asti', 'Duchessa Lia Moscato D\'asti 750ML', 'Vigna Senza  Nome- Muscato d’Asti docg', 'natale verga, miscato d\'asti', 'Moscato dasti']) {
    assert.equal(tipologiaDa([], n, ASTI), 'dolce', n);
  }
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'Moscato d’Asti', ASTI), 'dolce');
  assert.equal(tipologiaDa([], 'Asti', ASTI), null);
  assert.equal(tipologiaDa([], 'Asti secco', ASTI), null);
  assert.equal(tipologiaDa([], 'Asti spumante', ASTI), 'spumante');
});

test('il Recioto è dolce, se non dice spumante', () => {
  for (const n of ['Recioto di soave', 'Recioto della Valpolicella', 'Soave Recioto', 'Recioto di Gambellara', 'Vino reciotto di soave']) assert.equal(tipologiaDa([], n), 'dolce', n);
  assert.equal(tipologiaDa([], 'Recioto di Gambellara spumante'), 'spumante');
});

test('parole straniere: dicono il colore se non c’è altro', () => {
  for (const [n, tip] of [['Tavernello White Wine 1LT', 'bianco'], ['Sauvignon Blanc', 'bianco'], ['Soave weiss', 'bianco'], ['Weißwein', 'bianco'], ['Papale red wine', 'rosso'], ['vin rouge', 'rosso'],
    ['Bucefalo Rotwein', 'rosso'], ['Lambrusco rojo', 'rosso'], ['Vino tinto', 'rosso'], ['Cremant d \'alsace.', 'spumante'], ['Champagne', 'spumante'], ['Sparkling wine', 'spumante'], ['Sweet Red', 'dolce']]) {
    assert.equal(tipologiaDa([], n), tip, n);
  }
  // Una parola italiana o una categoria valgono di più, e anche la zona.
  assert.equal(tipologiaDa([], 'White Label Rosso'), 'rosso');
  assert.equal(tipologiaDa([], 'Red Passion Rosato'), 'rosato');
  assert.equal(tipologiaDa(['en:red-wines'], 'White Hill'), 'rosso');
  assert.equal(tipologiaDa([], 'Barolo White Label', Z('rosso')), null);
  assert.equal(tipologiaDa([], 'Sparkling Rosso'), 'rosso');
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'Champagne Rosé'), 'spumante');
  // Un blanc de blancs è quasi sempre uno spumante, ma non lo dice.
  for (const n of ['blanc de blanc', 'Blanc de blancs', '24kt blanc de blanc nectar', 'Blanc de noir', 'Blanc de Noirs Extra', 'Pinot nero blanc de noirs']) assert.equal(tipologiaDa([], n), null, n);
  assert.equal(tipologiaDa([], 'Blanc de Noirs Brut'), 'spumante');
  // "La Cava" da noi è un posto, non uno spumante.
  assert.equal(tipologiaDa([], 'Vigna la Cava'), null);
});

test('se il nome dice un’uva bianca, non si crede a chi dice rosso; da un’uva rossa invece un bianco si fa', () => {
  const pecorino = { colore: 'bianco' }, sangiovese = { colore: 'rosso' };
  assert.equal(tipologiaDa(['en:red-wines'], 'Pecorino', null, pecorino), null);
  assert.equal(tipologiaDa(['en:white-wines'], 'Pinot nero', null, sangiovese), 'bianco');
  assert.equal(tipologiaDa(['en:white-wines'], 'Pecorino', null, pecorino), 'bianco');
  assert.equal(tipologiaDa([], 'Notte Rossa Fiano', null, pecorino), null);
  assert.equal(tipologiaDa(['en:rose-wines'], 'Pinot Grigio', null, pecorino), 'rosato');
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'Pecorino', null, pecorino), 'spumante');
  assert.equal(tipologiaDa([], 'Pinot nero bianco', null, sangiovese), 'bianco', 'il nome sì');
});

test('"white", "blanc" e "weiss" con un’uva rossa nel nome non dicono bianco: di solito è un rosato', () => {
  const primitivo = { nome: 'Primitivo', varianti: ['Zinfandel'], colore: 'rosso' }, merlot = { nome: 'Merlot', colore: 'rosso' };
  const pinotNero = { nome: 'Pinot nero', varianti: ['Pinot noir'], colore: 'rosso' }, sauvignon = { nome: 'Sauvignon', colore: 'bianco' };
  for (const [n, uva] of [['White Zinfandel', primitivo], ['Merlot white', merlot], ['Pinot noir blanc', pinotNero], ['Merlot weiss', merlot], ['Merlot Weiß', merlot]]) assert.equal(tipologiaDa([], n, null, uva), null, n);
  assert.equal(tipologiaDa(['en:rose-wines'], 'White Zinfandel', null, primitivo), 'rosato');
  assert.equal(tipologiaDa(['en:white-wines'], 'Merlot white', null, merlot), 'bianco', 'lo dice la categoria');
  assert.equal(tipologiaDa([], 'Merlot bianco', null, merlot), 'bianco', 'in italiano è chiaro');
  assert.equal(tipologiaDa([], 'Merlot Weißwein', null, merlot), 'bianco', 'vuol dire vino bianco');
  assert.equal(tipologiaDa([], 'Sauvignon blanc', null, sauvignon), 'bianco');
  assert.equal(tipologiaDa([], 'Etna white', Z('rosso', 'bianco'), { nome: 'Nerello Mascalese', colore: 'rosso' }), 'bianco', 'l’uva viene dalla zona, nel nome non c’è');
});

test('"bianca" e "rossa" sono quasi sempre il nome della cantina: contano solo se non c’è altro', () => {
  assert.equal(tipologiaDa([], 'Vipra bianca'), 'bianco');
  assert.equal(tipologiaDa([], 'Bigi Vipra Rossa Umbria Igt'), 'rosso');
  assert.equal(tipologiaDa([], 'Notte Rossa Bianco'), 'bianco');
  assert.equal(tipologiaDa(['en:white-wines'], 'Notte Rossa'), 'bianco');
  assert.equal(tipologiaDa([], 'Vino bianco e rosso'), null);
  assert.equal(fuoriZona('Notte Rossa Salento', { tipologie: ['bianco'] }), false);
});

test('frizzantino è frizzante', () => {
  assert.equal(tipologiaDa([], 'Vino bianco frizzantino'), 'spumante');
});

// ---- Il nome e la zona ----
test('nelle zone di spumanti e di dolci il colore da solo non dice che il vino è fermo', () => {
  assert.equal(tipologiaDa(['en:white-wines'], 'Valdobbiadene Superiore di Cartizze', Z('spumante', 'bianco')), null);
  assert.equal(tipologiaDa(['en:white-wines'], 'Asti DOCG', ASTI), null);
  assert.equal(tipologiaDa(['en:white-wines'], 'Moscato di Trani', Z('dolce')), null);
  assert.equal(tipologiaDa(['en:red-wines'], 'Sangue di Giuda', Z('dolce', 'spumante')), null);
  assert.equal(tipologiaDa([], 'Secco Bianco', PROSECCO), null);
  assert.equal(tipologiaDa([], 'franciacorta rosé', Z('spumante')), null);
  // Dove il vino fermo c'è davvero, vale.
  assert.equal(tipologiaDa(['en:white-wines'], 'Pantelleria', PANTELLERIA), null);
  assert.equal(tipologiaDa([], 'Pantelleria Bianco', PANTELLERIA), 'bianco');
  assert.equal(tipologiaDa(['en:red-wines'], 'Noto', Z('dolce', 'rosso', 'spumante')), 'rosso');
  assert.equal(tipologiaDa(['en:rose-wines'], 'secco rosato', PROSECCO), 'rosato');
  assert.equal(tipologiaDa(['en:white-wines'], 'Custoza', Z('bianco', 'spumante', 'dolce')), 'bianco');
});

test('Prosecco tranquillo è un bianco', () => {
  assert.equal(tipologiaDa([], 'Prosecco Tranquillo'), 'bianco');
  assert.equal(tipologiaDa(['en:sparkling-wines'], 'Prosecco DOC Treviso tranquillo', PROSECCO), 'bianco');
  assert.equal(tipologiaDa([], 'Valdobbiadene Superiore tranquillo', Z('spumante', 'bianco')), 'bianco');
});

test('fuoriZona: il nome dice un vino che la zona non fa', () => {
  const CHIANTI = Z('rosso', 'rosato'), FRASCATI = Z('bianco', 'spumante');
  for (const [nome, z] of [['Frascati Rosato', FRASCATI], ['Chianti Spumante', CHIANTI], ['Copertino Passito', CHIANTI], ['Vin santo Chianti', CHIANTI],
    ['Fuoco Rosso IGT Delle Venezie', Z('bianco', 'rosato', 'spumante')]]) assert.equal(fuoriZona(nome, z), true, nome);
  for (const [nome, z] of [['Chianti', CHIANTI], ['Chianti Rosé', CHIANTI], ['Chianti Dolce Vita', CHIANTI], ['Cerasuolo di Vittoria', Z('rosso')], ['Greco di Bianco', Z('dolce')],
    ['franciacorta rosé', Z('spumante')]]) assert.equal(fuoriZona(nome, z), false, nome);
  // I dati non dicono chi fa il frizzante: il Gutturnio frizzante è un Gutturnio.
  assert.equal(fuoriZona('Gutturnio doc frizzante', Z('rosso')), false);
  assert.equal(fuoriZona('Vino rosato', null), false, 'senza zona non c’è niente da contraddire');
});
