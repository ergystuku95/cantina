import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, disegnaVista, finche, tasto, testoDi, vinoProva } from './aiuti-dom.mjs';
import { casaConVoti } from './aiuti-casa.mjs';
import { PERSONE } from './aiuti-gusto.mjs';
import { candidati } from '../js/gusto.js';
import { dimentica } from '../js/viste/stasera.js';

const vista = (opzioni) => { dimentica(); return disegnaVista('stasera', [], opzioni); };
const COMUNI = { 'vit:barbera': 'adoro', 'vit:montepulciano': 'mi-piace' };
const tanti = (altro) => casaConVoti({
  io: { ...PERSONE.leggeri, ...PERSONE.freschi, ...COMUNI }, lei: { ...PERSONE.potenti, ...PERSONE.morbidi, ...COMUNI }, inCasa: { 'vit:barbera': 2, 'vit:fiano': 1 }, ...altro,
});
const scelto = (doc) => [...doc.querySelectorAll('[aria-pressed="true"]')].map(testoDi);
const tocca = (doc, ...quali) => { for (const q of quali) tasto(doc, new RegExp(`^${q}$`)).click(); };
const idee = (doc) => [...doc.querySelectorAll('.proposta')];
const idea = (doc, nome) => idee(doc).find((s) => testoDi(s.querySelector('.tipo')) === nome);

test('stasera: all’inizio insieme e "Scegli tu"; le idee arrivano quando ci sono cibo e spesa', async () => {
  const doc = await vista(tanti());
  assert.deepEqual(scelto(doc), ['Insieme', 'Scegli tu']);
  assert.equal(idee(doc).length, 0);
  assert.match(testoDi(doc.querySelector('.idee')), /Scegli cosa mangiate e quanto spendere/);
  const pizza = tasto(doc, /^Pizza$/);
  pizza.focus();
  pizza.click();
  assert.equal(idee(doc).length, 0);
  assert.match(testoDi(doc.querySelector('.idee')), /Manca solo quanto spendere/);
  assert.equal(doc.activeElement, pizza, 'il tasto toccato resta lo stesso');
  tocca(doc, 'Fino a 10 €');
  assert.deepEqual(idee(doc).map((s) => testoDi(s.querySelector('.tipo'))), ['In casa', 'Un vino sicuro', 'Uno da esplorare']);
  assert.deepEqual(scelto(doc), ['Insieme', 'Scegli tu', 'Pizza', 'Fino a 10 €']);
  assert.match(testoDi(doc.querySelector('.idee h2')), /^(Tre idee|Due idee|Un’idea) per voi$/);
});

test('stasera: le prime idee si portano sullo schermo, le altre volte la pagina sta ferma', async () => {
  const doc = await vista(tanti());
  const visti = [];
  doc.defaultView.Element.prototype.scrollIntoView = function () { visti.push(testoDi(this)); };
  try {
    tocca(doc, 'Carne rossa');
    assert.deepEqual(visti, []);
    tocca(doc, 'Fino a 10 €');
    assert.deepEqual(visti, [testoDi(doc.querySelector('.idee h2'))]);
    tocca(doc, 'Pizza', 'Per me', 'Rosso');
    assert.equal(visti.length, 1);
  } finally { delete doc.defaultView.Element.prototype.scrollIntoView; }
});

test('stasera: ogni idea ha il perché e la sua scheda; quella nuova anche prezzo e dove', async () => {
  const doc = await vista(tanti());
  tocca(doc, 'Carne rossa', 'Fino a 10 €');
  const [inCasa, , esplora] = idee(doc);
  assert.match(testoDi(inCasa), /Barbera.*2 bottiglie.*Tu: Lo adoro Dora: Lo adoro.*Va bene con la carne rossa\./);
  assert.equal(tasto(inCasa, /Apri la scheda/).getAttribute('href'), `#scheda/casa/${encodeURIComponent('vit:barbera')}`);
  assert.match(testoDi(esplora), /mai assaggiat[oa].*Tu: .+ Dora: .+\d+(–\d+)? € (al supermercato|in enoteca).*Va bene con la carne rossa\./);
  assert.match(tasto(esplora, /Apri la scheda/).getAttribute('href'), /^#scheda\/(den|vit)\//);
  const sicuro = idea(doc, 'Un vino sicuro');
  assert.match(testoDi(sicuro), /Montepulciano.*da comprare.*Va bene con la carne rossa\./);
  for (const s of idee(doc)) assert.match(tasto(s, /Apri la scheda/).getAttribute('aria-label'), /^Apri la scheda di .+/);
});

test('stasera: per me, le domande e le risposte sono per uno solo', async () => {
  const doc = await vista(tanti());
  tocca(doc, 'Per me', 'Carne rossa', 'Fino a 10 €');
  assert.match(testoDi(doc.querySelector('main')), /Cosa mangi\?/);
  assert.match(testoDi(doc.querySelector('.idee h2')), / per te$/);
  assert.doesNotMatch(testoDi(doc.querySelector('.idee')), /Dora/);
  const solo = await vista(tanti({ membri: ['io'] }));
  assert.deepEqual(scelto(solo), ['Scegli tu']);
  assert.doesNotMatch(testoDi(solo.querySelector('main')), /Per chi\?|Insieme/, 'da soli non si chiede');
});

test('stasera: "Vale solo se è davvero" solo quando quel profilo serve a qualcosa', async () => {
  const forse = (altro = {}) => vinoProva('p', { nome: 'Pigiato', tipologia: 'rosso', vit: { id: 'barbera', sicurezza: 'probabile' }, inCasa: 1, ...altro });
  const votato = [assaggioProva('p', { voto: 'adoro' }), assaggioProva('p', { autore: 'lei', voto: 'adoro' })];
  const avviso = async (casa, nome, ...scelte) => {
    const doc = await vista(casaConVoti({ io: { ...PERSONE.leggeri, ...PERSONE.freschi }, lei: { ...PERSONE.potenti, ...PERSONE.morbidi }, ...casa }));
    tocca(doc, ...scelte);
    const x = idea(doc, nome);
    assert.match(testoDi(x), /Pigiato/);
    return x.querySelector('.avviso') && testoDi(x.querySelector('.avviso'));
  };
  const VALE = 'Vale solo se è davvero Barbera.';
  assert.equal(await avviso({ vini: [forse()], assaggi: votato }, 'In casa', 'Niente', 'Fino a 10 €'), null, 'sono due voti');
  assert.equal(await avviso({ vini: [forse()], assaggi: votato }, 'In casa', 'Pizza', 'Fino a 10 €'), VALE, 'il cibo lo dice il profilo');
  assert.equal(await avviso({ vini: [forse({ inCasa: 0 })], assaggi: votato }, 'Un vino sicuro', 'Niente', 'Fino a 10 €'), VALE, 'il prezzo è quello del profilo');
  assert.equal(await avviso({ vini: [forse({ inCasa: 0, prezzo: 8 })], assaggi: votato }, 'Un vino sicuro', 'Niente', 'Fino a 10 €'), null, 'il prezzo è quello pagato');
  assert.equal(await avviso({ vini: [forse()], assaggi: votato.slice(0, 1) }, 'In casa', 'Niente', 'Fino a 10 €'), VALE, 'per Dora è un calcolo');
  // Non si sa nemmeno di che tipo è: nessun giudizio, niente da avvisare.
  const boh = vinoProva('p', { nome: 'Pigiato', den: { id: 'terre-di-chieti', sicurezza: 'probabile' }, inCasa: 1 });
  assert.equal(await avviso({ vini: [boh] }, 'In casa', 'Niente', 'Fino a 10 €'), null);
});

test('stasera, per me: un’uva che ha assaggiato solo l’altra persona è nuova per te, non "mai assaggiata"', async () => {
  const scelte = ['Per me', 'Rosso', 'Niente', 'Fino a 10 €'];
  const io = PERSONE.leggeri;
  const meta = async (c) => { const doc = await vista(c); tocca(doc, ...scelte); return testoDi(idea(doc, 'Uno da esplorare').querySelector('.formato')); };
  const nessuno = casaConVoti({ io });
  assert.match(await meta(nessuno), / · mai assaggiat[oa]$/);
  const doc = await vista(nessuno);
  tocca(doc, ...scelte);
  const nome = testoDi(idea(doc, 'Uno da esplorare').querySelector('.nome-vino'));
  const { tipo, id, tipologia } = candidati(nessuno.dati).find((c) => c.nome === nome);
  assert.match(await meta(casaConVoti({ io, lei: { [`${tipo}:${id}${tipo === 'den' ? `:${tipologia}` : ''}`]: 'no' } })), / · nuov[oa] per te$/);
});

test('stasera: quello che manca si dice, non sparisce', async () => {
  const doc = await vista(tanti({ inCasa: {} }));
  tocca(doc, 'Pizza', 'Fino a 10 €');
  const inCasa = idea(doc, 'In casa');
  assert.match(testoDi(inCasa), /In casa non avete bottiglie\./);
  assert.equal(inCasa.querySelector('a'), null);
  assert.match(testoDi(doc.querySelector('.idee h2')), /^(Due idee|Un’idea) per voi$/);
});

test('stasera: se non c’è proprio niente, cosa cambiare, e solo cambi che servono', async () => {
  const doc = await vista(tanti({ inCasa: {} }));
  tocca(doc, 'Dolce', 'Pizza', 'Oltre 20 €');
  assert.equal(idee(doc).length, 0);
  assert.match(testoDi(doc.querySelector('.idee')), /Con queste scelte non trovo niente/);
  const prova = [...doc.querySelectorAll('.idee button')];
  assert.ok(prova.length > 0);
  prova[0].click();
  assert.ok(idee(doc).length > 0, 'il cambio proposto porta a qualcosa');
  assert.ok(!doc.querySelector('.idee').contains(doc.activeElement) || doc.activeElement.tagName === 'H2');
});

test('stasera: le scelte restano ridisegnando e tornando indietro; chi esce non le lascia', async () => {
  dimentica();
  const c = tanti();
  const doc = await appFinta('#stasera', c);
  await finche(() => tasto(doc, /^Pizza$/));
  tocca(doc, 'Per me', 'Rosso', 'Pizza', '10–20 €');
  doc.altra('vit:fiano', (v) => { v.inCasa = 5; });
  const tutte = ['Per me', 'Rosso', 'Pizza', '10–20 €'];
  await finche(() => scelto(doc).join() === tutte.join());
  location.hash = '#home';
  await finche(() => doc.querySelector('.scansiona'));
  history.back();
  await finche(() => tasto(doc, /^Pizza$/));
  assert.deepEqual(scelto(doc), tutte);
  assert.equal(idee(doc).length, 3);
  // Esce: chi entra dopo ricomincia.
  doc.esci();
  await finche(() => tasto(doc, /^Accedi$/));
  doc.entra();
  await finche(() => tasto(doc, /^Pizza$/));
  assert.deepEqual(scelto(doc), ['Insieme', 'Scegli tu']);
});

test('stasera: se l’altra persona non c’è più, "Insieme" non resta', async () => {
  const c = tanti();
  const doc = await vista(c);
  assert.deepEqual(scelto(doc), ['Insieme', 'Scegli tu']);
  c.casa.membri.pop();
  await doc.ridisegna();
  tocca(doc, 'Carne rossa', 'Fino a 10 €');
  assert.match(testoDi(doc.querySelector('.idee h2')), / per te$/);
});

test('stasera: chi non è nella casa', async () => {
  const doc = await vista({ accesso: { stato: 'pronto' } });
  assert.equal(testoDi(doc.querySelector('h1')), 'Stasera');
  assert.ok(tasto(doc, /^Accedi$/));
  assert.match(testoDi(doc.body), /Entra per avere tre idee per stasera\./);
  assert.doesNotMatch(testoDi(doc.body), /lista/);
});
