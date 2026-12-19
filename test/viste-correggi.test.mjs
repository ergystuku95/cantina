import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, casaFinta, disegnaVista, finche, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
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

test('correggere la zona non cancella l’uva che intanto ha scelto l’altra persona', async () => {
  const c = casaFinta({ vini: [vinoProva(VERDICCHIO, { codice: VERDICCHIO, nome: 'Riserva' })] });
  const doc = await appFinta(`#correggi/casa/${VERDICCHIO}/den`, c);
  await finche(() => doc.querySelector('input[type="search"]'));
  const vit = { id: 'pecorino', sicurezza: 'certo', manuale: true };
  doc.altra(VERDICCHIO, (v) => { v.vit = vit; });
  scrivi(doc, 'chianti');
  tasto(doc.querySelector('.elenco'), /Chianti/).click();
  await finche(() => c.scritto.length);
  assert.deepEqual([c.vini[0].den.id, c.vini[0].vit], ['chianti', vit]);
  assert.ok(!('vit' in c.scritto[0][3]), 'si scrive solo quello che cambia');
});

test('"Non lo so" vale per la zona che si vedeva, non per quella che intanto ha scelto l’altra persona', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Riserva', den: { id: 'chianti', sicurezza: 'probabile' } })] });
  const doc = await appFinta('#correggi/casa/x/den', c);
  await finche(() => tasto(doc, /Non lo so/));
  const den = { id: 'prosecco', sicurezza: 'certo', manuale: true };
  doc.altra('x', (v) => { v.den = den; });
  tasto(doc, /Non lo so/).click();
  await finche(() => !/Qual è la zona/.test(testoDi(doc.querySelector('h1'))));
  assert.deepEqual(c.vini[0].den, den);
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

test('scritto a mano e poi, in negozio, riconosciuto dall’etichetta: è lo stesso vino, e prende il codice', async () => {
  const den = { id: 'chianti', sicurezza: 'certo', manuale: true };
  const mano = (altro) => vinoProva('x', { nome: 'Chianti', produttore: 'Zio', den, ...altro });
  const dallEtichetta = async (vini, intanto = () => {}) => {
    const c = casaFinta({ vini });
    tieniEtichetta({ file: null, codice: '4006381333931' });
    const doc = await appFinta('#nuovo/etichetta/den/chianti', c);
    await finche(() => campo(doc, 'produttore'));
    campo(doc, 'produttore').value = 'zio';
    intanto(doc);
    await invia(doc);
    await finche(() => location.hash.startsWith('#scheda/'));
    return c;
  };
  // Intanto l'altra persona l'ha messo in lista: ci resta.
  const c = await dallEtichetta([mano()], (doc) => doc.altra('x', (v) => { v.stato = 'in-lista'; }));
  assert.deepEqual(c.vini.map((v) => [v.id, v.codice, v.stato]), [['x', '4006381333931', 'in-lista']]);
  assert.equal(location.hash, '#scheda/casa/x');
  const altro = await dallEtichetta([mano({ codice: '8001234567890' })]);
  assert.deepEqual(altro.vini.map((v) => v.codice), ['8001234567890', '4006381333931'], 'con un altro codice è un’altra bottiglia');
  const due = await dallEtichetta([mano({ codice: '8001234567890' }), { ...mano(), id: 'y' }]);
  assert.deepEqual(due.vini.map((v) => [v.id, v.codice]), [['x', '8001234567890'], ['y', '4006381333931']]);
});

// ── Cerca ──

test('Cerca trova i vini della casa, in cima', async () => {
  const doc = await disegnaVista('cerca', [], casaFinta({ vini: [vinoProva(CODICE_PECORINO, { codice: CODICE_PECORINO, nome: 'Il nostro bianco', produttore: '<b>Zio</b>' })] }));
  scrivi(doc, 'pecorino');
  assert.equal(testoDi(doc.querySelector('.sezione h2')), 'I nostri vini');
  assert.deepEqual([...doc.querySelectorAll('a.vino')].map((a) => a.getAttribute('href')), [`#scheda/casa/${CODICE_PECORINO}`, '#scheda/vit/pecorino']);
  assert.equal(doc.querySelector('.vino b'), null);
});

// ── Il codice scansionato ──
const SCANSIONATO = '4011112222330';
const chianti = { id: 'chianti', sicurezza: 'certo', manuale: true };
const righe = (doc) => [...doc.querySelectorAll('a.vino')];

test('dal codice sconosciuto alla lista passando da Cerca: il vino prende il codice; tornando a cercare altro, no', async () => {
  const c = casaFinta();
  const doc = await appFinta(`#cerca?codice=${SCANSIONATO}`, c);
  await finche(() => doc.querySelector('input[type="search"]'));
  scrivi(doc, 'terre di chieti');
  righe(doc).find((a) => /den/.test(a.getAttribute('href'))).click();
  await finche(() => tasto(doc, /^Rosso$/));
  tasto(doc, /^Rosso$/).click(); // cambiare tipologia non lo perde
  await finche(() => tasto(doc, /Aggiungi alla lista/) && /rosso/.test(location.hash));
  tasto(doc, /Aggiungi alla lista/).click();
  await finche(() => campo(doc, 'produttore'));
  assert.match(testoDi(doc.querySelector('form')), /Lo colleghiamo al codice che hai scansionato\./);
  await invia(doc);
  await finche(() => location.hash.startsWith('#scheda/casa'));
  assert.deepEqual(c.vini.map((v) => [v.id, v.codice, v.stato, v.tipologia]), [[SCANSIONATO, SCANSIONATO, 'in-lista', 'rosso']]);
  assert.doesNotMatch(testoDi(doc.querySelector('.fonti')), /Open Food Facts/, 'il nome l’ha scritto chi ha la bottiglia');

  location.hash = '#home';
  await finche(() => doc.querySelector('.scansiona'));
  doc.querySelector('a.cerca').click();
  await finche(() => doc.querySelector('input[type="search"]'));
  scrivi(doc, 'chianti');
  righe(doc).find((a) => /den/.test(a.getAttribute('href'))).click();
  await finche(() => tasto(doc, /Aggiungi alla lista/));
  assert.equal(tasto(doc, /Aggiungi alla lista/).getAttribute('href'), '#nuovo/scheda/den/chianti');
});

test('il codice di un altro vino della casa non si ruba, e non si dice che si collega', async () => {
  const c = casaFinta({ vini: [vinoProva('altro', { codice: SCANSIONATO, nome: 'Pecorino di zio', produttore: 'Zio' })] });
  const doc = await disegnaVista('nuovo', ['scheda', 'den', 'chianti'], { ...c, codice: SCANSIONATO });
  assert.doesNotMatch(testoDi(doc.body), /Lo colleghiamo/);
  campo(doc, 'produttore').value = 'Zio';
  await invia(doc);
  assert.deepEqual(c.vini.map((v) => [v.nome, v.codice]), [['Pecorino di zio', SCANSIONATO], ['Chianti', null]]);
});

test('la stessa bottiglia, scritta a mano senza codice: lo prende, e torna in lista', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', produttore: 'Zio', stato: 'comprato', inCasa: 1, den: chianti })] });
  const doc = await disegnaVista('nuovo', ['scheda', 'den', 'chianti'], { ...c, codice: SCANSIONATO });
  campo(doc, 'produttore').value = 'Zio';
  await invia(doc);
  assert.deepEqual(c.vini.map((v) => [v.id, v.codice, v.stato, v.inCasa]), [['x', SCANSIONATO, 'in-lista', 1]]);
});

test('"Salta" non perde il codice dell’etichetta letta', async () => {
  tieniEtichetta({ file: null, codice: SCANSIONATO });
  const andati = [];
  const doc = await disegnaVista('nuovo', ['etichetta', 'den', 'chianti'], { ...casaFinta(), vai: (...x) => andati.push(x) });
  assert.match(testoDi(doc.querySelector('form')), /Lo colleghiamo al codice che hai scansionato\./);
  tasto(doc, /^Salta$/).click();
  assert.equal(andati[0][0], `#scheda/den/chianti?codice=${SCANSIONATO}`);
  tieniEtichetta(null);
});

test('uno dei nostri vini, senza codice, trovato cercando: si collega con un tocco', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', produttore: 'Zio', stato: 'comprato', inCasa: 2, den: chianti })] });
  const doc = await appFinta(`#scheda/casa/x?codice=${SCANSIONATO}`, c);
  await finche(() => tasto(doc, /Sì, collegalo/));
  assert.match(testoDi(doc.body), /Il codice che hai scansionato è di questo vino\?/);
  tasto(doc, /Sì, collegalo/).click();
  await finche(() => !tasto(doc, /Sì, collegalo/));
  assert.deepEqual(c.vini.map((v) => [v.id, v.codice, v.nome, v.stato, v.inCasa]), [['x', SCANSIONATO, 'Chianti', 'comprato', 2]]);
  const suo = [vinoProva('x', { nome: 'Chianti' }), vinoProva('y', { codice: SCANSIONATO })];
  for (const [id, codice] of [['x', SCANSIONATO], ['y', '8001234567890'], ['x', undefined]]) {
    const altro = await disegnaVista('scheda', ['casa', id], { ...casaFinta({ vini: suo }), codice });
    assert.equal(tasto(altro, /Sì, collegalo/), undefined, `${id} ${codice}`);
  }
});
