import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collegaXwine, leggiViniItaliani, mediaVoti, prepara, righeVoti } from '../strumenti/prepara-xwines.mjs';
import { controllaXwines } from '../strumenti/controlla-dati.mjs';
import { chiHaBevuto } from '../js/chi-ha-bevuto.js';
import { caricaXwines } from '../js/dati-vini.js';
import { modelloVino } from '../js/modello-scheda.js';
import { voceDaProdotto } from '../js/catalogo.js';
import * as italiano from '../js/italiano.js';
import { datiVeri } from './aiuti-gusto.mjs';
import { assaggioProva, casaFinta, CODICE_PECORINO, datiProva, disegnaVista, finche, passa, testoDi, vinoProva } from './aiuti-dom.mjs';

const csvMini = readFileSync(new URL('./fixture/xwines-mini.csv', import.meta.url), 'utf8');
const xVeri = JSON.parse(readFileSync('dati/xwines-it.json', 'utf8'));
async function* righe(elenco) { yield* elenco; }
const dati = datiVeri();
let numero = 0;
/** Un vino come lo dà leggiViniItaliani. */
const x = (cantina, nome, altro = {}) => ({ id: ++numero, nome, cantina, tipo: 'Red', zona: 'Toscana', ...altro });
/** Il file pronto, da vini scritti come [cantina, nome, voto, voti, altro]. */
const file = (...vini) => {
  const elenco = vini.map(([cantina, nome, , , altro]) => x(cantina, nome, altro));
  return prepara(elenco, new Map(elenco.map((v, i) => [v.id, { voto: vini[i][2] ?? 3.75, voti: vini[i][3] ?? 1200 }])), dati);
};
/** La riga per una bottiglia come arriva da Open Food Facts: "cosa | voto | sotto", senza "(dati fino al 2021)". */
const riga = (nome, marca, xwines, { categorie = [], ...altro } = {}) => {
  const voce = voceDaProdotto({ code: '8000000000000', product_name: nome, brands: marca, categories_tags: categorie }, dati);
  const r = chiHaBevuto(modelloVino({ ...voce, ...altro }, dati), xwines, dati);
  return r && `${r.cosa} | ${r.voto} | ${r.sotto}`.replace(/ \(dati fino al 2021\)$/, '');
};
const CP = 'Cantina Prova';
const BOLLE = { tipo: 'Sparkling' };
const BIANCO = { tipo: 'White' };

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
  for (const nome of ['Valdobbiadene Prosecco Superiore Brut', 'Prosecco di Valdobbiadene Superiore Brut']) assert.equal(den(x('A', nome, BOLLE)), 'conegliano-valdobbiadene-prosecco', nome);
  assert.equal(den(x('A', 'Prosecco Treviso', BOLLE)), 'prosecco');
  assert.equal(den(x('A', 'Valpolicella Superiore Ripasso')), 'valpolicella-ripasso');
  assert.equal(den(x('A', 'Amarone Valpolicella Classico')), 'amarone-della-valpolicella');
  assert.equal(den(x('A', 'Sagrantino Montefalco')), 'montefalco-sagrantino');
  assert.equal(den(x('A', 'Perla Brut', { zona: 'Trento', ...BOLLE })), 'trento', 'lì lo spumante ha il nome della zona');
  assert.equal(den(x('A', 'Perla Rosso', { zona: 'Trento' })), null);
  assert.equal(den(x('A', 'Chianti', BIANCO)), null, 'un Chianti bianco non esiste');
  assert.equal(collegaXwine(x('A', "Moscato d'Asti", BOLLE), dati).tipologia, 'dolce', 'come la dice l’app');
});

test('il file tiene solo quello che può servire, con la somma dei voti', () => {
  const f = file([CP, 'Chianti', 3.775, 20], [CP, 'Chianti Riserva', 4, 19], ['Lidl', 'Chianti'], ['Coop', 'Chianti'], [CP, 'Vecchie Viti']);
  assert.deepEqual(f, { chianti: { 'Cantina Prova': [['', 'rosso', 75.5, 20]] } });
  const omonime = file(['Prova', 'Chianti', 4, 30, { cantinaId: 1 }], ['Prova', 'Chianti Riserva', 4, 30, { cantinaId: 2 }], ['Prova', 'Barolo', 4, 30, { cantinaId: 2 }]);
  assert.deepEqual(omonime, { barolo: { Prova: [['', 'rosso', 120, 30]] }, chianti: {} }, 'due cantine con lo stesso nome: non si sa quale');
});

// ── Le tre forme ──
test('“Chi l’ha bevuto”: il nome dice quale vino è, e ce n’è uno solo', () => {
  const f = file([CP, 'Leccioni Chianti'], [CP, 'Leccioni Chianti Riserva', 5], [CP, 'Chianti', 1]);
  assert.equal(riga('LECCIONI Chianti DOCG 2016 75 cl', CP, f), 'Chi l’ha bevuto | 3,8 su 5 | 1.200 voti');
  assert.equal(riga('Cantina Prova - Leccioni Chianti 13,5% vol', CP, f), 'Chi l’ha bevuto | 3,8 su 5 | 1.200 voti');
  // Zona, cantina, tipo, annata, uva e qualità non dicono quale: Riserva, Extra Dry e Colli Senesi ne fanno in tanti modi.
  for (const nome of ['Chianti', 'Chianti Riserva', 'Chianti Colli Senesi']) assert.equal(riga(nome, CP, file([CP, nome])), `Voto degli altri | 3,8 su 5 | ${nome} di Cantina Prova, 1.200 voti`);
  assert.equal(riga('Merlot Veneto', CP, file([CP, 'Merlot del Veneto'])), 'Voto degli altri | 3,8 su 5 | Merlot Veneto di Cantina Prova, 1.200 voti');
  assert.match(riga('Prosecco doc Treviso', CP, file([CP, 'Prosecco Treviso', 4, 99, BOLLE])), /^Voto degli altri/, 'Treviso è la zona, anche scritta a parte');
  // L’etichetta c’è, ma il colore è un altro.
  assert.match(riga('Poggio ai Pini Bolgheri', CP, file([CP, 'Poggio ai Pini Bolgheri']), { categorie: ['en:white-wines'] }), /^Voto degli altri/);
});

test('“Voto degli altri”: la media di tutti quelli con le parole del nome', () => {
  const f = file([CP, 'Chianti', 3, 300], [CP, 'Granaio Chianti', 3, 300], [CP, 'Chianti Riserva', 4, 500], [CP, 'Granaio Chianti Superiore Riserva', 4, 100]);
  assert.equal(riga('Chianti', CP, f), 'Voto degli altri | 3,5 su 5 | Media dei Chianti di Cantina Prova, 1.200 voti');
  assert.equal(riga('chianti riserva', CP, f), 'Voto degli altri | 4,0 su 5 | Media dei Chianti Riserva di Cantina Prova, 600 voti');
  const g = file([CP, 'Poggio ai Pini Bolgheri Vecchie Viti'], [CP, 'Poggio ai Pini Bolgheri Superiore']);
  assert.equal(riga('poggio ai pini bolgheri', CP, g), 'Voto degli altri | 3,8 su 5 | Media dei Bolgheri Poggio ai Pini di Cantina Prova, 2.400 voti');
});

test('il nome dice una cosa che in X-Wines non c’è: niente', () => {
  const f = file([CP, 'Chianti'], [CP, 'Prosecco Extra Dry', 4, 99, BOLLE], [CP, 'Cabernet Sauvignon Veneto']);
  for (const nome of ['Chianti Riserva', 'Chianti Classico', 'Chianti Vigna del Sole', 'Chianti 1365', 'Prosecco Dry', 'Prosecco Brut', 'Prosecco Rosé', 'Sauvignon Veneto']) {
    assert.equal(riga(nome, CP, f), null, nome);
  }
  assert.equal(riga('Prosecco Extra Dry', CP, file([CP, 'Prosecco Dry', 4, 99, BOLLE])), null);
  const asti = file([CP, "Moscato d'Asti", 4, 99, BOLLE]);
  assert.equal(riga('Asti', CP, asti), null, 'il Moscato d’Asti è un’altra cosa');
  assert.equal(riga("Moscato d'Asti", CP, asti), "Voto degli altri | 4,0 su 5 | Moscato d'Asti di Cantina Prova, 99 voti");
});

test('un vino solo, ma il suo nome dice di più: niente', () => {
  assert.equal(riga('Vino rosso puglia', 'Cantine Due Palme', xVeri), null); // 8020685008148: è il Pillastro Primitivo
  assert.equal(riga('Teroldego rotaliano', 'Cavit', xVeri), null); // 8007890115649: è il Maso Cervara Superiore Riserva
  for (const nome of ['Granaio Chianti', 'Chianti Riserva', 'Chianti Superiore', 'Chianti Colli Senesi']) assert.equal(riga('Chianti', CP, file([CP, nome])), null, nome);
  for (const nome of ['Soave Classico', 'Merlot Veneto', 'Prosecco Treviso', 'Prosecco Frizzante', 'Prosecco Rosé']) {
    assert.equal(riga(nome.split(' ').find((p) => ['Soave', 'Veneto', 'Prosecco'].includes(p)), CP, file([CP, nome, 4, 99, nome.startsWith('Prosecco') ? BOLLE : {}])), null, nome);
  }
  assert.match(riga('Chianti', CP, file([CP, 'Granaio Chianti'], [CP, 'Chianti Riserva'])), /Media dei Chianti/, 'se sono di più la frase dice che è una media');
});

test('Brut ed Extra Dry sono vini diversi, anche nel Prosecco', () => {
  // 8002335117066 è un Extra Dry e il voto era del Brut; 27082485 è un Brut e il voto era dell’Extra Dry; 8006233010108 è un Valdobbiadene.
  assert.deepEqual([['Marca Oro Prosecco', 'Valdo'], ['Prosecco', 'Bollicina'], ['Prosecco', 'Canella']].map(([nome, marca]) => riga(nome, marca, xVeri)), [null, null, null]);
});

test('numeri impossibili nel file: niente riga', () => {
  const con = (...vini) => riga('Bardolino', 'Cantine Pirovano', { bardolino: { Pirovano: vini.map(([somma, voti]) => ['', 'rosso', somma, voti]) } }); // 8000013003359
  assert.match(con([179, 56]), /3,2 su 5/);
  const rotti = [[19, 20], [101, 20], [null, 20], ['60', 20], [60, '20'], [60, 20.5], [0, 0], [-60, -20], [60, null]];
  assert.deepEqual(rotti.filter((v) => con(v) !== null), []);
  assert.equal(con([179, 56], [900, 20]), null, 'anche se la media insieme agli altri sembra giusta');
});

test('se il nome dice l’uva, niente vini con altre uve', () => {
  const f = file([CP, 'Sangiovese Umbria', 4, 100], [CP, 'Syrah-Merlot-Sangiovese Umbria', 1, 100], [CP, 'Cabernet Sauvignon Umbria', 1, 100]);
  assert.equal(riga('Sangiovese Umbria', CP, f), 'Voto degli altri | 4,0 su 5 | Sangiovese Umbria di Cantina Prova, 100 voti');
  assert.equal(riga('Sauvignon Umbria', CP, f), null);
  assert.equal(riga('Umbria', CP, f), 'Voto degli altri | 2,0 su 5 | Media dei vini Umbria di Cantina Prova, 300 voti');
});

test('il tipo filtra solo se lo dice il nome, e la frase lo ripete', () => {
  const f = file([CP, 'Bolgheri Rosso', 4, 100], [CP, 'Vigna Uno Bolgheri', 4, 100], [CP, 'Bolgheri Bianco', 1, 100, BIANCO]);
  assert.equal(riga('Bolgheri Rosso', CP, f), 'Voto degli altri | 4,0 su 5 | Media dei Bolgheri rossi di Cantina Prova, 200 voti');
  assert.equal(riga('Bolgheri Bianco', CP, f), 'Voto degli altri | 1,0 su 5 | Bolgheri bianco di Cantina Prova, 100 voti');
  assert.equal(riga('Bolgheri', CP, f, { categorie: ['en:red-wines'] }), 'Voto degli altri | 3,0 su 5 | Media dei Bolgheri di Cantina Prova, 300 voti');
  assert.equal(riga('Bolgheri rosato', CP, f), null);
  const b = file([CP, 'Bardolino', 1, 100], [CP, 'Bardolino Chiaretto', 4, 100, { tipo: 'Rosé' }], [CP, 'Vigna Uno Bardolino', 4, 100, { tipo: 'Rosé' }]);
  assert.equal(riga('Bardolino Rosato', CP, b), 'Voto degli altri | 4,0 su 5 | Media dei Bardolino rosati di Cantina Prova, 200 voti');
  assert.equal(riga('Bardolino Chiaretto', CP, b), 'Voto degli altri | 4,0 su 5 | Media dei Bardolino Chiaretto di Cantina Prova, 200 voti');
});

test('Lambrusco: X-Wines lo segna rosso o spumante a caso, conta il colore', () => {
  const f = file([CP, 'Lambrusco Emilia', 4, 100], [CP, 'Lambrusco Emilia Amabile', 4, 100, BOLLE], [CP, 'Lambrusco Emilia Rosé', 1, 100, BOLLE], [CP, 'Lambrusco Emilia Bianco', 1, 100, BOLLE]);
  assert.equal(riga('Lambrusco Emilia Rosso', CP, f), 'Voto degli altri | 4,0 su 5 | Media dei Lambrusco Emilia rossi di Cantina Prova, 200 voti');
  assert.equal(riga('Lambrusco Emilia amabile', CP, f), 'Voto degli altri | 4,0 su 5 | Lambrusco Emilia Amabile di Cantina Prova, 100 voti');
  assert.equal(riga('Lambrusco Emilia', CP, f), 'Voto degli altri | 2,5 su 5 | Media dei Lambrusco Emilia di Cantina Prova, 400 voti');
});

test('la denominazione probabile vale solo se la dice il nome', () => {
  const f = file([CP, 'Amarone della Valpolicella'], [CP, 'Vigna Uno Amarone della Valpolicella']);
  assert.match(riga('Amarone', CP, f), /Media degli Amarone di Cantina Prova/);
  assert.equal(riga('Vino Riserva', CP, f, { den: { id: 'amarone-della-valpolicella', sicurezza: 'probabile' } }), null);
  assert.equal(riga('Vino', CP, f, { den: null }), null);
});

// ── Le parole della frase ──
test('la frase: uva e zona, e la cantina scritta bene', () => {
  const due = (nome, tipo) => file(['Signoria dei Dogi', nome, 4, 50, { tipo }], ['Signoria dei Dogi', `Vigna Uno ${nome}`, 4, 50, { tipo }]);
  const sotto = (nome, tipo, marca = 'SIGNORIA DOGI') => riga(nome, marca, due(nome, tipo)).split(' | ')[2];
  assert.equal(sotto('PINOT GRIGIO DELLE VENEZIE', 'White'), 'Media dei Pinot grigio delle Venezie di Signoria dei Dogi, 100 voti');
  assert.equal(sotto('Delia Nivolelli', 'Red'), 'Media dei vini Delia Nivolelli di Signoria dei Dogi, 100 voti');
  assert.equal(sotto('Toscana Rosso', 'Red'), 'Media dei vini Toscana rossi di Signoria dei Dogi, 100 voti');
  assert.equal(sotto('primitivo del salento', 'Red'), 'Media dei Primitivo Salento di Signoria dei Dogi, 100 voti');
  assert.equal(sotto("barbera d'asti", 'Red', 'Signoria Dogi'), "Media delle Barbera d'Asti di Signoria Dogi, 100 voti");
  assert.equal(sotto('cabernet veneto', 'Red'), 'Media dei Cabernet Veneto di Signoria dei Dogi, 100 voti');
  assert.match(riga('Le poiane Chianti', CP, file([CP, 'Le Poiane Chianti Superiore'], [CP, 'Le Poiane Chianti Riserva'])), /Media dei Chianti le Poiane di Cantina Prova,/);
});

/** La frase per bottiglie vere, coi voti veri: senza il voto e senza quanti sono. */
const frasi = (...bottiglie) => bottiglie.map(([nome, marca, altro]) => riga(nome, marca, xVeri, altro).split(' | ')[2].split(', ')[0]);

test('la frase: la zona larga non si ripete', () => {
  assert.deepEqual(frasi(['Rosso Toscano', 'Montecchio'], ['Rosso Veronese', 'Il Passo di Sabina']), ['Toscano rosso di Montecchio', 'Veronese rosso de Il Passo di Sabina']);
});

test('la frase: “de Il Gaggio”', () => { // 8000128165096, 8000128003886, 8000128003749
  assert.deepEqual(frasi(["Montepulciano d'abruzzo", 'Il Gaggio'], ["Montepulciano d'Abruzzo", 'Il Poggio Dei Vigneti'], ['Rubicone Sangiovese', 'Il poggio dei vigneti'], ["Montepulciano d'abruzzo", 'Illuminati']),
    ["Montepulciano d'Abruzzo de Il Gaggio", "Montepulciano d'Abruzzo de Il Poggio Dei Vigneti", 'Sangiovese Rubicone de Il poggio dei vigneti', "Media dei Montepulciano d'Abruzzo di Illuminati"]);
});

test('la frase: una zona larga da sola dice che vino è', () => { // 4099200032764
  assert.deepEqual(frasi(['San Zenone - Toscana', 'San Zenone'], ['San Zenone - Toscana', 'San Zenone', { categorie: ['en:white-wines'] }]), ['Toscana rosso di San Zenone', 'Vino Toscana di San Zenone']);
});

test('deiVini: l’articolo giusto', () => {
  const casi = { Barolo: 'dei Barolo', Asti: 'degli Asti', "Barbera d'Asti": "delle Barbera d'Asti", 'Sforzato di Valtellina': 'degli Sforzato di Valtellina', Soave: 'dei Soave',
    'Colli di Luni': 'dei vini Colli di Luni', 'Terre Siciliane': 'dei vini Terre Siciliane', 'Delle Venezie': 'dei vini delle Venezie', 'Vino Nobile di Montepulciano': 'dei vini Nobile di Montepulciano', 'vini Toscana': 'dei vini Toscana' };
  for (const [nome, atteso] of Object.entries(casi)) assert.equal(italiano.deiVini(nome), atteso);
});

// ── La cantina ──
test('la cantina: parole intere, senza quelle generiche', () => {
  const si = [['Pirovano', 'Cantine Pirovano'], [CP, 'PROVA S.p.A.'], ['Prova', 'Az. Agr. Prova s.r.l.'], ['Prova', 'Casa Vinicola Prova'], ['Tenuta Sant’Anna', 'Tenuta S Anna'],
    ['Cà dei Frati', 'Ca Del Frati'], ['Produttori Vini Manduria', 'Produttori di Manduria'], ['Sartori di Verona', 'Sartori'], ['Cantina di Custoza', 'Cantina Custoza']];
  for (const [loro, nostra] of si) assert.match(String(riga('Chianti', nostra, file([loro, 'Chianti']))), /1\.200 voti/, `${loro} = ${nostra}`);
  const no = [['Fratelli Martini', 'Martini'], ['Provasi', 'Prova'], ['Terre da Vino', 'Le Terre'], ['Castello di Bolgheri', 'Bolgheri'], ['Cantina del Garda', 'Garda'], ['Cantine Barbera', 'Barbera'],
    ['Prova', 'Cantina'], ['Casa', 'Cantina'], ['Vino di Anna', 'Tenuta S Anna'], ['Villa Prova', 'Prova'], ['Piccini', 'Familae Piccini'], ['Prova', null]];
  for (const [loro, nostra] of no) assert.equal(riga('Chianti', nostra, file([loro, 'Chianti'])), null, `${loro} ≠ ${nostra}`);
});

test('due cantine possibili: prima il nome intero, se no niente', () => {
  const f = file(['Tenuta Prova', 'Chianti', 2, 50], ['Prova', 'Chianti', 4, 50], ['Cantine Prova', 'Chianti', 1, 50]);
  assert.match(riga('Chianti', 'Prova', f), /4,0 su 5 \| Chianti di Prova, 50 voti/);
  assert.equal(riga('Chianti', 'Fattoria Prova', f), null);
});

// ── Bottiglie vere, col file vero ──
test('sull’etichetta c’è un altro vino: mai “Chi l’ha bevuto”', () => {
  // Nome e marca di Open Food Facts; tra parentesi quello che si legge nella foto.
  const bottiglie = [['Amarone della valpolicella', 'Cadis 1898'], // 8006393307544 (Rocca Alata)
    ['Bardolino', 'Sartori'], ['Bardolino 2021', 'Sartori'], // 8005390020425 (Classico), 8005390044513, 8005390095386 (Almorano)
    ['Lambrusco Emilia', 'Cantine Riunite'], // 8002550507345 (Tordirosso, amabile)
    ['prosecco', 'Bolla'], // 8008960687639 (Valdobbiadene)
    ['Dolcetto d’ alba Duchessalia', 'Duchessa Lia'], // 8000530801025 (Tàstme)
    ['Chiaretto di Bardolino DOC', 'Sartori'], // 8005390044520 (Villa Molino)
    ['Bardolino', 'Cadis 1898'], ['Valpolicella', 'Cadis 1898'], ['Valpolicella ripasso', 'Cadis 1898'], // 8006393301047 (Della Rocca), 8006393306387, 8006393305700
    ['Bardolino', 'Cantine Pirovano'], ['Barbera d asti', 'Cantine Pirovano'], // 8000013003359 (Terre Passeri), 8000013026679 (Feudi di Croara)
    ['Vernaccia di san gimignano', 'Sensi'], // 8002477171346 (Borgo al Pino)
    ['Valpolicella ripasso', 'Bertuzzi'], ['brunello di montalcino 2010', 'Terralsole'], ['Vino bianco Alcamo', 'Cusumano'], ['Valpolicella doc 2020', 'Sartori']]; // in dubbio
  for (const [nome, marca] of bottiglie) assert.match(String(riga(nome, marca, xVeri)), /^Voto degli altri \|/, `${marca}: ${nome}`);
  assert.equal(riga('Leccioni Chianti 2016', 'Frescobaldi', xVeri), 'Chi l’ha bevuto | 3,3 su 5 | 388 voti');
});

test('la media si arrotonda una volta sola', () => {
  const casi = [['brunello di montalcino 2018', 'Carpineto', '4,2'], ['Prosecco Brut Millesimato', 'Tenimenti Civa', '3,5'], ['Valpolicella', 'Cadis 1898', '3,0'],
    ["Dolcetto d'alba", 'Fontanafredda', '3,5']];
  for (const [nome, marca, voto] of casi) assert.equal(String(riga(nome, marca, xVeri)).split(' | ')[1], `${voto} su 5`, `${marca}: ${nome}`);
});

test('controllaXwines: forma, denominazioni, voti', () => {
  const id = new Set(['chianti']);
  const con = (r, den = 'chianti', cantina = CP) => controllaXwines({ [den]: { [cantina]: [r] } }, id);
  assert.deepEqual(con(['riserva', 'rosso', 75.5, 20]), []);
  assert.match(con(['', 'rosso', 76, 20], 'fantasma')[0], /fantasma.*non esiste/);
  assert.match(con(['', 'rosso', 76, 20], 'chianti', ' ')[0], /cantina/);
  assert.match(con(['', 'verde', 76, 20])[0], /tipologia 'verde'/);
  for (const somma of [19.5, 100.5, 75.3, '76', null]) assert.match(con(['', 'rosso', somma, 20])[0] ?? '', /somma/, String(somma));
  for (const voti of [19, 20.5, '30']) assert.match(con(['', 'rosso', 60, voti])[0], /voti/, String(voti));
  assert.match(con([7, 'rosso', 76, 20])[0], /parole/);
  assert.match(con('rosso')[0], /quattro/);
  assert.match(controllaXwines({ chianti: { [CP]: [] } }, id)[0], /nessun vino/);
  assert.match(controllaXwines([], id)[0], /oggetto/);
});

test('il file dell’app: a posto e piccolo', () => {
  assert.deepEqual(controllaXwines(xVeri, new Set(dati.denominazioni.map((d) => d.id))), []);
  assert.ok(readFileSync('dati/xwines-it.json').length < 500_000);
  assert.ok(Object.values(xVeri).flatMap(Object.keys).length > 1000);
});

test('caricaXwines: un file solo, e se manca è un errore', async () => {
  const chiesti = [];
  assert.deepEqual(await caricaXwines({ fetch: async (u) => { chiesti.push(u); return new Response('{"chianti":{}}'); } }), { chianti: {} });
  assert.deepEqual(chiesti, ['dati/xwines-it.json']);
  await assert.rejects(caricaXwines({ fetch: async () => new Response('', { status: 404 }) }), /404/);
});

// ── La riga nella scheda ──
const CHIANTI = ['catalogo', '8000000000104']; // senza scheda
const PECORINO = ['catalogo', CODICE_PECORINO]; // con la scheda
const ALTRO = ['catalogo', '8000000000106']; // in X-Wines non c'è
const xProva = { chianti: { [CP]: [['', 'rosso', 4560, 1200]] }, 'terre-di-chieti': { [CP]: [['', 'bianco', 76, 20], ['vigna', 'bianco', 76, 20]] } };
const RIGA = 'Voto degli altri 3,8 su 5 Chianti di Cantina Prova, 1.200 voti (dati fino al 2021)';
const righeVoto = (doc) => [...doc.querySelectorAll('.righe li')].filter((li) => li.querySelector('use[href="#i-chi-ha-bevuto"]'));
const conFile = (carica, altro = {}) => ({ dati: datiProva(), strumenti: { caricaXwines: carica }, ...altro });

test('scheda: ultima riga dell’elenco coi prezzi, e quando arriva non cambia altro', async () => {
  let dai;
  const opzioni = conFile(() => new Promise((r) => { dai = r; }));
  const doc = await disegnaVista('scheda', PECORINO, opzioni);
  const prima = [...doc.querySelectorAll('#vista *')];
  const testo = testoDi(doc.body);
  assert.match(testo, /Enoteca 8–20 €/);
  assert.doesNotMatch(testo, /Voto degli altri/);
  dai(xProva);
  await passa();
  const [li] = righeVoto(doc);
  assert.equal(testoDi(li), 'Voto degli altri 3,8 su 5 Media dei Pecorino Terre di Chieti di Cantina Prova, 40 voti (dati fino al 2021)');
  assert.equal(li, doc.querySelector('[aria-label="Temperatura e prezzo"] .righe').lastElementChild);
  assert.deepEqual([...doc.querySelectorAll('#vista *')].filter((n) => !li.contains(n)), prima);
  const poi = await disegnaVista('scheda', PECORINO, opzioni);
  assert.equal(righeVoto(poi).length, 1, 'il file c’è già: dal primo disegno');
});

test('scheda senza elenco: la riga sta da sola prima di Fonti', async () => {
  const doc = await disegnaVista('scheda', CHIANTI, conFile(async () => xProva));
  await finche(() => righeVoto(doc).length);
  assert.equal(testoDi(righeVoto(doc)[0]), RIGA);
  assert.equal(righeVoto(doc)[0].closest('section').nextElementSibling, doc.querySelector('.fonti'));
});

test('scheda: il file si chiede una volta, e solo per una bottiglia che può averlo', async () => {
  let volte = 0;
  const opzioni = conFile(async () => { volte++; return xProva; });
  for (const p of [['den', 'chianti'], ['vit', 'pecorino'], ['catalogo', '8000000000105'], ['catalogo', '8000000000102']]) {
    assert.equal(righeVoto(await disegnaVista('scheda', p, opzioni)).length, 0, p.join());
  }
  assert.equal(volte, 0);
  const righeDi = async (p) => { const doc = await disegnaVista('scheda', p, opzioni); await passa(); return righeVoto(doc).length; };
  assert.deepEqual([await righeDi(CHIANTI), await righeDi(ALTRO), await righeDi(CHIANTI)], [1, 0, 1]);
  assert.equal(volte, 1);
});

test('scheda: ridisegnata o lasciata mentre il file arriva', async () => {
  let dai;
  const opzioni = conFile(() => new Promise((r) => { dai = r; }));
  const doc = await disegnaVista('scheda', CHIANTI, opzioni);
  await doc.ridisegna();
  dai(xProva);
  await passa();
  assert.equal(righeVoto(doc).length, 1);
  const altra = conFile(() => new Promise((r) => { dai = r; }));
  const lasciata = await disegnaVista('scheda', CHIANTI, altra);
  lasciata.getElementById('vista').replaceChildren('Altra pagina');
  dai(xProva);
  await passa();
  assert.equal(testoDi(lasciata.body), 'Altra pagina');
});

test('scheda: senza rete, o con un file rovinato, si disegna lo stesso', async (t) => {
  const errori = t.mock.method(console, 'error', () => {});
  let rete = false;
  const opzioni = conFile(async () => { if (!rete) throw new TypeError('Load failed'); return xProva; });
  assert.equal(righeVoto(await disegnaVista('scheda', CHIANTI, opzioni)).length, 0);
  await passa();
  rete = true;
  const dopo = await disegnaVista('scheda', CHIANTI, opzioni);
  await finche(() => righeVoto(dopo).length);
  for (const rovinato of [null, [], 7, { chianti: null }, { chianti: { [CP]: 7 } }, { chianti: { [CP]: [null] } }]) {
    const o = conFile(async () => rovinato);
    await disegnaVista('scheda', CHIANTI, o);
    await passa();
    const doc = await disegnaVista('scheda', CHIANTI, o); // col file già in memoria
    assert.match(testoDi(doc.body), /Scheda in arrivo.*Fonti/, JSON.stringify(rovinato));
    assert.equal(righeVoto(doc).length, 0);
  }
  assert.equal(errori.mock.callCount(), 0);
});

test('scheda: nella casa sta sotto tutto il resto, e non cambia il giudizio', async () => {
  const casa = () => casaFinta({ vini: [vinoProva('8000000000104', { codice: '8000000000104', nome: 'Chianti', produttore: CP })], assaggi: [assaggioProva('8000000000104')] });
  const prima = testoDi((await disegnaVista('scheda', CHIANTI, conFile(async () => ({}), casa()))).body);
  const doc = await disegnaVista('scheda', CHIANTI, conFile(async () => xProva, casa()));
  await finche(() => righeVoto(doc).length);
  assert.ok(doc.querySelector('.azioni').compareDocumentPosition(righeVoto(doc)[0]) & 4);
  assert.equal(testoDi(doc.body).replace(RIGA, ''), prima);
});

test('scheda: i nomi restano testo', async () => {
  const cattivo = '<img src=x onerror="globalThis.colpito=1">';
  const d = datiProva((g) => { g.catalogo[3].marca = cattivo; });
  const doc = await disegnaVista('scheda', CHIANTI, { dati: d, strumenti: { caricaXwines: async () => ({ chianti: { [cattivo]: [['', 'rosso', 120, 30]] } }) } });
  await finche(() => righeVoto(doc).length);
  assert.ok(testoDi(righeVoto(doc)[0]).includes(`di ${cattivo}, 30 voti`));
  assert.equal(righeVoto(doc)[0].querySelector('img'), null);
  assert.equal(globalThis.colpito, undefined);
});
