import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disegnaVista, datiProva, testoDi } from './aiuti-dom.mjs';

const hrefs = (doc, sel) => [...doc.querySelectorAll(sel)].map((a) => a.getAttribute('href'));

test('home: tasti delle bozze, senza utente né vini da votare', async () => {
  const doc = await disegnaVista('home', [], { dati: null });
  assert.equal(testoDi(doc.querySelector('h1')), 'Cantina');
  assert.deepEqual(hrefs(doc, 'main a'), ['#scansiona', '#stasera', '#insieme', '#lista', '#gusto', '#cerca', '#impara', '#info']);
  assert.doesNotMatch(testoDi(doc.body), /Da votare/);
  assert.equal(doc.querySelector('.persona'), null);
});

test('home: con un utente il cerchio, con vini da votare la sezione', async () => {
  const daVotare = [{ id: 'a b', nome: '<i>Rosso</i>', produttore: 'Zio', tipologia: 'rosso' }, { id: 'c', nome: 'Bianco', produttore: null, tipologia: null }];
  const doc = await disegnaVista('home', [], { utente: { uid: 'x', email: 'anna@example.com' }, accesso: { stato: 'pronto' }, daVotare });
  assert.equal(testoDi(doc.querySelector('a.persona[href="#accesso"]')), 'A');
  assert.doesNotMatch(testoDi(doc.body), /Accedi|example/);
  assert.equal(testoDi(doc.querySelector('.conteggio')), '2');
  assert.deepEqual(hrefs(doc, 'a.vino'), ['#assaggio/a%20b', '#assaggio/c']);
  assert.match(testoDi(doc.querySelector('a.vino')), /<i>Rosso<\/i>/);
  const conNome = await disegnaVista('home', [], { utente: { uid: 'x', email: 'anna@example.com' }, casa: { id: 'c', membri: ['x'], nomi: { x: 'élia' } } });
  assert.equal(testoDi(conNome.querySelector('a.persona')), 'É');
  const senzaNome = await disegnaVista('home', [], { utente: { uid: 'x' } });
  assert.ok(senzaNome.querySelector('a.persona svg'));
});

test('home: "Accedi" solo quando si sa che non c’è nessuno', async () => {
  const con = async (accesso) => hrefs(await disegnaVista('home', [], { accesso }), 'main a').includes('#accesso');
  assert.equal(await con(null), false, 'senza progetto Firebase');
  assert.equal(await con({ stato: 'in-arrivo' }), false, 'comparirebbe per un attimo anche a chi è già entrato');
  assert.equal(await con({ stato: 'pronto' }), true);
  assert.equal(await con({ stato: 'guasto' }), true);
});

test('viste non ancora fatte: lo dicono e si torna indietro', async () => {
  for (const v of ['assaggio', 'gusto', 'insieme', 'stasera', 'impara', 'info']) {
    const doc = await disegnaVista(v, [], { dati: null });
    assert.match(testoDi(doc.body), /Questa parte arriva presto\./, v);
    assert.ok(doc.querySelector('h1'), v);
    assert.match(testoDi(doc.querySelector('a.indietro')), /Indietro/, v);
  }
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
