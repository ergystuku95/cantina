import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collegaXwine, leggiViniItaliani, mediaVoti, prepara, righeVoti } from '../strumenti/prepara-xwines.mjs';
import { controllaXwines } from '../strumenti/controlla-dati.mjs';
import { chiHaBevuto } from '../js/chi-ha-bevuto.js';
import { caricaXwines } from '../js/dati-vini.js';
import { modelloVino } from '../js/modello-scheda.js';
import { voceDaProdotto } from '../js/catalogo.js';
import { iVini } from '../js/italiano.js';
import { datiVeri } from './aiuti-gusto.mjs';
import { assaggioProva, casaFinta, datiProva, disegnaVista, finche, passa, testoDi, vinoProva } from './aiuti-dom.mjs';

const csvMini = readFileSync(new URL('./fixture/xwines-mini.csv', import.meta.url), 'utf8');
async function* righe(elenco) { yield* elenco; }
const dati = datiVeri();
let numero = 0;
/** Un vino come lo dà leggiViniItaliani. */
const x = (cantina, nome, altro = {}) => ({ id: ++numero, nome, cantina, tipo: 'Red', zona: 'Toscana', ...altro });
/** Il file pronto, da vini scritti come [cantina, nome, voto, voti, altro]. */
const file = (...vini) => {
  const elenco = vini.map(([cantina, nome, , , altro]) => x(cantina, nome, altro));
  return prepara(elenco, new Map(elenco.map((v, i) => [v.id, { voto: vini[i][2] ?? 3.8, voti: vini[i][3] ?? 1200 }])), dati);
};
/** La frase per una bottiglia come arriva da Open Food Facts. */
const frase = (nome, marca, xwines, { categorie = ['en:red-wines'], ...altro } = {}) => {
  const voce = voceDaProdotto({ code: '8000000000000', product_name: nome, brands: marca, categories_tags: categorie }, dati);
  return chiHaBevuto(modelloVino({ ...voce, ...altro }, dati), xwines, dati);
};
const SPUMANTE = { tipo: 'Sparkling' };
const BOLLE = { categorie: ['en:sparkling-wines'] };
const UNO = 'Chi l’ha bevuto: 3,8 su 5, 1.200 voti (dati fino al 2021)';

// ── Lo script ──
test('leggiViniItaliani: solo l’Italia, coi campi tra virgolette', () => {
  const vini = leggiViniItaliani(csvMini);
  assert.equal(vini.length, 2);
  assert.deepEqual(vini[1], { id: 3, nome: 'Bianco "Prova", Alto Adige', cantina: 'Prova, Figli', cantinaId: 102, tipo: 'White', zona: 'Südtirol-Alto Adige' });
});

test('mediaVoti: la media e quanti sono', async () => {
  assert.deepEqual(await mediaVoti(righe([{ WineID: 1, Rating: 4 }, { WineID: 1, Rating: 3 }])), new Map([[1, { voto: 3.5, voti: 2 }]]));
});

test('righeVoti: legge a pezzi, anche tagliati a metà riga', async () => {
  const pezzi = ['RatingID,UserID,WineID,Vin', 'tage,Rating,Date\r\n1,9,10', '01,1950,4.0,2019-10-14 11:20:52\r\n2,8,1001,N.V.,2.5,20', '21-01-01 00:00:00'];
  assert.deepEqual(await mediaVoti(righeVoti(righe(pezzi))), new Map([[1001, { voto: 3.25, voti: 2 }]]));
  await assert.rejects(mediaVoti(righeVoti(righe(['a,b\n1,2\n']))), /WineID/);
  await assert.rejects(mediaVoti(righeVoti(righe(['RatingID,UserID,WineID,Vintage,Rating,Date\n1,9,1001,1950,9,2019-10-14\n']))), /voto/);
});

test('collegaXwine: la denominazione la dice il nome, non la zona', () => {
  const den = (v) => collegaXwine(v, dati)?.den ?? null;
  assert.equal(den(x('A', 'Barbera d’Asti Superiore', { zona: 'Barolo' })), 'barbera-d-asti');
  assert.equal(den(x('A', "Nero d'Avola Appassimento", { zona: 'Chianti' })), null);
  for (const nome of ['Valdobbiadene Prosecco Superiore Brut', 'Prosecco di Valdobbiadene Superiore Brut']) assert.equal(den(x('A', nome, SPUMANTE)), 'conegliano-valdobbiadene-prosecco', nome);
  assert.equal(den(x('A', 'Prosecco Treviso', SPUMANTE)), 'prosecco');
  assert.equal(den(x('A', 'Perla Brut', { zona: 'Trento', ...SPUMANTE })), 'trento', 'lì lo spumante ha il nome della zona');
  assert.equal(den(x('A', 'Perla Rosso', { zona: 'Trento' })), null);
  assert.equal(den(x('A', 'Chianti', { tipo: 'White' })), null, 'un Chianti bianco non esiste');
  assert.equal(collegaXwine(x('A', "Moscato d'Asti", SPUMANTE), dati).tipologia, 'dolce', 'come la dice l’app');
});

test('il file tiene solo quello che può servire: almeno 20 voti, niente supermercati', () => {
  const f = file(['Cantina Prova', 'Chianti', 3.789, 20], ['Cantina Prova', 'Chianti Riserva', 4, 19], ['Lidl', 'Chianti'], ['Coop', 'Chianti'], ['Cantina Prova', 'Vecchie Viti']);
  assert.deepEqual(f, { chianti: { 'Cantina Prova': [['', 'rosso', 3.79, 20]] } });
  const omonime = file(['Prova', 'Chianti', 4, 30, { cantinaId: 1 }], ['Prova', 'Chianti Riserva', 4, 30, { cantinaId: 2 }], ['Prova', 'Barolo', 4, 30, { cantinaId: 2 }]);
  assert.deepEqual(omonime, { barolo: { Prova: [['', 'rosso', 4, 30]] }, chianti: {} }, 'due cantine con lo stesso nome: non si sa quale');
});

// ── Di che vino si parla ──
test('un vino solo, e il nome non dice altro', () => {
  const f = file(['Cantina Prova', 'Chianti']);
  assert.equal(frase('Chianti DOCG 2019 75 cl', 'Cantina Prova', f), UNO);
  assert.equal(frase('CANTINA PROVA - Chianti D.O.C.G. 13,5% vol', 'Cantina Prova', f), UNO);
  assert.equal(frase('Brunello di Montalcino Sangiovese', 'Cantina Prova', file(['Cantina Prova', 'Brunello di Montalcino'])), UNO, 'l’uva di sempre non dice niente di nuovo');
  assert.equal(frase('Chianti', 'Cantina Prova', file(['Cantina Prova', 'Chianti', 4, 25])), 'Chi l’ha bevuto: 4 su 5, 25 voti (dati fino al 2021)');
});

test('un altro vino: niente', () => {
  const solo = file(['Cantina Prova', 'Chianti']);
  for (const nome of ['Chianti Riserva', 'Chianti Superiore', 'Chianti Vigna del Sole', 'Chianti Classico']) assert.equal(frase(nome, 'Cantina Prova', solo), null, nome);
  for (const nome of ['Chianti Riserva', 'Chianti Superiore', 'Chianti Classico']) assert.equal(frase('Chianti', 'Cantina Prova', file(['Cantina Prova', nome])), null, nome);
  assert.equal(frase('Valpolicella', 'Cantina Prova', file(['Cantina Prova', 'Valpolicella Classico Superiore'])), null);
  assert.equal(frase('Asti', 'Cantina Prova', file(['Cantina Prova', "Moscato d'Asti", 4, 99, SPUMANTE]), BOLLE), null, 'il Moscato d’Asti è un’altra cosa');
  assert.equal(frase('Prosecco Extra Dry', 'Cantina Prova', file(['Cantina Prova', 'Prosecco Dry', 4, 99, SPUMANTE]), BOLLE), null);
  assert.equal(frase('Prosecco Dry', 'Cantina Prova', file(['Cantina Prova', 'Prosecco Extra Dry', 4, 99, SPUMANTE]), BOLLE), null);
  assert.equal(frase('Prosecco', 'Cantina Prova', file(['Cantina Prova', 'Prosecco Rosé', 4, 99, SPUMANTE]), BOLLE), null);
});

test('un numero nel nome di X-Wines è un altro vino, l’annata della bottiglia no', () => {
  const f = file(['Cantina Prova', 'Chianti 1821']);
  assert.match(frase('Chianti 2019', 'Cantina Prova', f), /^Chi ha bevuto i Chianti/);
  assert.equal(frase('Chianti 1365', 'Cantina Prova', f), null);
});

test('più vini possibili: la media pesata, e la frase dice quali', () => {
  const f = file(['Cantina Prova', 'Chianti', 3, 300], ['Cantina Prova', 'Granaio Chianti', 4, 100]);
  assert.equal(frase('Chianti', 'Cantina Prova', f), 'Chi ha bevuto i Chianti di Cantina Prova: 3,3 su 5, 400 voti (dati fino al 2021)');
  assert.equal(frase('Granaio Chianti', 'Cantina Prova', f), 'Chi l’ha bevuto: 4 su 5, 100 voti (dati fino al 2021)');
});

test('un vino solo ma col nome più lungo: non si sa se è quello', () => {
  assert.match(frase('Chianti', 'Cantina Prova', file(['Cantina Prova', 'Granaio Chianti'])), /^Chi ha bevuto i Chianti di Cantina Prova: 3,8/);
});

test('un’etichetta che la cantina usa anche per un’altra denominazione: non si sa quale', () => {
  const collina = ['Cantina Prova', 'Marca Oro Valdobbiadene Prosecco Superiore', 4, 900, SPUMANTE];
  const brut = ['Cantina Prova', 'Marca Oro Prosecco Brut', 4, 30, SPUMANTE];
  assert.match(frase('Marca Oro Prosecco', 'Cantina Prova', file(brut), BOLLE), /i Prosecco Marca Oro di /);
  assert.equal(frase('Marca Oro Prosecco', 'Cantina Prova', file(brut, collina), BOLLE), null);
  assert.match(frase('Marca Oro Prosecco Brut', 'Cantina Prova', file(brut, collina), BOLLE), /^Chi l’ha bevuto: 4 su 5, 30 voti/);
});

test('se si lascia fuori un vino la frase lo dice', () => {
  const base = [['Cantina Prova', 'Chianti', 3, 100], ['Cantina Prova', 'Granaio Chianti', 3, 100]];
  const riserva = ['Cantina Prova', 'Chianti Riserva', 5, 1000];
  assert.equal(frase('Chianti', 'Cantina Prova', file(...base, riserva)), 'Chi ha bevuto i Chianti non Riserva di Cantina Prova: 3 su 5, 200 voti (dati fino al 2021)');
  assert.match(frase('Chianti', 'Cantina Prova', file(...base, riserva, ['Cantina Prova', 'Chianti Superiore'])), /i Chianti non Riserva né Superiore di /);
  // Se quello senza altre parole non c'è, la bottiglia può anche essere la Riserva.
  assert.equal(frase('Chianti', 'Cantina Prova', file(base[1], riserva)), null);
  assert.equal(frase('Chianti', 'Cantina Prova', file(base[0], riserva)), 'Chi l’ha bevuto: 3 su 5, 100 voti (dati fino al 2021)');
  // Un rosé invece si vede.
  const prosecco = file(['Cantina Prova', 'Prosecco Treviso', 4, 100, SPUMANTE], ['Cantina Prova', 'Prosecco Rosé', 1, 100, SPUMANTE]);
  assert.equal(frase('Prosecco', 'Cantina Prova', prosecco, BOLLE), 'Chi ha bevuto i Prosecco non rosé di Cantina Prova: 4 su 5, 100 voti (dati fino al 2021)');
});

test('le parole della bottiglia entrano nella frase', () => {
  const f = file(['Cantina Prova', 'Prosecco Extra Dry', 4, 100, SPUMANTE], ['Cantina Prova', 'Prosecco Treviso Extra Dry', 4, 100, SPUMANTE], ['Cantina Prova', 'Prosecco Brut', 1, 100, SPUMANTE]);
  assert.match(frase('PROSECCO DOC EXTRA DRY', 'Cantina Prova', f, BOLLE), /^Chi ha bevuto i Prosecco Extra Dry di Cantina Prova: 4 su 5, 200 voti/);
  const g = file(['Cantina Prova', 'Chianti Riserva', 4, 100], ['Cantina Prova', 'Poggio ai Pini Chianti Riserva', 4, 100]);
  assert.match(frase('chianti riserva', 'Cantina Prova', g), /i Chianti Riserva di Cantina Prova: /);
  const h = file(['Cantina Prova', 'Poggio ai Pini Bolgheri', 4, 100, {}], ['Cantina Prova', 'Poggio ai Pini Bolgheri Vecchie Viti', 4, 100, {}]);
  assert.match(frase('poggio ai pini bolgheri', 'Cantina Prova', h), /i Bolgheri Poggio ai Pini di Cantina Prova: /);
});

test('la tipologia: se si sa deve essere quella', () => {
  const rosso = ['Cantina Prova', 'Bolgheri Rosso', 4, 100];
  const bianco = ['Cantina Prova', 'Bolgheri Bianco', 3, 100, { tipo: 'White' }];
  assert.equal(frase('Bolgheri Bianco', 'Cantina Prova', file(rosso), { categorie: [] }), null);
  assert.match(frase('Bolgheri Rosso', 'Cantina Prova', file(rosso, bianco), { categorie: [] }), /^Chi l’ha bevuto: 4 su 5/);
  assert.match(frase('Bolgheri Rosso', 'Cantina Prova', file(rosso, ['Cantina Prova', 'Vigna Uno Bolgheri', 4, 100], bianco), { categorie: [] }), /i Bolgheri rossi di Cantina Prova: 4 su 5, 200 voti/);
  // Uno spumante può essere anche bianco: "i Lugana bianchi" non sarebbe giusto.
  const lugana = file(['Cantina Prova', 'Lugana', 4, 100, { tipo: 'White' }], ['Cantina Prova', 'Vigna Uno Lugana', 4, 100, { tipo: 'White' }], ['Cantina Prova', 'Lugana Brut', 1, 100, SPUMANTE]);
  assert.match(frase('Lugana', 'Cantina Prova', lugana, { categorie: ['en:white-wines'] }), /i Lugana non spumanti di Cantina Prova: 4 su 5, 200 voti/);
  assert.match(frase('Bolgheri', 'Cantina Prova', file(rosso), { categorie: [] }), /^Chi ha bevuto i Bolgheri di/, 'non si sa di che colore è: mai “l’ha bevuto”');
  assert.match(frase('Bolgheri', 'Cantina Prova', file(rosso, bianco), { categorie: [] }), /i Bolgheri di Cantina Prova: 3,5 su 5, 200 voti/);
});

test('nelle zone larghe conta anche l’uva', () => {
  const f = file(['Cantina Prova', 'Primitivo Puglia']);
  assert.equal(frase('Primitivo Puglia', 'Cantina Prova', f), UNO);
  assert.equal(frase('Rosso Puglia', 'Cantina Prova', f), null);
  assert.equal(frase('Negroamaro Puglia', 'Cantina Prova', f), null);
  const due = file(['Cantina Prova', 'Primitivo Puglia'], ['Cantina Prova', 'Vigna Uno Primitivo Puglia']);
  assert.match(frase('PRIMITIVO PUGLIA', 'Cantina Prova', due), /^Chi ha bevuto i Primitivo Puglia di Cantina Prova: /);
  const toscana = file(['Cantina Prova', 'Toscana Rosso'], ['Cantina Prova', 'Vigna Uno Toscana Rosso']);
  assert.match(frase('Toscana Rosso', 'Cantina Prova', toscana), /^Chi ha bevuto i vini Toscana di Cantina Prova: /);
});

test('la denominazione probabile vale solo se la dice il nome', () => {
  const f = file(['Cantina Prova', 'Amarone della Valpolicella'], ['Cantina Prova', 'Vigna Uno Amarone della Valpolicella']);
  assert.match(frase('Amarone', 'Cantina Prova', f), /^Chi ha bevuto gli Amarone di Cantina Prova/);
  assert.equal(frase('Vino Riserva', 'Cantina Prova', f, { den: { id: 'amarone-della-valpolicella', sicurezza: 'probabile' } }), null);
  assert.equal(frase('Vino', 'Cantina Prova', f, { den: null }), null);
});

// ── La cantina ──
test('la cantina: parole intere, senza quelle generiche', () => {
  const si = [['Pirovano', 'Cantine Pirovano'], ['Cantina Prova', 'PROVA S.p.A.'], ['Prova', 'Az. Agr. Prova s.r.l.'], ['Prova', 'Casa Vinicola Prova'], ['Tenuta Sant’Anna', 'Tenuta S Anna'],
    ['Cà dei Frati', 'Ca Del Frati'], ['Produttori Vini Manduria', 'Produttori di Manduria'], ['Sartori di Verona', 'Sartori'], ['Cantina di Custoza', 'Cantina Custoza']];
  for (const [loro, nostra] of si) assert.equal(frase('Chianti', nostra, file([loro, 'Chianti'])), UNO, `${loro} = ${nostra}`);
  const no = [['Fratelli Martini', 'Martini'], ['Provasi', 'Prova'], ['Terre da Vino', 'Le Terre'], ['Castello di Bolgheri', 'Bolgheri'], ['Cantina del Garda', 'Garda'], ['Cantine Barbera', 'Barbera'],
    ['Prova', 'Cantina'], ['Casa', 'Cantina'], ['Vino di Anna', 'Tenuta S Anna'], ['Villa Prova', 'Prova']];
  for (const [loro, nostra] of no) assert.equal(frase('Chianti', nostra, file([loro, 'Chianti'])), null, `${loro} ≠ ${nostra}`);
});

test('due cantine possibili: prima il nome intero, se no niente', () => {
  const f = file(['Tenuta Prova', 'Chianti', 2, 50], ['Prova', 'Chianti', 4, 50], ['Cantine Prova', 'Chianti', 1, 50]);
  assert.match(frase('Chianti', 'Prova', f), /^Chi l’ha bevuto: 4 su 5, 50 voti/);
  assert.equal(frase('Chianti', 'Fattoria Prova', f), null);
});

test('senza produttore, o senza quella denominazione nel file, niente', () => {
  assert.equal(frase('Chianti', null, file(['Cantina Prova', 'Chianti'])), null);
  assert.equal(frase('Chianti', 'Cantina Prova', {}), null);
});

test('iVini: l’articolo giusto', () => {
  const casi = { Barolo: 'i Barolo', Asti: 'gli Asti', "Barbera d'Asti": "le Barbera d'Asti", 'Sforzato di Valtellina': 'gli Sforzato di Valtellina', Soave: 'i Soave',
    'Colli di Luni': 'i vini Colli di Luni', 'Terre Siciliane': 'i vini Terre Siciliane', 'Delle Venezie': 'i vini delle Venezie' };
  for (const [nome, atteso] of Object.entries(casi)) assert.equal(iVini(nome), atteso);
});

// ── Il file vero ──
test('controllaXwines: forma, denominazioni, voti', () => {
  const id = new Set(['chianti']);
  const con = (riga, den = 'chianti', cantina = 'Cantina Prova') => controllaXwines({ [den]: { [cantina]: [riga] } }, id);
  assert.deepEqual(con(['riserva', 'rosso', 3.8, 20]), []);
  assert.match(con(['', 'rosso', 3.8, 20], 'fantasma')[0], /fantasma.*non esiste/);
  assert.match(con(['', 'rosso', 3.8, 20], 'chianti', ' ')[0], /cantina/);
  assert.match(con(['', 'verde', 3.8, 20])[0], /tipologia 'verde'/);
  for (const voto of [0.9, 5.1, '4', null]) assert.match(con(['', 'rosso', voto, 20])[0], /voto/, String(voto));
  for (const voti of [19, 20.5, '30']) assert.match(con(['', 'rosso', 4, voti])[0], /voti/, String(voti));
  assert.match(con([7, 'rosso', 4, 20])[0], /parole/);
  assert.match(con('rosso')[0], /quattro/);
  assert.match(controllaXwines({ chianti: { 'Cantina Prova': [] } }, id)[0], /nessun vino/);
  assert.match(controllaXwines([], id)[0], /oggetto/);
});

test('il file dell’app: a posto, piccolo, senza supermercati', () => {
  const testo = readFileSync('dati/xwines-it.json', 'utf8');
  const vero = JSON.parse(testo);
  assert.deepEqual(controllaXwines(vero, new Set(dati.denominazioni.map((d) => d.id))), []);
  assert.ok(testo.length < 500_000, `${testo.length} byte`);
  const cantine = Object.values(vero).flatMap(Object.keys);
  assert.ok(cantine.length > 1000);
  assert.deepEqual(cantine.filter((c) => /^(lidl|coop|conad|aldi|tesco|allini|eurospin|carrefour)\b/i.test(c)), []);
});

test('caricaXwines: un file solo, e se manca è un errore', async () => {
  const chiesti = [];
  assert.deepEqual(await caricaXwines({ fetch: async (u) => { chiesti.push(u); return new Response('{"chianti":{}}'); } }), { chianti: {} });
  assert.deepEqual(chiesti, ['dati/xwines-it.json']);
  await assert.rejects(caricaXwines({ fetch: async () => new Response('', { status: 404 }) }), /404/);
});

// ── La riga nella scheda ──
const CHIANTI = ['catalogo', '8000000000104'];
const ALTRO = ['catalogo', '8000000000106'];
const xProva = { chianti: { 'Cantina Prova': [['', 'rosso', 3.8, 1200]] } };
const riga = (doc) => doc.querySelector('.chi-ha-bevuto');
const LETTURA = 250; // ms: dopo tanto si può già stare leggendo
const tardi = (x) => async () => { await passa(LETTURA); return x; };
const conFile = (carica, altro = {}) => ({ dati: datiProva(), strumenti: { caricaXwines: carica }, ...altro });

test('scheda: si vede subito, e la riga arriva dopo, sotto i tasti', async () => {
  let dai;
  const doc = await disegnaVista('scheda', CHIANTI, conFile(() => new Promise((r) => { dai = r; }), { accesso: { stato: 'pronto' } }));
  assert.match(testoDi(doc.body), /Scheda in arrivo/);
  assert.equal(testoDi(riga(doc)), '');
  assert.match(riga(doc).dataset.spazio, /^Chi ha bevuto i Chianti .*di Cantina Prova: /, 'il posto è tenuto dalla frase più lunga');
  const spazio = riga(doc);
  await passa(LETTURA);
  dai(xProva);
  await finche(() => testoDi(riga(doc)));
  assert.equal(riga(doc), spazio, 'niente si sposta: è lo stesso nodo');
  assert.ok(spazio.dataset.spazio, 'e il posto resta largo uguale');
  assert.equal(testoDi(riga(doc)), UNO);
  assert.ok(riga(doc).querySelector('svg use[href="#i-chi-ha-bevuto"]'));
  assert.equal(riga(doc).previousElementSibling, doc.querySelector('.invito'));
});

test('scheda: nella casa sta sotto il giudizio di casa e i tasti, e non cambia il giudizio', async () => {
  const casa = () => casaFinta({ vini: [vinoProva('8000000000104', { codice: '8000000000104', nome: 'Chianti', produttore: 'Cantina Prova' })], assaggi: [assaggioProva('8000000000104')] });
  const senza = await disegnaVista('scheda', CHIANTI, conFile(async () => ({}), casa()));
  const prima = testoDi(senza.body);
  const doc = await disegnaVista('scheda', CHIANTI, conFile(async () => xProva, casa()));
  await finche(() => testoDi(riga(doc)));
  assert.equal(riga(doc).previousElementSibling, doc.querySelector('.azioni'));
  assert.ok(doc.querySelector('.voti').compareDocumentPosition(riga(doc)) & 4);
  assert.equal(testoDi(doc.body).replace(UNO, '').replace(/\s+/g, ' ').trim(), prima);
});

test('scheda: il file si chiede una volta, e solo per una bottiglia che può averlo', async () => {
  let volte = 0;
  const opzioni = conFile(async () => { volte++; return xProva; });
  for (const p of [['den', 'chianti'], ['vit', 'pecorino'], ['catalogo', '8000000000105'], ['catalogo', '8000000000102']]) {
    assert.equal(riga(await disegnaVista('scheda', p, opzioni)), null, p.join());
  }
  assert.equal(volte, 0);
  await disegnaVista('scheda', CHIANTI, opzioni);
  await passa();
  await disegnaVista('scheda', ALTRO, opzioni);
  const doc = await disegnaVista('scheda', CHIANTI, opzioni);
  assert.equal(volte, 1);
  assert.equal(testoDi(riga(doc)), UNO, 'il file c’è già: subito');
  assert.equal(riga(doc).dataset.spazio, undefined);
});

test('scheda: se il vino non c’è, o senza rete, niente riga e nessun errore', async (t) => {
  const errori = t.mock.method(console, 'error', () => {});
  let rete = false;
  const opzioni = conFile(async () => { if (!rete) throw new TypeError('Load failed'); return xProva; });
  const doc = await disegnaVista('scheda', CHIANTI, opzioni);
  await passa();
  assert.equal(riga(doc), null);
  rete = true;
  const dopo = await disegnaVista('scheda', CHIANTI, opzioni);
  await finche(() => testoDi(riga(dopo)));
  assert.equal(riga(await disegnaVista('scheda', ALTRO, opzioni)), null);
  assert.equal(errori.mock.callCount(), 0);
});

test('scheda: ridisegnando la pagina il posto resta', async () => {
  const vuota = await disegnaVista('scheda', ALTRO, conFile(tardi(xProva)));
  await passa(LETTURA + 50);
  await vuota.ridisegna();
  assert.ok(riga(vuota).dataset.spazio);
  assert.equal(testoDi(riga(vuota)), '');
  const doc = await disegnaVista('scheda', CHIANTI, conFile(tardi(xProva)));
  await passa(LETTURA - 50);
  await doc.ridisegna(); // prima che arrivi: si sta leggendo da prima
  await finche(() => testoDi(riga(doc)));
  await doc.ridisegna();
  assert.equal(testoDi(riga(doc)), UNO);
  assert.ok(riga(doc).dataset.spazio);
});

test('scheda: se il file arriva subito il posto vuoto non resta', async () => {
  const uno = await disegnaVista('scheda', CHIANTI, conFile(async () => xProva));
  assert.ok(riga(uno).dataset.spazio);
  await passa();
  assert.equal(testoDi(riga(uno)), UNO);
  assert.equal(riga(uno).dataset.spazio, undefined);
  const niente = await disegnaVista('scheda', ALTRO, conFile(async () => xProva));
  await passa();
  assert.equal(riga(niente), null);
});

test('scheda: se il posto è ancora sotto lo schermo si toglie, senza che si veda', async () => {
  const sotto = async (p) => {
    let dai;
    const doc = await disegnaVista('scheda', p, conFile(() => new Promise((r) => { dai = r; })));
    riga(doc).getBoundingClientRect = () => ({ top: window.innerHeight + 1 });
    await passa(LETTURA);
    dai(xProva);
    await passa();
    return doc;
  };
  assert.equal(riga(await sotto(ALTRO)), null);
  const doc = await sotto(CHIANTI);
  assert.equal(testoDi(riga(doc)), UNO);
  assert.equal(riga(doc).dataset.spazio, undefined);
});

test('scheda: i nomi restano testo', async () => {
  const cattivo = '<img src=x onerror="globalThis.colpito=1">';
  const d = datiProva((g) => { g.catalogo[3].marca = cattivo; });
  const doc = await disegnaVista('scheda', CHIANTI, { dati: d, strumenti: { caricaXwines: async () => ({ chianti: { [cattivo]: [['uno', 'rosso', 4, 30]] } }) } });
  await finche(() => testoDi(riga(doc)));
  assert.ok(testoDi(riga(doc)).includes(`di ${cattivo}: 4 su 5`));
  assert.equal(riga(doc).querySelector('img'), null);
  assert.equal(globalThis.colpito, undefined);
});
