import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casaFinta, disegnaVista, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { tieniEtichetta, etichettaTenuta } from '../js/etichetta-letta.js';

const VERDICCHIO = '8000000000102';
const scrivi = (doc, testo) => {
  const campo = doc.querySelector('input[type="search"]');
  campo.value = testo;
  campo.dispatchEvent(new window.Event('input', { bubbles: true }));
};
const zitta = async (fai) => { const vera = console.error; console.error = () => {}; try { await fai(); await passa(); } finally { console.error = vera; } };

// ── "Non è questo" ──

test('"Non è questo": solo denominazioni e vitigni; la scelta si salva a mano', async () => {
  let tornato = 0;
  const c = casaFinta();
  const doc = await disegnaVista('correggi', ['catalogo', VERDICCHIO, 'den'], { ...c, indietro: () => { tornato++; } });
  assert.match(testoDi(doc.querySelector('main')), /Verdicchio dei Castelli di Jesi/, 'cosa si sta correggendo');
  scrivi(doc, 'pecorino');
  assert.deepEqual([...doc.querySelectorAll('.sezione h2')].map(testoDi), ['Vitigni'], 'i vini no');
  scrivi(doc, 'chianti');
  const riga = tasto(doc.querySelector('.elenco'), /Chianti/);
  assert.equal(riga.tagName, 'BUTTON');
  riga.click();
  await passa();
  assert.equal(c.scritto.length, 1);
  assert.deepEqual([c.vini[0].id, c.vini[0].stato, c.vini[0].den], [VERDICCHIO, 'visto', { id: 'chianti', sicurezza: 'certo', manuale: true }]);
  assert.equal(tornato, 1);
});

test('un vino già nella casa: cambia quello, e lo stato resta', async () => {
  const c = casaFinta({ vini: [vinoProva(VERDICCHIO, { codice: VERDICCHIO, stato: 'comprato', inCasa: 1, den: { id: 'chianti', sicurezza: 'certo', manuale: true } })] });
  const doc = await disegnaVista('correggi', ['catalogo', VERDICCHIO, 'den'], c);
  tasto(doc, /Non lo so/).click();
  await passa();
  assert.equal(c.scritto[0][0], 'aggiornaVino');
  assert.deepEqual([c.vini[0].den, c.vini[0].stato, c.vini[0].inCasa], [{ id: null, manuale: true }, 'comprato', 1]);
});

test('senza niente da rifiutare non c’è "Non lo so"', async () => {
  const doc = await disegnaVista('correggi', ['casa', 'x'], casaFinta({ vini: [vinoProva('x')] }));
  assert.equal(tasto(doc, /Non lo so/), undefined);
});

test('un tocco solo; se non si salva lo dice e si resta', async () => {
  let prove = 0;
  let tornato = 0;
  const c = casaFinta({ cambia: { salvaVino: async () => { prove++; await passa(1); throw Object.assign(new Error('x'), { code: 'x' }); } } });
  const doc = await disegnaVista('correggi', ['catalogo', VERDICCHIO, 'den'], { ...c, indietro: () => { tornato++; } });
  scrivi(doc, 'chianti');
  await zitta(() => { tasto(doc.querySelector('.elenco'), /Chianti/).click(); tasto(doc, /Non lo so/).click(); });
  assert.deepEqual([prove, tornato], [1, 0]);
  assert.match(testoDi(doc.querySelector('[role="alert"]')), /Non sono riuscito a salvare/);
});

test('correggi e nuovo: senza casa rimandano all’accesso; un vino che non c’è lo dicono', async () => {
  for (const [vista, ...p] of [['correggi', 'catalogo', VERDICCHIO, 'den'], ['nuovo', 'scheda', 'den', 'chianti']]) {
    const doc = await disegnaVista(vista, p, { accesso: { stato: 'pronto' } });
    assert.ok(doc.querySelector('a.tasto[href="#accesso"]'), vista);
    assert.equal(doc.querySelector('input'), null);
  }
  assert.match(testoDi((await disegnaVista('correggi', ['casa', 'boh', 'den'], casaFinta())).body), /Non trovo questo vino/);
  assert.match(testoDi((await disegnaVista('nuovo', ['scheda', 'den', 'boh'], casaFinta())).body), /Non trovo/);
});

// ── Un vino nuovo ──

const invia = async (doc) => { doc.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await passa(); };
const campo = (doc, nome) => doc.querySelector(`input[name="${nome}"]`);
const MINI = 'data:image/jpeg;base64,AAAA';

test('dall’etichetta: nome già scritto, la foto diventa la miniatura, il codice resta col vino', async () => {
  const andati = [];
  const c = casaFinta();
  const foto = { name: 'foto.jpg' };
  tieniEtichetta({ file: foto, codice: '4006381333931' });
  const ridotte = [];
  const doc = await disegnaVista('nuovo', ['etichetta', 'den', 'chianti'], { ...c, vai: (...x) => andati.push(x), strumenti: { riduciMiniatura: async (f) => { ridotte.push(f); return MINI; } } });
  assert.equal(campo(doc, 'nome').value, 'Chianti');
  await passa();
  assert.equal(doc.querySelector('.foto img').getAttribute('src'), MINI);
  campo(doc, 'produttore').value = '  Zio ';
  await invia(doc);
  const [v] = c.vini;
  assert.deepEqual([v.id, v.nome, v.produttore, v.stato, v.miniatura, v.tipologia], ['4006381333931', 'Chianti', 'Zio', 'visto', MINI, 'rosso']);
  assert.deepEqual(v.den, { id: 'chianti', sicurezza: 'certo', manuale: true });
  assert.deepEqual(ridotte, [foto]);
  assert.deepEqual(andati, [['#scheda/casa/4006381333931', { sostituisci: true }]]);
  assert.equal(etichettaTenuta(), null, 'la foto è di quel vino e basta');
});

test('"Salta" apre la scheda della denominazione, come prima', async () => {
  const andati = [];
  const doc = await disegnaVista('nuovo', ['etichetta', 'vit', 'pecorino'], { ...casaFinta(), vai: (...x) => andati.push(x) });
  tasto(doc, /^Salta$/).click();
  assert.deepEqual(andati, [['#scheda/vit/pecorino', { sostituisci: true }]]);
});

test('dalla scheda: va in lista, senza la foto dell’ultima etichetta', async () => {
  tieniEtichetta({ file: {}, codice: '4006381333931' });
  const c = casaFinta();
  const doc = await disegnaVista('nuovo', ['scheda', 'den', 'terre-di-chieti', 'bianco'], { ...c, strumenti: { riduciMiniatura: () => assert.fail('non è la sua foto') } });
  assert.equal(tasto(doc, /Salta/), undefined);
  assert.ok(tasto(doc, /Aggiungi alla lista/));
  await invia(doc);
  assert.deepEqual([c.vini[0].stato, c.vini[0].tipologia, c.vini[0].codice, c.vini[0].miniatura], ['in-lista', 'bianco', null, null]);
  tieniEtichetta(null);
});

test('una foto che non si riduce non ferma il salvataggio; il nome serve', async () => {
  tieniEtichetta({ file: {}, codice: null });
  const c = casaFinta();
  await zitta(async () => {
    const doc = await disegnaVista('nuovo', ['etichetta', 'den', 'chianti'], { ...c, strumenti: { riduciMiniatura: async () => { throw new Error('troppo grande'); } } });
    campo(doc, 'nome').value = '  ';
    await invia(doc);
    assert.equal(c.vini.length, 0);
    assert.match(testoDi(doc.querySelector('[role="alert"]')), /Scrivi il nome/);
    campo(doc, 'nome').value = 'Chianti';
    await invia(doc);
  });
  assert.deepEqual([c.vini[0].nome, c.vini[0].miniatura], ['Chianti', null]);
  tieniEtichetta(null);
});

test('un salvataggio che fallisce si dice, e quello che si è scritto resta', async () => {
  const andati = [];
  const c = casaFinta({ cambia: { salvaVino: async () => { throw Object.assign(new Error('x'), { code: 'x' }); } } });
  const doc = await disegnaVista('nuovo', ['scheda', 'den', 'chianti'], { ...c, vai: (...x) => andati.push(x) });
  campo(doc, 'produttore').value = 'Zio';
  await zitta(() => invia(doc));
  assert.match(testoDi(doc.querySelector('[role="alert"]')), /Non sono riuscito a salvare/);
  assert.equal(campo(doc, 'produttore').value, 'Zio');
  assert.equal(tasto(doc, /Aggiungi alla lista/).disabled, false);
  assert.deepEqual(andati, []);
});

test('lo stesso vino salvato di nuovo, con lo stesso produttore, resta uno', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', produttore: 'Zio', stato: 'comprato', den: { id: 'chianti', sicurezza: 'certo', manuale: true } })] });
  const salva = async (produttore) => {
    const doc = await disegnaVista('nuovo', ['scheda', 'den', 'chianti'], c);
    campo(doc, 'produttore').value = produttore;
    await invia(doc);
  };
  await salva('ZIO');
  assert.equal(c.vini.length, 1);
  assert.equal(c.vini[0].stato, 'in-lista', 'lo si è chiesto adesso');
  await salva('');
  assert.equal(c.vini.length, 2, 'senza produttore non si può sapere');
});

// ── Cerca ──

test('Cerca trova i vini della casa, in cima', async () => {
  const doc = await disegnaVista('cerca', [], casaFinta({ vini: [vinoProva(CODICE_PECORINO, { codice: CODICE_PECORINO, nome: 'Il nostro bianco', produttore: '<b>Zio</b>' })] }));
  scrivi(doc, 'pecorino');
  assert.equal(testoDi(doc.querySelector('.sezione h2')), 'I nostri vini');
  assert.deepEqual([...doc.querySelectorAll('a.vino')].map((a) => a.getAttribute('href')), [`#scheda/casa/${CODICE_PECORINO}`, '#scheda/vit/pecorino']);
  assert.equal(doc.querySelector('.vino b'), null);
});
