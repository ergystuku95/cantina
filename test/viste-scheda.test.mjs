import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disegnaVista, datiProva, testoDi, CODICE_PECORINO } from './aiuti-dom.mjs';
import { DOMANDE } from '../js/vocabolario.js';
import { ErroreRete } from '../js/off.js';
import { ricorda } from '../js/trovati.js';

const avvisi = (doc) => [...doc.querySelectorAll('.avviso')].map(testoDi);
const livelli = (doc) => [...doc.querySelectorAll('.barra .livello')].map(testoDi);
const conParole = (parole) => datiProva((g) => { for (const r of g.vitigni[0].righe) r.parole = parole; });

test('vino del catalogo: scheda completa nell’ordine delle bozze', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO]);
  assert.equal(doc.querySelectorAll('.barra').length, 4);
  assert.match(doc.body.textContent, /tipico del Pecorino d'Abruzzo/);
  const t = testoDi(doc.body);
  const ordine = ['Indietro', 'Pecorino Terre di Chieti', 'Cantina Prova', '0,75 l · 13,5 % vol', 'IGT', 'Com’è al palato', 'Di solito è così',
    'Dolcezza', 'Acidità', 'Corpo', 'Alcol', 'Niente tannino', 'Profumi tipici', 'Frutta nera', 'Abbinamenti', 'Carne rossa',
    'Temperatura', '10–12 °C', 'Supermercato', '4–8 €', 'Enoteca', '8–20 €', 'Prezzi indicativi, 2026', 'Se ti piace, prova anche',
    'Verdicchio dei Castelli di Jesi', 'Fonti', 'Esempio', 'Open Food Facts'];
  let da = 0;
  for (const parola of ordine) {
    const i = t.indexOf(parola, da);
    assert.ok(i >= 0, `manca o è fuori posto: ${parola}`);
    da = i;
  }
  assert.deepEqual(avvisi(doc), []);
  assert.equal(doc.querySelectorAll('h1').length, 1);
});

test('senza accesso niente giudizi, voti e tasti d’azione', async () => {
  const t = testoDi((await disegnaVista('scheda', ['catalogo', CODICE_PECORINO])).body);
  assert.doesNotMatch(t, /Per te|Per voi|voti|Aggiungi alla lista|comprato|In casa/);
});

test('barre: 5 per un rosso, e le tre etichette dai valori 1–5', async () => {
  const dati = datiProva((g) => {
    g.denominazioni[1].schede.rosso.palato = { dolcezza: 1, acidita: 2, tannino: 3, corpo: 4, alcol: 5 };
  });
  const doc = await disegnaVista('scheda', ['den', 'terre-di-chieti', 'rosso'], { dati });
  assert.deepEqual(livelli(doc), ['Secco', 'Poco fresco', 'Un po’ asciutto', 'Pieno', 'Molto caldo']);
  assert.deepEqual([...doc.querySelectorAll('.segmenti')].map((s) => s.querySelectorAll('.pieno').length), [1, 2, 3, 4, 5]);
  assert.equal(doc.querySelector('.segmenti').getAttribute('aria-label'), '1 su 5');
  assert.doesNotMatch(testoDi(doc.body), /Niente tannino/);
});

test('una barra toccata apre la spiegazione di DOMANDE', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO]);
  const barra = doc.querySelectorAll('.barra')[1];
  assert.equal(barra.tagName, 'DETAILS');
  assert.equal(barra.open, false);
  assert.ok(barra.querySelector('summary'));
  assert.equal(testoDi(barra.querySelector('.spiega')), DOMANDE[1].spiegazione);
});

test('denominazione senza scheda: in arrivo, coi dati di base', async () => {
  const doc = await disegnaVista('scheda', ['den', 'chianti']);
  const t = testoDi(doc.body);
  assert.match(t, /Scheda in arrivo/);
  for (const x of ['Chianti', 'DOCG', 'Toscana', 'Rosso']) assert.ok(t.includes(x), x);
  assert.equal(doc.querySelector('a[href="#scheda/vit/sangiovese"]').textContent.includes('Sangiovese'), true);
  assert.equal(doc.querySelector('.barra'), null);
  assert.equal(t.split('Sangiovese').length, 2, 'le uve una volta sola');
});

test('denominazione con la scheda: le uve del colore scelto', async () => {
  const doc = await disegnaVista('scheda', ['den', 'terre-di-chieti', 'bianco']);
  assert.match(testoDi(doc.querySelector('.dati-vino')), /Vitigni: Pecorino$/);
});

test('i dati di Open Food Facts restano testo', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', '8000000000103']);
  assert.equal(testoDi(doc.querySelector('h1')), '<img src=x onerror="globalThis.colpito=1">');
  assert.match(testoDi(doc.body), /<b>Marca<\/b>/);
  assert.equal(doc.querySelector('main img, main b b'), null);
  assert.equal(globalThis.colpito, undefined);
});

test('foto: solo https, senza dire da dove si arriva', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO]);
  const img = doc.querySelector('.foto img');
  assert.equal(img.getAttribute('src'), 'https://example.org/pecorino.jpg');
  assert.equal(img.getAttribute('referrerpolicy'), 'no-referrer');
  const senza = await disegnaVista('scheda', ['catalogo', '8000000000104']);
  assert.equal(senza.querySelector('.foto img'), null);
  assert.ok(senza.querySelector('.foto svg'));
});

test('foto: finché non arriva, o se non arriva, c’è la bottiglia disegnata', async () => {
  const apri = async () => {
    const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO]);
    return { cornice: doc.querySelector('.foto'), img: doc.querySelector('.foto img') };
  };
  const { cornice, img } = await apri();
  assert.ok(cornice.querySelector('svg'), 'in attesa: il disegno');
  assert.equal(img.hidden, true, 'la foto non occupa posto e non viene letta ad alta voce');
  assert.equal(cornice.classList.contains('vera'), false, 'niente riquadro bianco');
  img.dispatchEvent(new window.Event('load'));
  assert.deepEqual([...cornice.children], [img]);
  assert.equal(img.hidden, false);
  assert.ok(cornice.classList.contains('vera'));

  const rotta = await apri();
  rotta.img.dispatchEvent(new window.Event('error'));
  assert.equal(rotta.cornice.querySelector('img'), null);
  assert.ok(rotta.cornice.querySelector('svg'));
  assert.equal(rotta.cornice.className, 'foto');
});

test('collegamento probabile: "Probabilmente", mai tra i dati certi', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', '8000000000102']);
  const a = avvisi(doc);
  assert.ok(a.some((x) => x.startsWith('Probabilmente: Verdicchio dei Castelli di Jesi')), a.join(' | '));
  assert.ok(a.some((x) => x === 'Probabilmente: Verdicchio'), a.join(' | '));
  assert.ok(a.some((x) => /davvero Verdicchio dei Castelli di Jesi/.test(x)), a.join(' | '));
  const certi = testoDi(doc.querySelector('.dati-vino'));
  assert.doesNotMatch(certi, /Verdicchio|DOC|Marche/);
  assert.equal(testoDi(doc.querySelector('.dati-vino .dedotto')), 'Probabilmente bianco');
  assert.match(testoDi(doc.body), /non è sicuro/);
  // la sigla si spiega e la regione si dice anche qui, ma la regione resta tra i dati incerti
  assert.match(testoDi(doc.querySelector('.etichetta')), /DOC: vino di una zona precisa/);
  assert.equal(a[0], 'Probabilmente: Verdicchio dei Castelli di Jesi DOC · Marche');
});

test('scheda in arrivo con la denominazione probabile: regione e sigla spiegata', async () => {
  const dati = datiProva((g) => { g.catalogo.find((v) => v.nome === 'Chianti').den.sicurezza = 'probabile'; });
  const doc = await disegnaVista('scheda', ['catalogo', '8000000000104'], { dati });
  assert.match(testoDi(doc.body), /Scheda in arrivo/);
  assert.deepEqual(avvisi(doc), ['Probabilmente: Chianti DOCG · Toscana']);
  assert.doesNotMatch(testoDi(doc.querySelector('.dati-vino')), /Toscana/);
  assert.match(testoDi(doc.querySelector('.etichetta')), /DOCG: vino di una zona precisa/);
});

test('tipologia tirata a indovinare: lo dice e porta alle altre', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', '8000000000106']);
  // nessun indizio: "Probabilmente rosso" sarebbe già dire troppo
  assert.equal(testoDi(doc.querySelector('.dati-vino .dedotto')), 'Rosso o bianco?');
  assert.doesNotMatch(testoDi(doc.querySelector('.etichetta')), /Probabilmente/);
  assert.ok(avvisi(doc).some((x) => /Non so se è rosso o bianco/.test(x)));
  const palato = testoDi(doc.querySelector('[aria-labelledby="t-palato"]'));
  assert.match(palato, /^Com’è al palato\s*Non so se/, 'il dubbio si legge prima della descrizione');
  assert.ok(doc.querySelector('a[href="#scheda/den/terre-di-chieti/bianco"]'));
  assert.ok(avvisi(doc).some((x) => /Profilo generico: dipende dal vitigno/.test(x) && /tipo d’uva/.test(x)));
});

test('vino sconosciuto: lo dice e offre la ricerca', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', '8000000000105']);
  assert.match(testoDi(doc.body), /Non so ancora com’è questo vino\./);
  assert.ok(doc.querySelector('a.tasto[href="#cerca"]'));
});

test('quello che non esiste: messaggio e tasto Home, mai una pagina vuota', async () => {
  for (const p of [['catalogo', '1'], ['den', 'boh'], ['vit', 'boh'], ['casa', 'boh']]) {
    const doc = await disegnaVista('scheda', p);
    assert.match(testoDi(doc.body), /Non trovo/);
    assert.ok(doc.querySelector('a.tasto[href="#home"]'), p.join('/'));
  }
});

test('denominazione con più tipologie: la scelta', async () => {
  const andati = [];
  const doc = await disegnaVista('scheda', ['den', 'terre-di-chieti', 'bianco'], { vai: (...a) => andati.push(a) });
  const chip = [...doc.querySelectorAll('button.chip')];
  assert.deepEqual(chip.map(testoDi), ['Rosso', 'Bianco']);
  assert.deepEqual(chip.map((c) => c.getAttribute('aria-pressed')), ['false', 'true']);
  chip[0].click();
  assert.deepEqual(andati, [['#scheda/den/terre-di-chieti/rosso', { sostituisci: true }]]);
  assert.equal((await disegnaVista('scheda', ['den', 'chianti'])).querySelector('.chip'), null);
});

test('vitigno: profilo generico; senza righe nome, colore e "Scheda in arrivo"', async () => {
  const pieno = await disegnaVista('scheda', ['vit', 'pecorino']);
  assert.equal(pieno.querySelectorAll('.barra').length, 4);
  const doc = await disegnaVista('scheda', ['vit', 'minore']);
  const t = testoDi(doc.body);
  assert.match(t, /Uva bianca/);
  assert.match(t, /Scheda in arrivo/);
  assert.equal(testoDi(doc.querySelector('h1')), datiProva().mappaVit.get('minore').nome);
});

test('parole difficili: tasto vero che apre e chiude la spiegazione', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO], { dati: conParole('Fresco e sapido, poi morbido.') });
  const [sapido, morbido] = doc.querySelectorAll('button.termine');
  assert.equal(testoDi(doc.querySelector('.parole')), 'Fresco e sapido, poi morbido.');
  const spiega = doc.getElementById(sapido.getAttribute('aria-controls'));
  assert.equal(sapido.getAttribute('aria-expanded'), 'false');
  assert.equal(spiega.hidden, true);
  sapido.click();
  assert.equal(sapido.getAttribute('aria-expanded'), 'true');
  assert.equal(spiega.hidden, false);
  assert.match(testoDi(spiega), /^Sapido:/);
  morbido.click();
  assert.equal(sapido.getAttribute('aria-expanded'), 'false');
  assert.match(testoDi(spiega), /^Morbido:/);
  morbido.click();
  assert.equal(spiega.hidden, true);
});

test('apostrofi tipografici nel testo della scheda, e il glossario funziona ancora', async () => {
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO], { dati: conParole("Un po' sapido; apri la bottiglia un'ora prima, è l'ideale.") });
  assert.equal(testoDi(doc.querySelector('.parole')), 'Un po’ sapido; apri la bottiglia un’ora prima, è l’ideale.');
  assert.deepEqual([...doc.querySelectorAll('button.termine')].map(testoDi), ['sapido']);
});

test('prova anche: link con la tipologia giusta, ids sconosciuti saltati', async () => {
  const dati = datiProva((g) => { g.vitigni[0].righe[1].provaAnche = ['terre-di-chieti', 'prosecco', 'sparita']; });
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO], { dati });
  assert.deepEqual([...doc.querySelectorAll('a.vino')].map((a) => a.getAttribute('href')),
    ['#scheda/den/terre-di-chieti/bianco', '#scheda/den/prosecco']);
});

test('fonti: link esterni https in una scheda nuova', async () => {
  const dati = datiProva((g) => { g.vitigni[0].righe[1].fonti.push({ titolo: 'Brutta', url: 'javascript:alert(1)' }); });
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO], { dati });
  const link = [...doc.querySelectorAll('.fonti a')];
  assert.deepEqual(link.map((a) => [a.href, a.target, a.rel]), [['https://example.org/a', '_blank', 'noopener noreferrer']]);
  assert.doesNotMatch(testoDi((await disegnaVista('scheda', ['den', 'terre-di-chieti'])).querySelector('.fonti')), /Open Food Facts/);
});

test('un profumo che questa versione non conosce si salta', async () => {
  const dati = datiProva((g) => { g.vitigni[0].righe[1].profumi.push('profumo-nuovo'); });
  const doc = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO], { dati });
  assert.equal(doc.querySelectorAll('.con-icone')[0].children.length, 3);
});

test('vino della casa', async () => {
  const vini = [{ id: 'mio', codice: null, nome: 'Rosso di zio', produttore: 'Zio', den: null, vit: { id: 'sangiovese', sicurezza: 'certo' }, tipologia: 'rosso' }];
  const doc = await disegnaVista('scheda', ['casa', 'mio'], { vini });
  assert.equal(testoDi(doc.querySelector('h1')), 'Rosso di zio');
  assert.equal(doc.querySelectorAll('.barra').length, 5);
  assert.doesNotMatch(testoDi(doc.body), /Open Food Facts/);
});

const inDiretta = (codice) => ({ codice, nome: 'Riesling <i>Kabinett</i>', marca: 'Prova', formato: null, gradi: null, tipologia: 'bianco', den: null, vit: null, foto: 'http://example.org/no.jpg' });

test('vino trovato in diretta: la scheda lo prende dalla memoria, senza richiederlo', async () => {
  ricorda(inDiretta('4006381333931'));
  const doc = await disegnaVista('scheda', ['catalogo', '4006381333931'], { strumenti: { cercaCodice: () => assert.fail('non serve') } });
  assert.equal(testoDi(doc.querySelector('h1')), 'Riesling <i>Kabinett</i>');
  assert.equal(doc.querySelector('main i, .foto img'), null);
  assert.match(testoDi(doc.querySelector('.fonti')), /Open Food Facts \(ODbL\)/);
});

test('codice che non c’è né nel catalogo né in memoria: la scheda lo chiede', async () => {
  const chiesti = [];
  const cercaCodice = async (codice) => { chiesti.push(codice); return { esito: 'vino', voce: inDiretta(codice) }; };
  const doc = await disegnaVista('scheda', ['catalogo', '4000000000044'], { strumenti: { cercaCodice } });
  assert.deepEqual(chiesti, ['4000000000044']);
  assert.match(testoDi(doc.querySelector('h1')), /^Riesling/);
  // la seconda volta è in memoria
  await disegnaVista('scheda', ['catalogo', '4000000000044'], { strumenti: { cercaCodice } });
  assert.equal(chiesti.length, 1);
});

test('la scheda in diretta che non arriva: non trovato, non è un vino, senza rete', async () => {
  const casi = [
    [async () => ({ esito: 'non-trovato' }), /Non conosco questa bottiglia/],
    [async () => ({ esito: 'non-vino', nome: 'Birra' }), /Non sembra un vino/],
    [async () => { throw new ErroreRete('senza-rete'); }, /Sei senza rete/],
    [async () => { throw new ErroreRete('irraggiungibile'); }, /Non riesco a raggiungere il catalogo online/],
  ];
  for (const [cercaCodice, testo] of casi) {
    const doc = await disegnaVista('scheda', ['catalogo', '4000000000051'], { strumenti: { cercaCodice } });
    assert.match(testoDi(doc.querySelector('h1')), testo);
    assert.ok(doc.querySelector('a.tasto[href^="#cerca"]'));
    assert.equal(/licenza ODbL/.test(testoDi(doc.body)), /un vino/.test(testo.source), 'da dove viene, se c’è un dato');
  }
  // dopo la rete torna: Riprova
  let prove = 0;
  const cercaCodice = async (codice) => { if (prove++ === 0) throw new ErroreRete('senza-rete'); return { esito: 'vino', voce: inDiretta(codice) }; };
  const doc = await disegnaVista('scheda', ['catalogo', '4000000000068'], { strumenti: { cercaCodice } });
  [...doc.querySelectorAll('button')].find((b) => /Riprova/.test(b.textContent)).click();
  await new Promise((r) => setTimeout(r, 10));
  assert.match(testoDi(doc.querySelector('h1')), /^Riesling/);
});

test('se si esce mentre la scheda aspetta, non scrive più niente', async () => {
  const a = new AbortController();
  let rispondi;
  const attesa = disegnaVista('scheda', ['catalogo', '4000000000075'], { segnale: a.signal, strumenti: { cercaCodice: () => new Promise((r) => { rispondi = r; }) } });
  for (let i = 0; i < 100 && !rispondi; i++) await new Promise((r) => setTimeout(r, 2));
  assert.match(testoDi(document.body), /Cerco questa bottiglia/);
  a.abort();
  rispondi({ esito: 'vino', voce: inDiretta('4000000000075') });
  await attesa;
  assert.doesNotMatch(testoDi(document.body), /Riesling/);
});

test('un codice scritto in Cerca che nessuno conosce: da lì si continua a cercare col codice; se non è un vino no', async () => {
  const codice = '4012345678901';
  const cerca = async (esito) => {
    const doc = await disegnaVista('scheda', ['catalogo', codice], { strumenti: { cercaCodice: async () => { if (esito instanceof Error) throw esito; return esito; } } });
    await new Promise((r) => setTimeout(r, 5));
    return [...doc.querySelectorAll('main a')].find((a) => /^Cerca$/.test(testoDi(a))).getAttribute('href');
  };
  assert.equal(await cerca({ esito: 'non-trovato' }), `#cerca?digitato=${codice}`);
  assert.equal(await cerca(new ErroreRete('senza-rete')), `#cerca?digitato=${codice}`);
  assert.equal(await cerca({ esito: 'non-vino', nome: 'Birra' }), '#cerca');
});
