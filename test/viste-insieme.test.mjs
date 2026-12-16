import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disegnaVista, tasto, testoDi } from './aiuti-dom.mjs';
import { casaConVoti } from './aiuti-casa.mjs';
import { PERSONE } from './aiuti-gusto.mjs';
import { candidati } from '../js/gusto.js';
import { gustiCasa } from '../js/gusti-casa.js';
import { daFarProvare, novitaComuni, sicuriComuni, somiglianze } from '../js/insieme.js';

const vista = (opzioni) => disegnaVista('insieme', [], opzioni);
const sezione = (doc, titolo) => [...doc.querySelectorAll('main section')].find((s) => s.querySelector('h2') && testoDi(s.querySelector('h2')) === titolo);
const righe = (nodo) => [...nodo.querySelectorAll('a.vino')];
const hrefs = (nodo) => righe(nodo).map((a) => a.getAttribute('href'));
const casa = (id) => `#scheda/casa/${encodeURIComponent(id)}`;
const COMUNI = { 'vit:barbera': 'adoro', 'vit:pecorino': 'mi-piace' };
const tanti = (altro) => casaConVoti({ io: { ...PERSONE.leggeri, ...PERSONE.freschi, ...COMUNI }, lei: { ...PERSONE.potenti, ...PERSONE.morbidi, ...COMUNI }, ...altro });

test('insieme, con pochi assaggi: quanti ne mancano, cosa conviene, e quelli già assaggiati insieme', async () => {
  const ctxPochi = casaConVoti({ io: { 'vit:pinot-nero': 'adoro', 'vit:fiano': 'mi-piace' }, lei: { 'vit:pinot-nero': 'no' } });
  const doc = await disegnaVista('insieme', [], ctxPochi);
  assert.match(testoDi(doc.body), /Vi mancano ancora 7 assaggi: 3 tuoi e 4 di Dora\. .*In tutto ne servono 5 a testa, e almeno 3 dello stesso tipo per tutti e due\./);
  assert.ok(tasto(doc, /Scansiona/));
  assert.deepEqual(hrefs(sezione(doc, 'Già assaggiati insieme')), [casa('vit:pinot-nero')]);
  assert.match(testoDi(sezione(doc, 'Già assaggiati insieme')), /Tu: Lo adoro Dora: Non mi piace/);
  assert.deepEqual([...doc.querySelectorAll('h2')].map(testoDi), ['Già assaggiati insieme'], 'il resto dopo');
});

test('insieme, con pochi assaggi: i casi di confine', async () => {
  const cinque = { 'vit:pinot-nero': 'adoro', 'vit:nebbiolo': 'no', 'vit:barbera': 'no', 'vit:dolcetto': 'mi-piace', 'vit:corvina': 'mi-piace' };
  const quattro = Object.fromEntries(Object.entries(cinque).slice(0, 4));
  assert.match(testoDi((await vista(casaConVoti({ io: cinque, lei: quattro }))).body), /Vi manca ancora 1 assaggio, di Dora\./);
  assert.match(testoDi((await vista(casaConVoti({ io: quattro, lei: cinque }))).body), /Vi manca ancora 1 assaggio, tuo\./);
  assert.match(testoDi((await vista(casaConVoti({ io: cinque, lei: { 'vit:barbera': 'no' }, nomi: {} }))).body), /Vi mancano ancora 4 assaggi, tutti dell’altra persona\./);
  const zero = testoDi((await vista(casaConVoti())).body);
  assert.match(zero, /Vi mancano ancora 10 assaggi: 5 tuoi e 5 di Dora\./);
  assert.doesNotMatch(zero, /rossi|Già assaggiati/);
  // Cinque rossi e cinque bianchi: i tre che mancano può farli uno qualsiasi dei due.
  const bianchi = ['ribolla-gialla', 'muller-thurgau', 'cortese', 'carricante', 'chardonnay'];
  const opposti = testoDi((await vista(casaConVoti({ io: cinque, lei: Object.fromEntries(bianchi.map((x) => [`vit:${x}`, 'adoro'])) }))).body);
  assert.match(opposti, /Vi mancano ancora 3 assaggi\. Poi/);
});

test('insieme, da soli: come aggiungere l’altra persona', async () => {
  const doc = await vista(casaConVoti({ io: PERSONE.leggeri, membri: ['io'] }));
  assert.match(testoDi(doc.body), /ci sei solo tu/);
  assert.equal(tasto(doc, /Aggiungi l’altra persona/).getAttribute('href'), '#info');
  assert.doesNotMatch(testoDi(doc.body), /mancano|Dora/);
  const fuori = await vista({ accesso: { stato: 'pronto' } });
  assert.ok(tasto(fuori, /^Accedi$/));
  assert.match(testoDi(fuori.body), /Entra per vedere i vini giusti per tutti e due\./);
});

test('insieme: i nostri sicuri e quelli da far provare, coi voti e il giudizio', async () => {
  const c = tanti();
  const { vociIo, vociAltro } = gustiCasa(c);
  const doc = await vista(c);
  assert.deepEqual([...doc.querySelectorAll('h2')].map(testoDi), ['I nostri sicuri', 'Da far provare', 'Novità per tutti e due', 'Dove vi somigliate e dove no']);
  const sicuri = sezione(doc, 'I nostri sicuri');
  assert.deepEqual(hrefs(sicuri), sicuriComuni(vociIo, vociAltro).map((v) => casa(v.id)));
  assert.match(testoDi(righe(sicuri)[0]), /Tu: Lo adoro Dora: Lo adoro/);
  const provare = sezione(doc, 'Da far provare');
  const [aLei, aMe] = [daFarProvare(vociIo, vociAltro), daFarProvare(vociAltro, vociIo)];
  assert.deepEqual([...provare.querySelectorAll('h3')].map(testoDi), [aLei.length && 'A Dora', aMe.length && 'A te'].filter(Boolean));
  assert.deepEqual(hrefs(provare), [...aLei.slice(0, 5), ...aMe.slice(0, 5)].map((x) => casa(x.vino.id)));
  assert.match(testoDi(righe(provare)[0]), /Tu: (Lo adoro|Mi piace) Dora: (Vicino|Da provare)/);
});

test('insieme: al massimo cinque novità, poi "Mostra altre"; i pallini hanno la loro parola', async () => {
  const c = tanti();
  const { vociIo, vociAltro } = gustiCasa(c);
  const tutte = novitaComuni(candidati(c.dati), vociIo, vociAltro);
  assert.ok(tutte.length > 10);
  const doc = await vista(c);
  const novita = () => sezione(doc, 'Novità per tutti e due');
  const verso = (x) => `#scheda/${x.tipo}/${x.id}${x.tipo === 'den' ? `/${x.tipologia}` : ''}`;
  assert.deepEqual(hrefs(novita()), tutte.slice(0, 5).map(verso));
  const PAROLA = { vicino: 'Vicino', 'da-provare': 'Da provare' };
  const { io, altro } = tutte[0].giudizi;
  assert.match(testoDi(righe(novita())[0]), new RegExp(`€ Tu: ${PAROLA[io.livello]} Dora: ${PAROLA[altro.livello]}$`));
  assert.equal(righe(novita())[0].querySelectorAll('.giudizio svg + .nascosto').length, 2);
  assert.match(testoDi(novita().querySelector('.legenda')), /^Vicino Da provare Lontano$/);
  tasto(novita(), /Mostra altre/).click();
  assert.deepEqual(hrefs(novita()), tutte.slice(0, 10).map(verso));
  await doc.ridisegna();
  assert.equal(righe(novita()).length, 10, 'restano aperte');
  while (tasto(novita(), /Mostra altre/)) tasto(novita(), /Mostra altre/).click();
  assert.equal(righe(novita()).length, tutte.length);
});

test('insieme: dove vi somigliate, a parole e coi segni sulla riga', async () => {
  const c = tanti();
  const { vociIo, vociAltro } = gustiCasa(c);
  const s = sezione(await vista(c), 'Dove vi somigliate e dove no');
  const attese = somiglianze(vociIo, vociAltro, 'Dora');
  assert.deepEqual([...s.querySelectorAll('.somiglianze li')].map(testoDi), attese.map((x) => x.testo));
  const riga = s.querySelector('.binario');
  assert.equal(riga.getAttribute('role'), 'img');
  assert.match(riga.getAttribute('aria-label'), /^Tu: .+\. Dora: .+\.$/);
  for (const segno of s.querySelectorAll('.binario i')) {
    const x = Number(segno.getAttribute('style').match(/^--x:([\d.]+)%$/)[1]);
    assert.ok(x >= 5 && x <= 95, 'sta dentro la riga');
  }
  assert.match(testoDi(s.querySelector('.legenda')), /^I (rossi|bianchi) che vi piacciono Tu Dora$/);
});

test('insieme: niente di sicuro e nessuna novità si dice, senza riquadri vuoti', async () => {
  // Chi adora solo quello che l'altra non sopporta.
  const opposti = ['no', 'adoro'];
  const rossi = ['vit:pinot-nero', 'vit:nebbiolo', 'vit:barbera', 'vit:dolcetto', 'vit:corvina'];
  const di = (primo) => Object.fromEntries(rossi.map((r, i) => [r, opposti[(i + primo) % 2]]));
  const doc = await vista(casaConVoti({ io: di(0), lei: di(1) }));
  assert.match(testoDi(sezione(doc, 'I nostri sicuri')), /Ancora nessun vino piaciuto a tutti e due/);
  for (const s of doc.querySelectorAll('main section')) assert.ok(s.querySelector('p, li'), testoDi(s));
  assert.equal(sezione(doc, 'Da far provare'), undefined);
  // Nessuna frase: coi gusti di tutti e due resta il confronto, se a uno non piace niente solo la riga.
  const sette = [...rossi, 'vit:primitivo', 'vit:schiava'];
  const somiglianza = async (lei) => sezione(await vista(casaConVoti({ io: Object.fromEntries(sette.map((r) => [r, 'adoro'])), lei: Object.fromEntries(sette.map((r) => [r, lei])) })), 'Dove vi somigliate e dove no');
  const NIENTE = /^Dove vi somigliate e dove no Per ora non c’è niente di netto da dire\./;
  const uguali = await somiglianza('adoro');
  assert.match(testoDi(uguali), NIENTE);
  assert.ok(uguali.querySelector('.duo'));
  const aVuoto = await somiglianza('no');
  assert.match(testoDi(aVuoto), NIENTE);
  assert.equal(aVuoto.querySelector('.duo'), null);
});
