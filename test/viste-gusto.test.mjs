import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, casaFinta, disegnaVista, finche, tasto, testoDi, vinoProva } from './aiuti-dom.mjs';
import { casaConVoti } from './aiuti-casa.mjs';
import { PERSONE } from './aiuti-gusto.mjs';
import { frasiGusto, preferiti, scoperte } from '../js/gusto.js';
import { gustiCasa } from '../js/gusti-casa.js';

const vista = (opzioni) => disegnaVista('gusto', [], opzioni);
const sezione = (doc, titolo) => [...doc.querySelectorAll('main section')].find((s) => testoDi(s.querySelector('h2') ?? s) === titolo);
const hrefs = (nodo) => [...nodo.querySelectorAll('a.vino')].map((a) => a.getAttribute('href'));
// Due bottiglie in più: senza, di ogni zona e di ogni uva ce n'è una sola.
const IN_PIU = [vinoProva('lacrima-2', { nome: 'Lacrima', den: { id: 'lacrima-di-morro-d-alba', sicurezza: 'certo' }, tipologia: 'rosso' }),
  vinoProva('corvina-2', { nome: 'Corvina', vit: { id: 'corvina', sicurezza: 'certo' }, tipologia: 'rosso' })];
const mia = () => casaConVoti({ io: { ...PERSONE.leggeri, ...PERSONE.freschi }, lei: PERSONE.potenti, vini: IN_PIU, assaggi: IN_PIU.map((v) => assaggioProva(v.id)) });

test('il mio gusto: ogni frase coi vini che la provano, che portano alla scheda', async () => {
  const c = mia();
  const { vociIo } = gustiCasa(c);
  const frasi = frasiGusto(vociIo);
  assert.ok(frasi.length >= 2);
  const doc = await vista(c);
  assert.equal(testoDi(doc.querySelector('h1')), 'Il mio gusto');
  const righe = [...sezione(doc, 'Cosa ti piace').querySelectorAll('.frase')];
  assert.deepEqual(righe.map((r) => testoDi(r.querySelector('.detta'))), frasi.map((f) => f.testo));
  for (const [i, f] of frasi.entries()) {
    const vini = [...f.piaciuti, ...f.nonPiaciuti];
    assert.deepEqual(hrefs(righe[i]), vini.map((v) => `#scheda/casa/${encodeURIComponent(v.id)}`));
    assert.match(testoDi(righe[i].querySelector('summary')), new RegExp(`^Lo dicono ${vini.length} `));
    assert.match(testoDi(righe[i].querySelector('a.vino')), /Lo adoro|Mi piace/);
  }
  assert.doesNotMatch(testoDi(doc.body), /%|Dora/, 'è solo il mio');
  assert.doesNotMatch(testoDi(doc.body), /Serv(e|ono) ancora/);
});

test('il mio gusto: le zone e le uve preferite, e quante cose si sono scoperte', async () => {
  const c = mia();
  const { vociIo } = gustiCasa(c);
  const doc = await vista(c);
  const { denominazioni, vitigni } = preferiti(vociIo);
  assert.deepEqual([denominazioni.map((d) => d.id), vitigni.map((v) => v.id)], [['lacrima-di-morro-d-alba'], ['corvina']]);
  assert.deepEqual(hrefs(sezione(doc, 'Le tue preferite')), [...denominazioni.map((d) => `#scheda/den/${d.id}`), ...vitigni.map((v) => `#scheda/vit/${v.id}`)]);
  assert.match(testoDi(sezione(doc, 'Le tue preferite')), new RegExp(`Denominazioni ${denominazioni[0].nome}.*Vitigni ${vitigni[0].nome}`));
  const s = scoperte(vociIo);
  assert.match(testoDi(sezione(doc, 'Le tue scoperte')), new RegExp(`Vini ${vociIo.length} Denominazioni ${s.denominazioni} Regioni ${s.regioni} Vitigni ${s.vitigni}$`));
});

test('il mio gusto: con pochi assaggi quanti ne mancano, e quello che già si sa', async () => {
  const pochi = { 'vit:pinot-nero': 'adoro', 'vit:nebbiolo': 'no' };
  const doc = await vista(casaConVoti({ io: pochi }));
  const manca = sezione(doc, 'Ancora pochi assaggi');
  assert.match(testoDi(manca), /Servono ancora 3 assaggi, e in tutto almeno 3 dello stesso tipo\. Poi ti dico cosa ti piace\./);
  assert.ok(tasto(manca, /Scansiona/));
  assert.equal(sezione(doc, 'Cosa ti piace'), undefined);
  assert.equal(sezione(doc, 'Le tue preferite'), undefined, 'con un vino solo non è una preferenza');
  assert.ok(sezione(doc, 'Le tue scoperte'));
  // Tre rossi simili bastano già per una frase.
  const tre = { 'vit:nebbiolo': 'adoro', 'den:barolo:rosso': 'adoro', 'vit:aglianico': 'mi-piace' };
  const gia = await vista(casaConVoti({ io: tre }));
  assert.match(testoDi(sezione(gia, 'Ancora pochi assaggi')), /Servono ancora 2 assaggi\./);
  assert.ok(sezione(gia, 'Cosa ti piace'));
});

test('il mio gusto: tanti assaggi ma nessuna preferenza chiara', async () => {
  const vini = ['a', 'b', 'c', 'd', 'e'].map((id) => vinoProva(id, { tipologia: 'rosso' }));
  const doc = await vista(casaFinta({ vini, assaggi: vini.map((v) => assaggioProva(v.id)) }));
  assert.match(testoDi(sezione(doc, 'Cosa ti piace')), /Dai tuoi voti non esce ancora una preferenza chiara/);
  assert.equal(sezione(doc, 'Ancora pochi assaggi'), undefined);
  assert.equal(sezione(doc, 'Le tue preferite'), undefined, 'mai un riquadro col solo titolo');
});

test('il mio gusto: nessun assaggio, e chi non è nella casa', async () => {
  const doc = await vista(casaConVoti({ lei: PERSONE.potenti }));
  assert.match(testoDi(doc.body), /Ancora nessun assaggio\. .*5 vini, almeno 3 dello stesso tipo/);
  assert.ok(tasto(doc, /Scansiona/));
  assert.equal(doc.querySelectorAll('.riquadro').length, 0);
  const fuori = await vista({ accesso: { stato: 'pronto' } });
  assert.equal(testoDi(fuori.querySelector('h1')), 'Il mio gusto');
  assert.match(testoDi(fuori.body), /Entra per vedere cosa ti piace\./);
  assert.doesNotMatch(testoDi(fuori.body), /lista/);
  assert.ok(tasto(fuori, /^Accedi$/));
});

test('il mio gusto: i vini aperti restano aperti tornando indietro', async () => {
  const doc = await appFinta('#gusto', mia());
  await finche(() => doc.querySelector('.frase details'));
  const aperto = () => doc.querySelector('.frase details').open;
  assert.equal(aperto(), false);
  doc.querySelector('.frase details').open = true;
  await finche(() => history.state?.aperti);
  doc.querySelector('.frase a.vino').click();
  await finche(() => doc.querySelector('.etichetta'));
  doc.querySelector('a.indietro').click();
  await finche(() => doc.querySelector('.frase'));
  assert.equal(aperto(), true);
});
