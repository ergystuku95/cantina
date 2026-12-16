import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, casaFinta, datiProva, disegnaVista, finche, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { casaConVoti } from './aiuti-casa.mjs';
import { PERSONE } from './aiuti-gusto.mjs';
import { candidati, perTeNovita } from '../js/gusto.js';
import { gustiCasa } from '../js/gusti-casa.js';

const scheda = (opzioni, ...parametri) => disegnaVista('scheda', parametri, opzioni);
const gusti = (doc) => doc.querySelector('section.gusti');
const blocco = (doc, titolo) => [...(gusti(doc)?.querySelectorAll('.blocco') ?? [])].find((b) => testoDi(b.querySelector('h2')) === titolo);
const perTe = (doc) => blocco(doc, 'Per te');
const perVoi = (doc) => blocco(doc, 'Per voi');
const PILLOLE = { vicino: 'Vicino ai tuoi gusti', 'da-provare': 'Da provare', lontano: 'Lontano dai tuoi gusti' };
const DI_LEI = { vicino: 'Vicino ai suoi gusti', 'da-provare': 'Da provare', lontano: 'Lontano dai suoi gusti' };
const zitta = async (fai) => {
  const vera = console.error;
  console.error = () => {};
  try { await fai(); await passa(); } finally { console.error = vera; }
};

const mille = () => casaConVoti({ io: { ...PERSONE.leggeri, ...PERSONE.freschi }, lei: { ...PERSONE.potenti, ...PERSONE.morbidi } });
// Un candidato per ogni livello, scelto coi conti veri: i dati cambiano ogni mese.
function trova(c, vale) {
  const { vociIo, vociAltro } = gustiCasa(c);
  for (const x of candidati(c.dati)) {
    const giudizi = { io: perTeNovita(x, vociIo), lei: perTeNovita(x, vociAltro) };
    if (vale(giudizi, x)) return { ...x, giudizi };
  }
  return assert.fail('nessun candidato così');
}
const apri = (c, x) => scheda(c, x.tipo, x.id, ...(x.tipo === 'den' ? [x.tipologia] : []));

test('scheda: un riquadro solo coi gusti, tra il vino e i tasti', async () => {
  const doc = await scheda(mille(), 'casa', 'vit:pinot-nero');
  assert.equal(doc.querySelectorAll('section.gusti').length, 1);
  assert.equal(gusti(doc).getAttribute('aria-label'), 'I vostri gusti');
  const sezioni = [...doc.querySelectorAll('main > section')].map((s) => s.className);
  assert.deepEqual(sezioni.slice(0, 3), ['riquadro etichetta', 'riquadro gusti', 'azioni']);
  assert.deepEqual([...gusti(doc).querySelectorAll('h2, h3')].map(testoDi), ['Per te', 'Per voi']);
});

test('per te: la pillola col livello e il perché, per ognuno dei tre', async () => {
  const c = mille();
  for (const livello of Object.keys(PILLOLE)) {
    const x = trova(c, ({ io }) => io.livello === livello);
    const doc = await apri(c, x);
    const pillola = perTe(doc).querySelector('.giudizio');
    assert.equal(testoDi(pillola), PILLOLE[livello]);
    assert.ok(pillola.classList.contains(livello));
    assert.ok(pillola.querySelector('svg'), 'anche la forma, non solo il colore');
    assert.equal(testoDi(perTe(doc).querySelector('.perche')), x.giudizi.io.perche);
  }
});

test('per te: di un vino già assaggiato niente pillola, il voto è lì sotto', async () => {
  const doc = await scheda(mille(), 'casa', 'vit:pinot-nero');
  assert.equal(perTe(doc).querySelector('.giudizio'), null);
  assert.match(testoDi(perTe(doc)), /L’hai già assaggiato e lo hai adorato\./);
  assert.match(testoDi(perVoi(doc)), /Tu Lo adoro/);
});

test('per te: con pochi assaggi dice quanti ne mancano, e di che vino', async () => {
  const dice = async (io, ...parametri) => testoDi(perTe(await scheda(casaConVoti({ io }), ...parametri)));
  const rossi = { 'vit:pinot-nero': 'adoro', 'vit:nebbiolo': 'no' };
  const bianchi = { 'vit:cortese': 'adoro', 'vit:fiano': 'no', 'vit:carricante': 'adoro', 'vit:vermentino': 'no' };
  assert.match(await dice({}, 'vit', 'sangiovese'), /^Per te Ancora pochi assaggi per dirlo\. Servono ancora 5 assaggi, almeno 3 di vini rossi\.$/);
  assert.match(await dice(rossi, 'vit', 'sangiovese'), /Servono ancora 3 assaggi, almeno 1 di un rosso\./);
  assert.match(await dice({ ...rossi, ...bianchi }, 'vit', 'sangiovese'), /Serve ancora 1 assaggio di un rosso\./);
  assert.match(await dice(bianchi, 'vit', 'cortese'), /Serve ancora 1 assaggio\./);
  const bolla = candidati(casaConVoti().dati).find((x) => x.tipologia === 'spumante' && x.tipo === 'den');
  assert.match(await dice({ ...rossi, ...bianchi }, 'den', bolla.id, 'spumante'), /Servono ancora 3 assaggi di spumanti\./);
});

test('per te: quello che non si sa, con la scheda che manca solo se manca davvero', async () => {
  const NON_SO = /Non ne so ancora abbastanza per dirti se ti piacerà\./;
  const MANCA = /La scheda non c’è ancora/;
  // Fixture: il Chianti non ha la scheda, il "Vino della casa" non ha né zona né uva, "Terre di Chieti" può essere rosso o bianco.
  const dice = async (...p) => testoDi(perTe(await scheda(casaFinta(), ...p)));
  for (const p of [['den', 'chianti'], ['catalogo', '8000000000104'], ['catalogo', '8000000000105']]) {
    assert.match(await dice(...p), NON_SO, p.join());
    assert.match(await dice(...p), MANCA, p.join());
  }
  const incerta = await dice('catalogo', '8000000000106');
  assert.match(incerta, NON_SO);
  assert.doesNotMatch(incerta, MANCA);
  const senzaScheda = datiProva((g) => { for (const d of g.denominazioni) if (d.id === 'terre-di-chieti') d.schede = { bianco: d.schede.bianco }; });
  const bianco = testoDi(perTe(await scheda(casaFinta({ dati: senzaScheda }), 'catalogo', '8000000000106')));
  assert.doesNotMatch(bianco, MANCA, 'manca quella del rosso, ma può essere un bianco');
  // La scheda c'è, ma dei vini piaciuti si sa troppo poco.
  const vini = ['a', 'b', 'c', 'd', 'e'].map((id) => vinoProva(id, { tipologia: 'bianco' }));
  const c = casaFinta({ vini, assaggi: vini.map((v) => assaggioProva(v.id)) });
  const poco = testoDi(perTe(await scheda(c, 'vit', 'pecorino')));
  assert.match(poco, NON_SO);
  assert.doesNotMatch(poco, MANCA);
});

test('per te: se poggia su un collegamento probabile lo dice', async () => {
  const c = mille();
  const incerto = (sicurezza) => vinoProva('incerto', { nome: 'Pigiato', vit: { id: 'schiava', sicurezza }, tipologia: 'rosso' });
  c.vini.push(incerto('probabile'));
  assert.match(testoDi(perTe(await scheda(c, 'casa', 'incerto')).querySelector('.avviso')), /^Vale solo se è davvero Schiava\.$/);
  // Se l'ho già assaggiato il mio è un voto, non un calcolo: resta quello dell'altra persona.
  c.assaggi.push(assaggioProva('incerto'));
  const doc = await scheda(c, 'casa', 'incerto');
  assert.equal(perTe(doc).querySelector('.avviso'), null);
  assert.match(testoDi(perVoi(doc).querySelector('.avviso')), /davvero Schiava/);
  c.vini.splice(-1, 1, incerto('certo'));
  assert.equal(gusti(await scheda(c, 'casa', 'incerto')).querySelector('.avviso'), null);
  // Con pochi assaggi non c'è ancora niente che valga.
  assert.equal(gusti(await scheda(casaFinta(), 'catalogo', '8000000000102')).querySelector('.avviso'), null);
});

test('per voi: i due giudizi, e "Buono per tutti e due" quando è vero', async () => {
  const c = mille();
  const buono = trova(c, ({ io, lei }) => io.livello === 'vicino' && lei.livello === 'da-provare');
  const doc = await apri(c, buono);
  const righe = () => [...perVoi(doc).querySelectorAll('.persone .giudizio')].map(testoDi);
  assert.deepEqual(righe(), [PILLOLE.vicino, DI_LEI['da-provare']]);
  assert.match(testoDi(perVoi(doc)), /Tu Vicino ai tuoi gusti Dora Da provare Buono per tutti e due/);
  assert.equal(gusti(doc).querySelector('.voti'), null, 'nessuno l’ha assaggiato');
  const no = trova(c, ({ io, lei }) => io.livello === 'vicino' && lei.livello === 'lontano');
  const male = await apri(c, no);
  assert.match(testoDi(perVoi(male)), /Dora Lontano dai suoi gusti/);
  assert.doesNotMatch(testoDi(gusti(male)), /Buono per tutti/);
});

test('per voi: chi l’ha già assaggiato ha il suo voto, l’altra persona il giudizio', async () => {
  const c = mille();
  const doc = await scheda(c, 'casa', 'vit:corvina'); // solo io
  assert.equal(perVoi(doc).querySelectorAll('.persone .giudizio').length, 1);
  assert.match(testoDi(perVoi(doc)), /^Per voi Tu Lo adoro · \d+ \S+( \d{4})? Dora (Vicino ai suoi gusti|Da provare|Lontano dai suoi gusti)( Buono per tutti e due)?$/);
  const tutti = casaConVoti({ io: { 'vit:pinot-nero': 'adoro' }, lei: { 'vit:pinot-nero': 'mi-piace' } });
  const due = await scheda(tutti, 'casa', 'vit:pinot-nero');
  assert.equal(perVoi(due).querySelector('.giudizio'), null);
  assert.match(testoDi(perVoi(due)), /^Per voi Tu Lo adoro · \d+ \S+( \d{4})? Dora Mi piace · \d+ \S+( \d{4})? Buono per tutti e due$/, 'i voti una volta sola');
  // Il voto porta al suo assaggio, e chi usa VoiceOver sente di chi è.
  const voti = [...perVoi(due).querySelectorAll('.persone a.voto')];
  assert.deepEqual(voti.map((a) => a.getAttribute('href')), tutti.assaggi.map((a) => `#assaggio/${encodeURIComponent('vit:pinot-nero')}/${encodeURIComponent(a.id)}`));
  assert.match(voti[1].getAttribute('aria-label'), /^Dora: Mi piace · /);
  assert.ok(voti[1].querySelector('svg'));
});

test('per voi: sempre due righe, e "Buono per tutti e due" solo se è piaciuto a chi l’ha assaggiato', async () => {
  const buoni = ['adoro', 'mi-piace'];
  for (const a of [...buoni, 'cosi-cosi', 'no']) for (const b of [...buoni, 'cosi-cosi', 'no']) {
    const doc = await scheda(casaConVoti({ io: { 'vit:pinot-nero': a }, lei: { 'vit:pinot-nero': b } }), 'casa', 'vit:pinot-nero');
    assert.deepEqual([...perVoi(doc).querySelectorAll('.persone .chi')].map(testoDi), ['Tu', 'Dora'], `${a} ${b}`);
    assert.equal(/Buono per tutti e due/.test(testoDi(gusti(doc))), buoni.includes(a) && buoni.includes(b), `${a} ${b}`);
  }
  // Uno dei due ha votato, dell'altro si sa il giudizio, o ancora niente.
  const uno = await scheda(casaConVoti({ io: { 'vit:pinot-nero': 'adoro' } }), 'casa', 'vit:pinot-nero');
  assert.match(testoDi(perVoi(uno)), /^Per voi Tu Lo adoro .* Dora Ancora pochi assaggi$/);
  const ignoto = casaConVoti({ vini: [vinoProva('x')], assaggi: [assaggioProva('x', { autore: 'lei', voto: 'no' })] });
  assert.match(testoDi(perVoi(await scheda(ignoto, 'casa', 'x'))), /^Per voi Tu Non si sa ancora Dora Non mi piace · /);
});

test('per voi: "I vostri voti" resta solo per gli assaggi di prima', async () => {
  const c = casaConVoti({ io: { 'vit:pinot-nero': 'adoro' }, lei: { 'vit:pinot-nero': 'mi-piace' }, assaggi: [assaggioProva('vit:pinot-nero', { voto: 'no', data: '2026-01-10' })] });
  const doc = await scheda(c, 'casa', 'vit:pinot-nero');
  assert.match(testoDi(perVoi(doc)), /Buono per tutti e due I vostri voti Assaggi di prima \(1\) Tu Non mi piace · 10 gennaio( \d{4})?$/);
  assert.equal(gusti(doc).querySelectorAll('.voti a.voto').length, 1);
});

test('per voi: con pochi assaggi lo dice di chi li ha; se del vino non si sa niente non c’è', async () => {
  const c = casaConVoti({ io: PERSONE.leggeri });
  const x = trova(c, ({ io }) => io.livello === 'vicino');
  assert.match(testoDi(perVoi(await apri(c, x))), /Dora Ancora pochi assaggi/);
  assert.equal(perVoi(await scheda(casaFinta(), 'catalogo', '8000000000105')), undefined);
  const senzaNome = casaConVoti({ io: PERSONE.leggeri, nomi: {} });
  assert.match(testoDi(perVoi(await apri(senzaNome, x))), /L’altra persona Ancora pochi assaggi/);
});

test('da soli nella casa: solo "Per te", coi propri voti nello stesso riquadro', async () => {
  const c = casaConVoti({ io: PERSONE.leggeri, membri: ['io'] });
  const doc = await scheda(c, 'casa', 'vit:pinot-nero');
  assert.deepEqual([...gusti(doc).querySelectorAll('h2, h3')].map(testoDi), ['Per te', 'I tuoi voti']);
  assert.equal(gusti(doc).getAttribute('aria-label'), 'I tuoi gusti');
  assert.doesNotMatch(testoDi(gusti(doc)), /Per voi|tutti e due|Dora/);
});

test('fuori dalla casa i gusti non ci sono', async () => {
  assert.equal(gusti(await scheda({}, 'catalogo', CODICE_PECORINO)), null);
  assert.equal(gusti(await scheda({ accesso: { stato: 'pronto' } }, 'catalogo', CODICE_PECORINO)), null);
  assert.equal(gusti(await scheda({ ...casaFinta(), caricati: false }, 'catalogo', CODICE_PECORINO)), null);
});

test('anche le denominazioni, pure quelle larghe, e i vitigni hanno i due giudizi', async () => {
  const c = mille();
  const larga = c.dati.denominazioni.find((d) => d.larga && d.schede?.rosso);
  for (const p of [['den', larga.id, 'rosso'], ['vit', 'sangiovese']]) {
    const doc = await scheda(c, ...p);
    assert.ok(perTe(doc).querySelector('.giudizio') || /Non ne so/.test(testoDi(perTe(doc))), p.join());
    assert.equal(gusti(doc).querySelector('.voti'), null);
  }
});

// ── "Che vino è?" ──
const TERRE = '8000000000106'; // rosso o bianco, non si sa

test('tipologia indovinata: "Che vino è?" la salva sul vino della casa', async () => {
  const c = casaFinta({ vini: [vinoProva('terre', { nome: 'Terre di Chieti', den: { id: 'terre-di-chieti', sicurezza: 'certo' } })] });
  const doc = await appFinta('#scheda/casa/terre', c);
  await finche(() => gusti(doc));
  assert.match(testoDi(perTe(doc)), /Che vino è\? Rosso Bianco/);
  tasto(perTe(doc), /^Bianco$/).click();
  await finche(() => c.vini[0].tipologia === 'bianco');
  assert.deepEqual(c.scritto, [['aggiornaVino', 'c', 'terre', { tipologia: 'bianco' }]]);
  await finche(() => !/Che vino è/.test(testoDi(doc.getElementById('vista'))));
  assert.match(testoDi(perTe(doc)), /Ancora pochi assaggi/);
  // Un tocco sbagliato si annulla.
  tasto(doc.body, /^Annulla$/).click();
  await finche(() => c.vini[0].tipologia === null);
  await finche(() => /Che vino è/.test(testoDi(perTe(doc))));
});

test('tipologia indovinata di un vino del catalogo: lo salva nella casa; se non riesce lo dice', async () => {
  const c = casaFinta();
  const doc = await scheda(c, 'catalogo', TERRE);
  tasto(perTe(doc), /^Rosso$/).click();
  await passa();
  assert.deepEqual([c.vini[0].codice, c.vini[0].tipologia, c.vini[0].stato, c.vini[0].aggiuntoDa], [TERRE, 'rosso', 'visto', 'io']);
  const rotta = casaFinta({ cambia: { salvaVino: async () => { throw Object.assign(new Error(), { code: 'unavailable' }); } } });
  const guasto = await scheda(rotta, 'catalogo', TERRE);
  await zitta(async () => { tasto(perTe(guasto), /^Rosso$/).click(); });
  assert.match(testoDi(perTe(guasto).querySelector('.errore')), /Non sono riuscito a salvare/);
  assert.equal(tasto(perTe(guasto), /^Rosso$/).getAttribute('aria-disabled'), null, 'si può riprovare');
});

test('"Che vino è?" non c’è se la tipologia si sa, o nella pagina di una denominazione', async () => {
  for (const p of [['catalogo', CODICE_PECORINO], ['den', 'terre-di-chieti'], ['vit', 'pecorino']]) {
    assert.doesNotMatch(testoDi(gusti(await scheda(casaFinta({ dati: datiProva() }), ...p))), /Che vino è/, p.join());
  }
});
