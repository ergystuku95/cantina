import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, casaFinta, disegnaVista, datiProva, finche, testoDi, vinoProva } from './aiuti-dom.mjs';
import { oggi } from '../js/assaggio.js';

const hrefs = (doc, sel) => [...doc.querySelectorAll(sel)].map((a) => a.getAttribute('href'));

test('home: tasti delle bozze, senza utente né vini da votare', async () => {
  const doc = await disegnaVista('home', [], { dati: null });
  assert.equal(testoDi(doc.querySelector('h1')), 'Cantina');
  assert.deepEqual(hrefs(doc, 'main a'), ['#scansiona', '#stasera', '#insieme', '#lista', '#gusto', '#cerca', '#impara', '#info']);
  assert.doesNotMatch(testoDi(doc.body), /Da votare/);
  assert.equal(doc.querySelector('.persona'), null);
});

test('home: con un utente il cerchio', async () => {
  const doc = await disegnaVista('home', [], { utente: { uid: 'x', email: 'anna@example.com' }, accesso: { stato: 'pronto' } });
  assert.equal(testoDi(doc.querySelector('a.persona[href="#accesso"]')), 'A');
  assert.doesNotMatch(testoDi(doc.body), /Accedi|example/);
  const conNome = await disegnaVista('home', [], { utente: { uid: 'x', email: 'anna@example.com' }, casa: { id: 'c', membri: ['x'], nomi: { x: 'élia' } } });
  assert.equal(testoDi(conNome.querySelector('a.persona')), 'É');
  const senzaNome = await disegnaVista('home', [], { utente: { uid: 'x' } });
  assert.ok(senzaNome.querySelector('a.persona svg'));
});

// Quello che Dora ha bevuto con me: `quando` sono i giorni fa.
const giorniFa = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return oggi(d); };
const suo = (vinoId, n, altro = {}) => assaggioProva(vinoId, { autore: 'lei', conChi: 'altro', data: giorniFa(n), ...altro });

test('home: "Da votare", quello che l’altra persona ha bevuto con me e io non ho votato', async () => {
  const vini = [vinoProva('a b', { nome: '<i>Rosso</i>', tipologia: 'rosso' }), vinoProva('c', { nome: 'Boh' }), vinoProva('d'), vinoProva('e'), vinoProva('f')];
  const assaggi = [suo('a b', 1), suo('c', 0), suo('d', 0), assaggioProva('d'), suo('e', 0, { conChi: 'solo' }), assaggioProva('f', { conChi: 'altro' })];
  const doc = await disegnaVista('home', [], casaFinta({ vini, assaggi }));
  const sezione = doc.querySelector('[aria-labelledby="t-da-votare"]');
  assert.equal(testoDi(sezione.querySelector('h2')), 'Da votare 2');
  assert.deepEqual(hrefs(doc, 'a.vino'), ['#assaggio/c', '#assaggio/a%20b'], 'i più recenti prima');
  assert.deepEqual([...sezione.querySelectorAll('a.vino')].map(testoDi), ['Boh Con Dora, oggiVota', '<i>Rosso</i> Con Dora, ieriVota']);
  assert.deepEqual([...sezione.querySelectorAll('.goccia')].map((g) => g.className), ['goccia', 'goccia t-rosso']);
  const senzaNome = await disegnaVista('home', [], casaFinta({ vini, assaggi, nomi: {} }));
  assert.match(testoDi(senzaNome.body), /Con l’altra persona, ieri/);
});

test('home: "Da votare" non c’è da soli, fuori dalla casa, o finché i dati arrivano', async () => {
  const vini = [vinoProva('a')];
  const assaggi = [suo('a', 1)];
  for (const opzioni of [casaFinta({ vini, assaggi: [] }), casaFinta({ vini, assaggi, membri: ['io'] }), { ...casaFinta({ vini, assaggi }), caricati: false }]) {
    assert.doesNotMatch(testoDi((await disegnaVista('home', [], opzioni)).body), /Da votare/);
  }
  assert.match(testoDi((await disegnaVista('home', [], { ...casaFinta({ vini, assaggi }), dati: null })).body), /Da votare/, 'il catalogo può arrivare dopo');
});

test('home: arriva da sola, si vota e sparisce; la goccia si colora quando c’è il catalogo', async () => {
  const c = casaFinta({ vini: [vinoProva('v', { nome: 'Chianti', den: { id: 'chianti', sicurezza: 'certo' } })], assaggi: [] });
  let arriva;
  const doc = await appFinta('', c, { carica: () => new Promise((r) => { arriva = () => r(datiProva()); }) });
  assert.doesNotMatch(testoDi(doc.body), /Da votare/);
  c.assaggi.push(suo('v', 0));
  doc.altra('v', () => {});
  await finche(() => doc.querySelector('a.vino[href="#assaggio/v"]'));
  assert.equal(doc.querySelector('.vino .goccia').className, 'goccia');
  arriva();
  await finche(() => doc.querySelector('.vino .goccia.t-rosso'));
  c.assaggi.push(assaggioProva('v'));
  doc.altra('v', () => {});
  await finche(() => !/Da votare/.test(testoDi(doc.body)));
});

test('home: "Accedi" solo quando si sa che non c’è nessuno', async () => {
  const con = async (accesso) => hrefs(await disegnaVista('home', [], { accesso }), 'main a').includes('#accesso');
  assert.equal(await con(null), false, 'senza progetto Firebase');
  assert.equal(await con({ stato: 'in-arrivo' }), false, 'comparirebbe per un attimo anche a chi è già entrato');
  assert.equal(await con({ stato: 'pronto' }), true);
  assert.equal(await con({ stato: 'guasto' }), true);
});

test('Indietro usa la cronologia dell’app', async () => {
  let tornato = 0;
  const doc = await disegnaVista('info', [], { indietro: () => { tornato++; } });
  const e = new window.MouseEvent('click', { bubbles: true, cancelable: true });
  doc.querySelector('a.indietro').dispatchEvent(e);
  assert.equal(tornato, 1);
  assert.equal(e.defaultPrevented, true);
});

const scrivi = (doc, testo) => {
  const campo = doc.querySelector('input[type="search"]');
  campo.value = testo;
  campo.dispatchEvent(new window.Event('input', { bubbles: true }));
};

test('cerca: gruppi, righe e link', async () => {
  const doc = await disegnaVista('cerca');
  assert.ok(doc.querySelector('label'));
  scrivi(doc, 'chie');
  assert.deepEqual([...doc.querySelectorAll('h2')].map(testoDi), ['Denominazioni', 'Vini']);
  assert.deepEqual(hrefs(doc, 'a.vino'), ['#scheda/den/terre-di-chieti', '#scheda/catalogo/8000000000101', '#scheda/catalogo/8000000000106']);
  scrivi(doc, 'pecorino');
  assert.deepEqual([...doc.querySelectorAll('h2')].map(testoDi), ['Vitigni', 'Vini']);
  assert.deepEqual(hrefs(doc, 'a.vino'), ['#scheda/vit/pecorino', '#scheda/catalogo/8000000000101']);
});

test('cerca: poche lettere, nessun risultato, dati sporchi', async () => {
  const doc = await disegnaVista('cerca');
  assert.match(testoDi(doc.body), /almeno 2 lettere/);
  scrivi(doc, 'p');
  assert.match(testoDi(doc.body), /almeno 2 lettere/);
  scrivi(doc, '<img src=x>zz');
  assert.match(testoDi(doc.body), /Nessun risultato per «<img src=x>zz»/);
  scrivi(doc, 'img');
  assert.match(testoDi(doc.querySelector('a.vino')), /<img src=x/);
  assert.equal(doc.querySelector('main img'), null);
});

test('cerca: un collegamento probabile non sembra certo', async () => {
  const doc = await disegnaVista('cerca');
  scrivi(doc, 'verd');
  const riga = doc.querySelector('a[href="#scheda/catalogo/8000000000102"]');
  assert.match(testoDi(riga), /Probabilmente Verdicchio dei Castelli di Jesi/);
  assert.equal(riga.querySelector('.goccia').classList.contains('t-bianco'), false);
});

test('cerca: più di 20 risultati, dice quanti ne restano', async () => {
  const dati = datiProva((g) => {
    g.catalogo = Array.from({ length: 25 }, (_, i) => ({ ...g.catalogo[4], codice: String(8000000000200 + i), nome: `Rosso ${i}` }));
  });
  const doc = await disegnaVista('cerca', [], { dati });
  scrivi(doc, 'rosso');
  assert.equal(doc.querySelectorAll('a.vino').length, 20);
  assert.match(testoDi(doc.body), /E altri 5/);
});

test('cerca: il testo sta nell’indirizzo, così Indietro lo ritrova', async () => {
  const doc = await disegnaVista('cerca', ['pecorino']);
  assert.equal(doc.querySelector('input').value, 'pecorino');
  assert.ok(doc.querySelector('a.vino'));
  scrivi(doc, 'chianti');
  doc.querySelector('a.vino').click();
  assert.equal(rottaPrecedente(), '#cerca/chianti');
});
// jsdom segue il link in un secondo momento: qui l'indirizzo è ancora quello della ricerca.
const rottaPrecedente = () => location.hash;

test('cerca: un codice a barre si cerca come se fosse scansionato', async () => {
  const doc = await disegnaVista('cerca');
  scrivi(doc, '8 000000 000101');
  assert.deepEqual(hrefs(doc, 'a.vino'), ['#scheda/catalogo/8000000000101']);
  assert.match(testoDi(doc.querySelector('[role="status"]')), /^1 risultato$/);
  scrivi(doc, '4012345678901');
  assert.doesNotMatch(testoDi(doc.body), /Nessun risultato|meno lettere/);
  assert.deepEqual(hrefs(doc, 'main a.tasto'), ['#scheda/catalogo/4012345678901'], 'la scheda lo chiede al catalogo online');
  scrivi(doc, '4012345678902');
  assert.match(testoDi(doc.body), /controlla le cifre/i);
  assert.equal(doc.querySelector('main a.tasto'), null);
});

test('cerca: il codice che nessuno conosce segue solo chi un codice non ce l’ha, e resta tornando indietro', async () => {
  const codice = '4012345678901';
  const vini = [vinoProva('a-mano', { nome: 'Pecorino di zio' }), vinoProva('8000000000106', { codice: '8000000000106', nome: 'Pecorino due' })];
  const doc = await disegnaVista('cerca', [], { ...casaFinta({ vini }), codice });
  scrivi(doc, 'pecorino');
  assert.deepEqual(hrefs(doc, 'a.vino').sort(), ['#scheda/casa/8000000000106', `#scheda/casa/a-mano?codice=${codice}`, '#scheda/catalogo/8000000000101', `#scheda/vit/pecorino?codice=${codice}`]);
  doc.querySelector('a.vino').click();
  assert.equal(rottaPrecedente(), `#cerca/pecorino?codice=${codice}`);
});
