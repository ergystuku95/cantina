import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VISTE } from '../js/guscio.js';
import { ErroreFotocamera } from '../js/scanner.js';
import { ErroreRete } from '../js/off.js';
import { trovato } from '../js/trovati.js';
import { casaFinta, datiProva, disegnaVista, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { etichettaTenuta, tieniEtichetta } from '../js/etichetta-letta.js';

const NUOVO = '8000128042847';
const finche = async (condizione) => {
  for (let i = 0; i < 200; i++) {
    if (condizione()) return;
    await new Promise((r) => setTimeout(r, 2));
  }
  assert.fail(`non è successo: ${condizione}`);
};
const attimo = () => new Promise((r) => setTimeout(r, 10));
const tasti = (doc) => [...doc.querySelectorAll('main a.tasto, main button, main label.tasto')];
const tasto = (doc, testo) => tasti(doc).find((t) => testo.test(testoDi(t))) ?? assert.fail(`manca il tasto ${testo}: ${tasti(doc).map(testoDi).join(' | ')}`);
const ha = (doc, testo) => testo.test(testoDi(doc.body));
const voce = (codice, nome = 'Trovato') => ({ codice, nome, marca: null, formato: null, gradi: null, tipologia: 'rosso', den: null, vit: null, foto: null });

/** Attrezzi finti: lo scanner resta acceso finché non lo si ferma, e `leggi(codice)` fa finta di leggere un codice. */
function attrezzi(altro = {}) {
  const a = { accesi: 0, accensioni: 0, ricerche: [], andati: [], interruttore: new AbortController() };
  a.strumenti = {
    puoDalVivo: () => true, permesso: async () => 'granted',
    avviaScanner: async (video, alCodice, { segnale, alGuasto }) => {
      a.accensioni++;
      a.accesi++;
      a.video = video;
      a.guasta = alGuasto;
      let viva = true;
      const ferma = () => { if (viva) a.accesi--; viva = false; };
      segnale.addEventListener('abort', ferma);
      a.leggi = (codice) => { ferma(); alCodice(codice); };
      return ferma;
    },
    cercaCodice: async (codice) => { a.ricerche.push(codice); return { esito: 'non-trovato' }; },
    leggiCodiceDaFoto: async () => null,
    leggiTesto: async () => '',
    ...altro,
  };
  a.opzioni = { strumenti: a.strumenti, segnale: a.interruttore.signal, vai: (...x) => a.andati.push(x) };
  return a;
}
const apri = async (altro, opzioni = {}) => {
  const a = attrezzi(altro);
  a.doc = await disegnaVista('scansiona', [], { ...a.opzioni, ...opzioni });
  await attimo();
  return a;
};
function scatta(doc, testo, file = { name: 'foto.jpg' }) {
  const campo = tasto(doc, testo).querySelector('input[type="file"]');
  Object.defineProperty(campo, 'files', { value: [file], configurable: true });
  campo.dispatchEvent(new window.Event('change', { bubbles: true }));
  return campo;
}
function nascondi(doc, stato) {
  Object.defineProperty(doc, 'visibilityState', { value: stato, configurable: true });
  doc.dispatchEvent(new window.Event('visibilitychange'));
}

// ── La fotocamera ──

test('senza fotocamera dal vivo: si scatta una foto', async () => {
  const doc = await disegnaVista('scansiona', [], { senzaMediaDevices: true });
  assert.equal(doc.querySelector('video'), null);
  assert.match(doc.body.textContent, /Scatta una foto/);
  assert.ok(tasto(doc, /Cerca a mano/));
  const campo = tasto(doc, /Scatta una foto/).querySelector('input');
  assert.equal(campo.getAttribute('accept'), 'image/*');
  assert.equal(campo.getAttribute('capture'), 'environment');
  assert.equal(testoDi(doc.querySelector('h1')), 'Scansiona');
});

test('permesso già dato: parte da sola, e le altre strade restano visibili', async () => {
  const { doc, accesi, video } = await apri();
  assert.equal(accesi, 1);
  assert.ok(doc.contains(video));
  for (const a of ['playsinline', 'muted', 'autoplay']) assert.ok(video.hasAttribute(a), a);
  assert.match(testoDi(doc.querySelector('[role="status"]')), /Inquadra il codice a barre/);
  for (const t of [/Scatta una foto/, /Leggi l’etichetta/, /Cerca a mano/]) assert.ok(tasto(doc, t));
  assert.equal(tasto(doc, /Cerca a mano/).getAttribute('href'), '#cerca');
});

test('permesso da chiedere: parte col tocco, e la volta dopo da sola', async () => {
  const a = await apri({ permesso: async () => 'prompt' });
  assert.equal(a.accensioni, 0);
  for (const t of [/Scatta una foto/, /Cerca a mano/]) assert.ok(tasto(a.doc, t));
  tasto(a.doc, /Accendi la fotocamera/).click();
  await attimo();
  assert.equal(a.accesi, 1);
  await VISTE.scansiona.disegna(a.doc.getElementById('vista'), { ...a.opzioni, dati: datiProva(), vista: 'scansiona', parametri: [] });
  await attimo();
  assert.equal(a.accensioni, 2, 'ha già funzionato: non serve un altro tocco');
});

test('la fotocamera non va: dice perché e offre la foto', async () => {
  const testi = { negata: /permesso/, occupata: /altra app/, assente: /non trovo/i, ferma: /non parte/ };
  for (const [motivo, testo] of Object.entries(testi)) {
    const a = await apri({ avviaScanner: async () => { throw new ErroreFotocamera(motivo); } });
    assert.ok(ha(a.doc, testo), motivo);
    assert.equal(a.doc.querySelector('video'), null, motivo);
    assert.ok(tasto(a.doc, /Scatta una foto/) && tasto(a.doc, /Cerca a mano/) && tasto(a.doc, /Riprova/));
  }
  const negata = await apri({ permesso: async () => 'denied' });
  assert.equal(negata.accensioni, 0);
  assert.ok(ha(negata.doc, /permesso/));
  const dopo = await apri();
  dopo.guasta(new ErroreFotocamera('occupata'));
  assert.ok(ha(dopo.doc, /altra app/));
});

test('la luce si spegne: uscendo, in secondo piano, e riparte al ritorno', async () => {
  const a = await apri();
  nascondi(a.doc, 'hidden');
  assert.equal(a.accesi, 0);
  nascondi(a.doc, 'visible');
  await attimo();
  assert.equal(a.accesi, 1);
  a.interruttore.abort();
  assert.equal(a.accesi, 0);
  nascondi(a.doc, 'hidden');
  nascondi(a.doc, 'visible');
  await attimo();
  assert.equal(a.accesi, 0, 'la pagina è chiusa');
});

test('aprendo la fotocamera per una foto quella dal vivo si spegne; annullando riparte', async () => {
  const a = await apri();
  const campo = tasto(a.doc, /Scatta una foto/).querySelector('input');
  campo.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  assert.equal(a.accesi, 0);
  nascondi(a.doc, 'hidden');
  nascondi(a.doc, 'visible');
  await attimo();
  assert.equal(a.accesi, 0, 'si sta ancora scegliendo la foto');
  assert.ok(tasto(a.doc, /Accendi la fotocamera/), 'mai un riquadro morto');
  campo.dispatchEvent(new window.Event('cancel', { bubbles: true }));
  await attimo();
  assert.equal(a.accesi, 1);
});

// ── Il codice ──

test('codice del catalogo: subito la scheda, senza chiedere a nessuno', async () => {
  const a = await apri();
  a.leggi(CODICE_PECORINO);
  await attimo();
  assert.deepEqual(a.andati, [[`#scheda/catalogo/${CODICE_PECORINO}`]]);
  assert.deepEqual(a.ricerche, []);
  const dati = datiProva((g) => { g.catalogo[0].codice = '0036000291452'; });
  const upc = await apri({}, { dati });
  upc.leggi('036000291452');
  await attimo();
  assert.deepEqual(upc.andati, [['#scheda/catalogo/0036000291452']]);
});

test('codice nuovo: lo cerca in diretta, lo ricorda e apre la scheda', async () => {
  let rispondi;
  const a = await apri({ cercaCodice: (codice, o) => { a.ricerche.push([codice, o]); return new Promise((r) => { rispondi = r; }); } });
  a.leggi(NUOVO);
  await attimo();
  assert.ok(ha(a.doc, /Cerco questa bottiglia/));
  assert.equal(a.accesi, 0);
  a.leggi(NUOVO);
  await attimo();
  assert.equal(a.ricerche.length, 1, 'lo stesso codice non si cerca due volte');
  const [codice, { ctx, segnale }] = a.ricerche[0];
  assert.equal(codice, NUOVO);
  assert.ok(ctx.indiceDen && ctx.indiceVit && ctx.mappaDen && segnale);
  rispondi({ esito: 'vino', voce: voce(NUOVO) });
  await attimo();
  assert.deepEqual(a.andati, [[`#scheda/catalogo/${NUOVO}`]]);
  assert.equal(trovato(NUOVO).nome, 'Trovato');
  const ancora = await apri();
  ancora.leggi(NUOVO);
  await attimo();
  assert.deepEqual([ancora.ricerche, ancora.andati], [[], [[`#scheda/catalogo/${NUOVO}`]]], 'già trovato prima');
});

test('non è un vino, non trovato, incompleto: una frase e una via d’uscita', async () => {
  const esiti = [
    [{ esito: 'non-vino', nome: '<b>Birra</b>' }, /Non sembra un vino.*«<b>Birra<\/b>»/, true],
    [{ esito: 'non-vino', nome: null }, /Non sembra un vino.*Nel catalogo online non risulta tra i vini\./, true],
    [{ esito: 'non-trovato' }, /Non conosco questa bottiglia/, false],
    [{ esito: 'non-trovato', incompleto: true }, /Non conosco questa bottiglia.*mancano/, true],
  ];
  for (const [i, [esito, testo, daOff]] of esiti.entries()) {
    const a = await apri({ cercaCodice: async () => esito });
    a.leggi('4000000000112');
    await attimo();
    assert.ok(ha(a.doc, testo), `${i}: ${testoDi(a.doc.body)}`);
    assert.equal(ha(a.doc, /Dati: Open Food Facts, licenza ODbL/), daOff, String(i));
    for (const t of [/Leggi l’etichetta/, /Cerca a mano/]) assert.ok(tasto(a.doc, t));
    assert.equal(a.doc.querySelector('main b b, main p > b > b'), null);
    tasto(a.doc, /un’altra bottiglia/).click();
    await attimo();
    assert.equal(a.accesi, 1, 'si ricomincia');
  }
});

test('senza rete, catalogo irraggiungibile o fermo: tre messaggi diversi, e Riprova', async () => {
  // I vini trovati restano in memoria per tutti i test: ogni giro ha il suo codice.
  for (const [tipo, testo, codice] of [['senza-rete', /Sei senza rete/, '4000000000082'],
    ['irraggiungibile', /Non riesco a raggiungere il catalogo online/, '4000000000129'], ['non-risponde', /Il catalogo online non risponde\. Riprova tra poco\./, '4000000000099']]) {
    let prove = 0;
    const a = await apri({ cercaCodice: async () => { if (prove++ === 0) throw new ErroreRete(tipo); return { esito: 'vino', voce: voce(codice) }; } });
    a.leggi(codice);
    await attimo();
    assert.ok(ha(a.doc, testo), tipo);
    assert.equal(ha(a.doc, /senza rete/i), tipo === 'senza-rete');
    assert.ok(tasto(a.doc, /Cerca a mano/));
    tasto(a.doc, /Riprova/).click();
    await attimo();
    assert.equal(a.andati.length, 1);
  }
});

test('se si cambia pagina durante la ricerca non succede più niente', async () => {
  let rispondi;
  const a = await apri({ cercaCodice: () => new Promise((r) => { rispondi = r; }) });
  a.leggi('4000000000105');
  await attimo();
  const prima = a.doc.body.innerHTML;
  a.interruttore.abort();
  rispondi({ esito: 'vino', voce: voce('4000000000105') });
  await attimo();
  assert.deepEqual(a.andati, []);
  assert.equal(a.doc.body.innerHTML, prima);
});

// ── La foto ──

test('foto del codice: letto o no', async () => {
  const si = await apri({ leggiCodiceDaFoto: async (file) => (file.name === 'foto.jpg' ? CODICE_PECORINO : null) });
  const campo = scatta(si.doc, /Scatta una foto/);
  await attimo();
  assert.deepEqual(si.andati, [[`#scheda/catalogo/${CODICE_PECORINO}`]]);
  assert.equal(campo.value, '', 'la stessa foto si può riprovare');
  assert.equal(si.accesi, 0);

  for (const leggiCodiceDaFoto of [async () => null, async () => { throw new Error('La foto non si apre'); }]) {
    const lette = [];
    const a = await apri({ leggiCodiceDaFoto, leggiTesto: async (file) => { lette.push(file.name); return 'CHIANTI'; } });
    scatta(a.doc, /Scatta una foto/);
    await attimo();
    assert.ok(ha(a.doc, /Non (vedo un codice a barre|riesco a leggere la foto)/), testoDi(a.doc.body));
    assert.ok(tasto(a.doc, /un’altra foto/) && tasto(a.doc, /Cerca a mano/));
    const stessa = tasti(a.doc).find((t) => /da questa foto/.test(testoDi(t)));
    if (stessa) {
      stessa.click();
      await attimo();
      assert.deepEqual(lette, ['foto.jpg'], 'non serve scattarla di nuovo');
    }
  }
});

// ── L'etichetta ──

test('etichetta: avanzamento, poi "È uno di questi?"', async () => {
  let avanza, finisci;
  const a = await apri({ leggiTesto: (file, o) => { avanza = o.avanza; return new Promise((r) => { finisci = r; }); } });
  scatta(a.doc, /Leggi l’etichetta/);
  await attimo();
  assert.equal(a.accesi, 0);
  const barra = a.doc.querySelector('progress');
  assert.ok(barra.hasAttribute('aria-label') || barra.closest('label'));
  assert.equal(ha(a.doc, /Scarico il lettore/), false, 'non si sa ancora se serve');
  avanza({ fase: 'scarico', quanto: 0.25 });
  assert.equal(barra.value, 0.25);
  assert.ok(ha(a.doc, /Sto leggendo l’etichetta…/));
  assert.ok(ha(a.doc, /Scarico il lettore, circa 6,5 MB/));
  avanza({ fase: 'lettura', quanto: 0.6 });
  assert.equal(ha(a.doc, /Scarico il lettore/), false, 'solo mentre scarica');
  assert.ok(tasto(a.doc, /Annulla/));
  finisci('CHIANTI\nSangiovese 2021');
  await attimo();
  assert.equal(testoDi(a.doc.querySelector('h1')), 'È uno di questi?');
  assert.deepEqual([...a.doc.querySelectorAll('a.vino')].map((x) => x.getAttribute('href')), ['#scheda/vit/sangiovese', '#scheda/den/chianti']);
  assert.ok(ha(a.doc, /non è sicuro/i), 'sono ipotesi');
  assert.match(tasto(a.doc, /Nessuno di questi/).getAttribute('href'), /^#cerca\/CHIANTI/);
  assert.deepEqual(a.andati, [], 'sceglie chi guarda');
});

test('tornando indietro da una scheda si ritrova l’elenco; Indietro riporta allo scanner', async () => {
  const a = await apri({ leggiTesto: async () => 'CHIANTI' });
  scatta(a.doc, /Leggi l’etichetta/);
  await finche(() => a.doc.querySelector('a.vino'));
  const b = attrezzi();
  await VISTE.scansiona.disegna(a.doc.getElementById('vista'), { ...b.opzioni, dati: datiProva(), vista: 'scansiona', parametri: [] });
  await attimo();
  assert.equal(a.doc.querySelector('a.vino').getAttribute('href'), '#scheda/den/chianti');
  assert.equal(b.accensioni, 0);
  a.doc.querySelector('a.indietro').click();
  await attimo();
  assert.equal(testoDi(a.doc.querySelector('h1')), 'Scansiona');
  assert.equal(b.accesi, 1);
});

test('etichetta: i nomi della bottiglia di prima non tornano', async () => {
  const testi = ['CHIANTI', 'Zzyx Qwerty'];
  const a = await apri({ leggiTesto: async () => testi.shift() });
  scatta(a.doc, /Leggi l’etichetta/);
  await finche(() => a.doc.querySelector('a.vino'));
  scatta(a.doc, /un’altra foto/);
  await finche(() => ha(a.doc, /Non riconosco nessun vino/));
  // "Cerca a mano" e poi Indietro
  const b = attrezzi();
  await VISTE.scansiona.disegna(a.doc.getElementById('vista'), { ...b.opzioni, dati: datiProva(), vista: 'scansiona', parametri: [] });
  await attimo();
  assert.equal(a.doc.querySelector('a.vino'), null);
  assert.equal(testoDi(a.doc.querySelector('h1')), 'Scansiona');
});

test('etichetta: se è la rete che manca lo dice, e si riprova con la stessa foto', async () => {
  for (const [tipo, testo] of [['senza-rete', /Sei senza rete.*prima volta/], ['irraggiungibile', /Non riesco a scaricare il lettore/], ['non-risponde', /Non riesco a scaricare il lettore/]]) {
    const lette = [];
    const a = await apri({ leggiTesto: async (file) => { lette.push(file); if (lette.length === 1) throw new ErroreRete(tipo); return 'CHIANTI'; } });
    scatta(a.doc, /Leggi l’etichetta/);
    await attimo();
    assert.ok(ha(a.doc, testo), testoDi(a.doc.body));
    assert.equal(ha(a.doc, /senza rete/i), tipo === 'senza-rete');
    assert.doesNotMatch(testoDi(a.doc.body), /un’altra foto|Non riesco a leggere/, 'la foto va bene');
    assert.ok(tasto(a.doc, /Cerca a mano/));
    tasto(a.doc, /Riprova/).click();
    await attimo();
    assert.ok(a.doc.querySelector('a.vino'));
    assert.equal(lette[1], lette[0]);
  }
});

test('etichetta: annullare torna allo scanner', async () => {
  let segnale;
  const a = await apri({ leggiTesto: (file, o) => { segnale = o.segnale; return new Promise((ok, ko) => o.segnale.addEventListener('abort', () => ko(o.segnale.reason))); } });
  scatta(a.doc, /Leggi l’etichetta/);
  await attimo();
  tasto(a.doc, /Annulla/).click();
  await attimo();
  assert.equal(segnale.aborted, true);
  assert.equal(a.accesi, 1);
  assert.doesNotMatch(testoDi(a.doc.body), /Non riesco/);
});

test('etichetta: niente di leggibile, nessun candidato, guasto', async () => {
  const casi = [
    [async () => ' \n', /Non riesco a leggere l’etichetta/],
    [async () => 'Zzyx Qwerty', /Non riconosco nessun vino/],
    [async () => { throw new Error('La lettura si è fermata'); }, /Non riesco a leggere l’etichetta/],
  ];
  for (const [leggiTesto, testo] of casi) {
    const a = await apri({ leggiTesto });
    scatta(a.doc, /Leggi l’etichetta/);
    await attimo();
    assert.ok(ha(a.doc, testo), testoDi(a.doc.body));
    assert.ok(tasto(a.doc, /un’altra foto/) && tasto(a.doc, /Cerca a mano/));
  }
  const a = await apri({ leggiTesto: async () => 'Zzyx Qwerty' });
  scatta(a.doc, /Leggi l’etichetta/);
  await attimo();
  assert.equal(tasto(a.doc, /Cerca a mano/).getAttribute('href'), '#cerca/Zzyx%20Qwerty');
});

// ── Nella casa ──
const IGNOTO = '4012345678901';

test('un codice che è già nella casa apre la sua scheda, anche se il catalogo non lo conosce', async () => {
  const a = await apri({}, casaFinta({ vini: [vinoProva(NUOVO, { codice: NUOVO })] }));
  a.leggi(NUOVO);
  await attimo();
  assert.deepEqual(a.andati, [[`#scheda/catalogo/${NUOVO}`]]);
  assert.deepEqual(a.ricerche, []);
});

test('nella casa, il nome scelto sull’etichetta porta al modulo; la foto e il codice sconosciuto lo seguono', async () => {
  const a = await apri({ leggiTesto: async () => 'CHIANTI' }, { ...casaFinta(), segnale: new AbortController().signal });
  a.leggi(IGNOTO);
  await finche(() => ha(a.doc, /Non conosco questa bottiglia/));
  const foto = { name: 'etichetta.jpg' };
  scatta(a.doc, /Leggi l’etichetta/, foto);
  await finche(() => a.doc.querySelector('a.vino'));
  a.doc.querySelector('a.vino .nome').click();
  await finche(() => window.location.hash);
  assert.equal(window.location.hash, '#nuovo/etichetta/den/chianti');
  assert.deepEqual(etichettaTenuta(), { file: foto, codice: IGNOTO, testo: 'CHIANTI' });
});

test('fuori dalla casa il modulo non c’è: si apre la scheda, come prima', async () => {
  const a = await apri({ leggiTesto: async () => 'CHIANTI' }, { accesso: { stato: 'pronto' } });
  scatta(a.doc, /Leggi l’etichetta/);
  await finche(() => a.doc.querySelector('a.vino'));
  a.doc.querySelector('a.vino').click();
  await finche(() => window.location.hash);
  assert.equal(window.location.hash, '#scheda/den/chianti');
});

test('cominciando un’altra bottiglia il codice di prima non resta attaccato', async () => {
  const a = await apri({ leggiTesto: async () => 'CHIANTI' }, casaFinta());
  a.leggi(IGNOTO);
  await finche(() => ha(a.doc, /Non conosco questa bottiglia/));
  tasto(a.doc, /un’altra bottiglia/).click();
  await attimo();
  scatta(a.doc, /Leggi l’etichetta/);
  await finche(() => a.doc.querySelector('a.vino'));
  assert.equal(etichettaTenuta().codice, null);
});

test('tornando ai nomi di una bottiglia, la foto e il codice di quella letta dopo non restano', async () => {
  const torna = async (tenuta, codice) => {
    const a = await apri({}, casaFinta());
    tieniEtichetta(tenuta);
    window.history.replaceState({ passo: 1, etichetta: 'CHIANTI', codice }, '');
    const b = attrezzi();
    await VISTE.scansiona.disegna(a.doc.getElementById('vista'), { ...casaFinta(), ...b.opzioni, dati: datiProva(), vista: 'scansiona', parametri: [] });
    assert.ok(a.doc.querySelector('a.vino'));
    return etichettaTenuta();
  };
  const ALTRO = '4012345678901';
  assert.deepEqual(await torna({ file: 'foto2', codice: ALTRO, testo: 'PECORINO' }, IGNOTO), { file: null, codice: IGNOTO, testo: 'CHIANTI' });
  assert.equal((await torna({ file: 'foto2', codice: ALTRO, testo: 'PECORINO' }, null))?.codice ?? null, null, 'la prima non aveva un codice');
  assert.equal((await torna({ file: 'foto2', codice: null, testo: 'PECORINO' }, null))?.file ?? null, null, 'nessuna delle due: la foto non è sua');
  const sua = { file: 'foto1', codice: IGNOTO, testo: 'CHIANTI' };
  assert.deepEqual(await torna(sua, IGNOTO), sua, 'quella giusta resta');
  tieniEtichetta(null);
});

test('Scansiona non si ridisegna da sola: la fotocamera si spegnerebbe', () => {
  assert.equal(VISTE.scansiona.personali, undefined);
});

test('il codice che nessuno conosce segue chi cerca a mano; quello di un non-vino no', async () => {
  const cerca = (a) => tasto(a.doc, /Cerca a mano/).getAttribute('href');
  const dopo = async (cercaCodice, altro = {}) => {
    const a = await apri({ cercaCodice, ...altro }, casaFinta());
    a.leggi(IGNOTO);
    await attimo();
    return a;
  };
  const a = await dopo(async () => ({ esito: 'non-trovato' }), { leggiTesto: async () => testi.shift() });
  assert.equal(cerca(a), `#cerca?codice=${IGNOTO}`);
  const testi = ['Zzyx', 'CHIANTI'];
  scatta(a.doc, /Leggi l’etichetta/);
  await finche(() => ha(a.doc, /Non riconosco nessun vino/));
  assert.equal(cerca(a), `#cerca/Zzyx?codice=${IGNOTO}`);
  scatta(a.doc, /un’altra foto/);
  await finche(() => a.doc.querySelector('a.vino'));
  assert.equal(tasto(a.doc, /Nessuno di questi/).getAttribute('href'), `#cerca/CHIANTI?codice=${IGNOTO}`);

  const senza = await dopo(async () => { throw new ErroreRete('senza-rete'); });
  assert.equal(cerca(senza), `#cerca?codice=${IGNOTO}`, 'senza rete il codice resta da collegare');
  const birra = await dopo(async () => ({ esito: 'non-vino', nome: 'Birra' }), { leggiTesto: async () => 'CHIANTI' });
  assert.equal(cerca(birra), '#cerca');
  scatta(birra.doc, /Leggi l’etichetta/);
  await finche(() => birra.doc.querySelector('a.vino'));
  assert.equal(etichettaTenuta().codice, null);
  const altra = await dopo(async () => ({ esito: 'non-trovato' }));
  tasto(altra.doc, /un’altra bottiglia/).click();
  await attimo();
  assert.equal(cerca(altra), '#cerca', 'un’altra bottiglia, un altro codice');
});
