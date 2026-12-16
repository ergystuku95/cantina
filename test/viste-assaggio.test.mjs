import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apriPagina, assaggioProva, casaFinta, datiProva, disegnaVista, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { oggi } from '../js/assaggio.js';
import { togliBozze } from '../js/bozze.js';
import { avvia } from '../js/guscio.js';

const SANGIOVESE = { id: 'sangiovese', sicurezza: 'certo' };
const rosso = (altro = {}) => vinoProva('rosso', { nome: 'Rosso di zio', produttore: 'Zio', vit: SANGIOVESE, tipologia: 'rosso', ...altro });
/** Apre un assaggio; `doc.andati` raccoglie gli indirizzi, e andandoci la pagina si ridisegna come fa il guscio. */
async function apri(casa, ...parametri) {
  togliBozze();
  const andati = [];
  const doc = await disegnaVista('assaggio', parametri, { ...casa, vai: (...x) => andati.push(x), indietro: () => andati.push(['indietro']) });
  doc.andati = andati;
  return doc;
}
const riapri = (casa, ...parametri) => disegnaVista('assaggio', parametri, casa);
const gruppo = (doc, domanda) => doc.querySelector(`[data-domanda="${domanda}"]`);
const scegli = (doc, domanda, valore) => gruppo(doc, domanda).querySelector(`[data-valore="${valore}"]`).click();
const scelto = (doc, domanda) => [...gruppo(doc, domanda).querySelectorAll('[aria-pressed="true"]')].map((b) => b.dataset.valore);
const salva = async (doc) => { doc.querySelector('[data-salva]').click(); await passa(); };
const scrivi = (doc, nome, valore) => { const c = doc.querySelector(`[name="${nome}"]`); c.value = valore; c.dispatchEvent(new window.Event('input', { bubbles: true })); };
const t = (doc) => testoDi(doc.querySelector('main'));
const BIANCHE = ['dolcezza', 'acidita', 'corpo', 'alcol'];
const zitta = async (fai) => { const vera = console.error; console.error = () => {}; try { await fai(); } finally { console.error = vera; } };

test('"Salva" aspetta solo il voto; niente tannino per un bianco; dopo, il confronto', async () => {
  const c = casaFinta();
  const doc = await apri(c, CODICE_PECORINO);
  assert.equal(doc.querySelector('[data-salva]').disabled, true);
  assert.equal(gruppo(doc, 'tannino'), null);
  assert.equal(gruppo(doc, 'tipologia'), null, 'si sa già che è bianco');
  scegli(doc, 'voto', 'mi-piace');
  assert.equal(doc.querySelector('[data-salva]').disabled, false);
  scegli(doc, 'dolcezza', 1);
  await salva(doc);
  assert.deepEqual(c.scritto.map(([f]) => f), ['salvaVino', 'salvaAssaggio'], 'prima il vino');
  const [a] = c.assaggi;
  assert.deepEqual([a.vinoId, a.autore, a.voto, a.data, a.conChi, a.ricomprerei, a.note], [CODICE_PECORINO, 'io', 'mi-piace', oggi(), null, null, '']);
  assert.deepEqual(a.risposte, { dolcezza: 1, acidita: null, tannino: null, corpo: null, alcol: null });
  assert.equal(c.vini[0].stato, 'visto');
  const dopo = `#assaggio/${CODICE_PECORINO}/${a.id}`;
  assert.deepEqual(doc.andati, [[dopo, { sostituisci: true }]]);
});

test('il confronto compare solo quando ogni domanda ha una risposta o "Non so"', async () => {
  const doc = await apri(casaFinta(), CODICE_PECORINO);
  assert.doesNotMatch(t(doc), /Tu hai sentito|La scheda dice/);
  for (const d of BIANCHE.slice(1)) { scegli(doc, d, 3); assert.doesNotMatch(t(doc), /La scheda dice/, d); }
  scegli(doc, 'dolcezza', 'non-so');
  assert.match(t(doc), /Tu hai detto Non so/);
  assert.match(t(doc), /Tu hai sentito Medio/);
  assert.match(t(doc), /Non è un esame: la scheda dice com’è di solito/);
  assert.match(t(doc), /profilo tipico del Pecorino d'Abruzzo/);
  assert.equal(doc.querySelectorAll('.confronto > li').length, 4);
});

test('cinque domande per un rosso; un altro tocco cambia la risposta', async () => {
  const doc = await apri(casaFinta({ vini: [rosso()] }), 'rosso');
  assert.ok(gruppo(doc, 'tannino'));
  scegli(doc, 'tannino', 1);
  scegli(doc, 'tannino', 5);
  assert.deepEqual(scelto(doc, 'tannino'), ['5']);
  assert.match(t(doc), /c’è soprattutto nei vini rossi/, 'ogni parola difficile è spiegata');
});

test('se non si sa che vino era lo si chiede, e la risposta resta sul vino', async () => {
  const c = casaFinta({ vini: [rosso({ tipologia: null })] });
  const doc = await apri(c, 'rosso');
  assert.match(testoDi(gruppo(doc, 'tipologia')), /Rosso.*Bianco.*Rosato.*Spumante.*Dolce/);
  assert.deepEqual(scelto(doc, 'tipologia'), [], 'dedotta: non si sceglie al posto suo');
  assert.equal(gruppo(doc, 'tannino'), null);
  for (const d of BIANCHE) scegli(doc, d, 3);
  assert.doesNotMatch(t(doc), /La scheda dice/, 'manca ancora che vino era');
  scegli(doc, 'tipologia', 'rosso');
  assert.ok(gruppo(doc, 'tannino'), 'compare');
  assert.deepEqual(scelto(doc, 'corpo'), ['3'], 'le altre risposte restano');
  scegli(doc, 'tannino', 3);
  assert.match(t(doc), /La scheda dice/);
  scegli(doc, 'voto', 'adoro');
  await salva(doc);
  assert.equal(c.vini[0].tipologia, 'rosso');
  const altra = await riapri({ ...c, utente: { uid: 'lei' } }, 'rosso');
  assert.deepEqual(scelto(altra, 'tipologia'), ['rosso'], 'già detto: resta, e si può ancora correggere');
});

test('cambiando idea da rosso a bianco, il tannino non si salva', async () => {
  const c = casaFinta({ vini: [rosso({ tipologia: null })] });
  const doc = await apri(c, 'rosso');
  scegli(doc, 'tipologia', 'rosso');
  scegli(doc, 'tannino', 5);
  scegli(doc, 'tipologia', 'bianco');
  scegli(doc, 'voto', 'no');
  await salva(doc);
  assert.equal(c.assaggi[0].risposte.tannino, null);
});

test('scheda in arrivo o sconosciuta: lo dice al posto del confronto', async () => {
  for (const vino of [vinoProva('x', { tipologia: 'rosso' }), vinoProva('x', { den: { id: 'chianti', sicurezza: 'certo' } })]) {
    const doc = await apri(casaFinta({ vini: [vino] }), 'x');
    assert.match(t(doc), /Per questo vino la scheda non c’è ancora/);
  }
});

test('un confronto che poggia su un dato probabile lo dice', async () => {
  const doc = await apri(casaFinta({ vini: [rosso({ vit: { ...SANGIOVESE, sicurezza: 'probabile' } })] }), 'rosso');
  for (const d of [...BIANCHE, 'tannino']) scegli(doc, d, 3);
  assert.match(testoDi(doc.querySelector('.avviso')), /Vale solo se è davvero Sangiovese/);
});

test('i facoltativi: tre profumi al massimo, cibo, con chi, prezzo e negozio sul vino, data, note', async () => {
  const c = casaFinta({ vini: [rosso({ prezzo: 5 })] });
  const doc = await apri(c, 'rosso');
  scegli(doc, 'voto', 'adoro');
  for (const p of ['frutta-rossa', 'spezie', 'fiori']) scegli(doc, 'profumi', p);
  const quarto = gruppo(doc, 'profumi').querySelector('[data-valore="miele"]');
  quarto.click();
  assert.equal(quarto.getAttribute('aria-pressed'), 'false');
  scegli(doc, 'profumi', 'fiori');
  scegli(doc, 'profumi', 'miele');
  scegli(doc, 'cibo', 'pizza');
  scegli(doc, 'cibo', 'pesce');
  assert.deepEqual(scelto(doc, 'cibo'), ['pesce']);
  assert.match(testoDi(gruppo(doc, 'conChi')), /Con Dora/);
  assert.match(t(doc), /“Con Dora” lo mette tra i suoi “Da votare”/);
  scegli(doc, 'conChi', 'altro');
  assert.equal(doc.querySelector('[name="prezzo"]').value, '5');
  scrivi(doc, 'prezzo', '7,90');
  scrivi(doc, 'negozio', ' Bottega ');
  scrivi(doc, 'data', '2026-12-01');
  assert.equal(doc.querySelector('[name="note"]').maxLength, 2000);
  scrivi(doc, 'note', 'Buono <b>davvero</b>');
  const rifarei = doc.querySelector('[name="ricomprerei"]');
  rifarei.click();
  await salva(doc);
  const [a] = c.assaggi;
  assert.deepEqual([a.profumi, a.cibo, a.conChi, a.data, a.note, a.ricomprerei], [['frutta-rossa', 'spezie', 'miele'], 'pesce', 'altro', '2026-12-01', 'Buono <b>davvero</b>', true]);
  assert.deepEqual([c.vini[0].prezzo, c.vini[0].negozio], [7.9, 'Bottega']);
  assert.equal('prezzo' in a, false);
});

test('prezzo o data sbagliati: lo dice e non salva; il prezzo vuoto è null', async () => {
  const c = casaFinta({ vini: [rosso({ prezzo: 5 })] });
  const doc = await apri(c, 'rosso');
  scegli(doc, 'voto', 'adoro');
  scrivi(doc, 'prezzo', 'boh');
  await salva(doc);
  assert.match(testoDi(doc.querySelector('[role="alert"]')), /prezzo/i);
  assert.equal(doc.querySelector('details.altro').open, true, 'il campo si vede');
  assert.equal(doc.querySelector('[data-salva]').disabled, false);
  scrivi(doc, 'prezzo', '');
  scrivi(doc, 'data', '2999-01-01');
  await salva(doc);
  assert.match(testoDi(doc.querySelector('[role="alert"]')), /data/i);
  assert.equal(c.scritto.length, 0);
  scrivi(doc, 'data', '');
  await salva(doc);
  assert.equal(c.vini[0].prezzo, null);
  assert.equal(c.assaggi[0].data, oggi());
});

test('senza nome si dice "l’altra persona"; da soli non si chiede', async () => {
  const doc = await apri(casaFinta({ vini: [rosso()], nomi: {} }), 'rosso');
  assert.match(testoDi(gruppo(doc, 'conChi')), /Con l’altra persona/);
  const sola = await apri(casaFinta({ vini: [rosso()], membri: ['io'] }), 'rosso');
  assert.equal(gruppo(sola, 'conChi').querySelector('[data-valore="altro"]'), null);
  assert.doesNotMatch(t(sola), /Da votare/);
});

test('salvare: un tocco solo; se fallisce lo dice, "Salvato" non compare, e quello che si è scritto resta', async () => {
  let prove = 0;
  const c = casaFinta({ vini: [rosso()], cambia: { salvaAssaggio: async () => { prove++; await passa(1); throw Object.assign(new Error('segreto'), { code: 'x' }); } } });
  const doc = await apri(c, 'rosso');
  scegli(doc, 'voto', 'adoro');
  scrivi(doc, 'note', 'mia');
  await zitta(async () => {
    const b = doc.querySelector('[data-salva]');
    b.click();
    assert.match(testoDi(b), /Salvo…/);
    b.click();
    await passa(10);
  });
  assert.equal(prove, 1);
  assert.match(testoDi(doc.querySelector('[role="alert"]')), /Non sono riuscito a salvare/);
  assert.doesNotMatch(t(doc), /Salvato/);
  assert.equal(doc.querySelector('[data-salva]').disabled, false);
  assert.equal((await riapri(c, 'rosso')).querySelector('[name="note"]').value, 'mia');
});

test('la bozza resta se si cambia pagina; è di quella persona e di quel vino; salvando sparisce', async () => {
  const c = casaFinta({ vini: [rosso(), vinoProva('altro', { tipologia: 'rosso' })] });
  const doc = await apri(c, 'rosso');
  scegli(doc, 'voto', 'cosi-cosi');
  scegli(doc, 'corpo', 'non-so');
  scegli(doc, 'profumi', 'miele');
  scrivi(doc, 'note', 'a metà');
  const memoria = sessionStorage;
  const torna = async (casa, id) => {
    const tenuta = Object.fromEntries(Object.keys(memoria).map((k) => [k, memoria.getItem(k)]));
    const nuova = await riapri(casa, id);
    for (const [k, v] of Object.entries(tenuta)) sessionStorage.setItem(k, v);
    await nuova.ridisegna();
    return nuova;
  };
  const dopo = await torna(c, 'rosso');
  assert.deepEqual([scelto(dopo, 'voto'), scelto(dopo, 'corpo'), scelto(dopo, 'dolcezza'), scelto(dopo, 'profumi'), dopo.querySelector('[name="note"]').value], [['cosi-cosi'], ['non-so'], [], ['miele'], 'a metà']);
  assert.deepEqual(scelto(await torna(c, 'altro'), 'voto'), []);
  assert.deepEqual(scelto(await torna({ ...c, utente: { uid: 'lei' } }, 'rosso'), 'voto'), []);
  const ancora = await riapri(c, 'rosso');
  await salva(ancora);
  assert.deepEqual(scelto(await riapri(c, 'rosso'), 'voto'), [], 'salvata: si ricomincia');
  for (const k of Object.keys(localStorage)) assert.doesNotMatch(localStorage.getItem(k), /metà/);
});

// ── Dopo ──

/** L'assaggio appena salvato, nella pagina che lo dice. */
async function salvato(vino, risposte = {}) {
  const c = casaFinta({ vini: [vino] });
  const doc = await apri(c, vino.id);
  scegli(doc, 'voto', 'adoro');
  for (const [d, v] of Object.entries(risposte)) scegli(doc, d, v);
  return { c, doc };
}
async function finisci({ c, doc }) {
  await salva(doc);
  const stato = history.state;
  const a = c.assaggi[0];
  const andati = [];
  const dopo = await disegnaVista('assaggio', [a.vinoId, a.id], { ...c, vai: (...x) => andati.push(x), indietro: () => andati.push(['indietro']) });
  history.replaceState(stato, '');
  await dopo.ridisegna();
  dopo.andati = andati;
  return dopo;
}

test('dopo aver salvato si resta lì: "Salvato", il confronto, e le strade per continuare', async () => {
  const s = await salvato(rosso({ inCasa: 2, stato: 'comprato' }), { tannino: 5 });
  s.doc.querySelector('[name="ricomprerei"]').click();
  const doc = await finisci(s);
  assert.match(testoDi(doc.querySelector('h1')), /Salvato/);
  assert.equal(doc.querySelector('[data-salva]'), null, 'non c’è niente da salvare due volte');
  assert.equal(doc.querySelectorAll('.confronto > li').length, 5, 'anche se non si è risposto a tutto');
  assert.match(t(doc), /Ne avete ancora 2 in casa/);
  tasto(doc, /Togline una/).click();
  await passa();
  assert.equal(s.c.vini[0].inCasa, 1);
  assert.match(t(doc), /Ne avete ancora 1 in casa/);
  assert.equal(tasto(doc, /Togline una/), undefined, 'una volta sola');
  await doc.ridisegna();
  assert.equal(tasto(doc, /Togline una/), undefined);
  tasto(doc, /Rimetti in lista/).click();
  await passa();
  assert.equal(s.c.vini[0].stato, 'in-lista');
  assert.equal(tasto(doc, /Rimetti in lista/), undefined);
  assert.match(t(doc), /In lista/);
  tasto(doc, /Torna alla scheda/).click();
  assert.deepEqual(doc.andati, [['#scheda/casa/rosso', { sostituisci: true }]]);
});

test('niente bottiglie, o non lo si ricomprerebbe, o è già in lista: quei tasti non ci sono', async () => {
  const uno = await finisci(await salvato(rosso({ inCasa: 0 })));
  assert.equal(tasto(uno, /Togline|Rimetti/), undefined);
  const s = await salvato(rosso({ stato: 'in-lista' }));
  s.doc.querySelector('[name="ricomprerei"]').click();
  assert.equal(tasto(await finisci(s), /Rimetti/), undefined);
});

test('modificare il proprio: tutto com’era, si aggiorna quello, e non se ne fa un altro', async () => {
  const a = assaggioProva('rosso', { voto: 'no', risposte: { corpo: 5 }, profumi: ['miele'], cibo: 'pizza', conChi: 'amici', ricomprerei: true, note: 'prima', data: '2026-10-10' });
  const c = casaFinta({ vini: [rosso({ prezzo: 9 })], assaggi: [a] });
  const doc = await apri(c, 'rosso', a.id);
  assert.deepEqual([scelto(doc, 'voto'), scelto(doc, 'corpo'), scelto(doc, 'alcol'), scelto(doc, 'profumi'), scelto(doc, 'cibo'), scelto(doc, 'conChi')], [['no'], ['5'], ['non-so'], ['miele'], ['pizza'], ['amici']]);
  assert.deepEqual(['note', 'data', 'prezzo'].map((n) => doc.querySelector(`[name="${n}"]`).value), ['prima', '2026-10-10', '9']);
  assert.equal(doc.querySelector('[name="ricomprerei"]').checked, true);
  scegli(doc, 'voto', 'adoro');
  await salva(doc);
  assert.deepEqual(c.scritto.map(([f]) => f), ['aggiornaAssaggio'], 'il vino non è cambiato');
  assert.deepEqual([c.assaggi.length, a.voto, a.note], [1, 'adoro', 'prima']);
});

test('eliminare chiede conferma', async () => {
  const c = casaFinta({ vini: [rosso()], assaggi: [assaggioProva('rosso')] });
  const doc = await apri(c, 'rosso', 'rosso-io');
  tasto(doc, /^Elimina l’assaggio$/).click();
  assert.equal(c.assaggi.length, 1);
  assert.match(t(doc), /Elimini questo assaggio\?/);
  tasto(doc, /^Tienilo$/).click();
  assert.ok(tasto(doc, /^Elimina l’assaggio$/));
  tasto(doc, /^Elimina l’assaggio$/).click();
  tasto(doc, /^Elimina$/).click();
  await passa();
  assert.equal(c.assaggi.length, 0);
  assert.deepEqual(doc.andati, [['indietro']]);
  assert.equal(tasto(await apri(c, 'rosso'), /Elimina/), undefined, 'uno nuovo non si elimina');
});

test('l’assaggio dell’altra persona si legge e basta', async () => {
  const a = assaggioProva('rosso', { autore: 'lei', voto: 'adoro', risposte: { tannino: 5 }, profumi: ['miele'], conChi: 'altro', note: '<img src=x> buono', ricomprerei: true });
  const c = casaFinta({ vini: [rosso()], assaggi: [a] });
  const doc = await apri(c, 'rosso', a.id);
  assert.match(testoDi(doc.querySelector('h1')), /L’assaggio di Dora/);
  for (const x of ['Lo adoro', 'Molto asciutto', 'Miele', 'Con te', '<img src=x> buono', 'ricomprerebbe', '14 novembre']) assert.ok(t(doc).includes(x), x);
  assert.equal(doc.querySelector('main img, main input, main textarea, [data-salva], [data-valore]'), null);
  assert.equal(tasto(doc, /Elimina/), undefined);
  const senza = await apri({ ...c, casa: { ...c.casa, nomi: {} } }, 'rosso', a.id);
  assert.match(testoDi(senza.querySelector('h1')), /L’assaggio dell’altra persona/);
});

test('quello che non c’è, o non ancora: una frase e una via d’uscita', async () => {
  assert.match(t(await apri(casaFinta(), 'boh')), /Non trovo questo vino/);
  assert.match(t(await apri(casaFinta({ vini: [rosso()] }), 'rosso', 'boh')), /Non trovo questo assaggio/);
  assert.match(t(await apri({ ...casaFinta(), caricati: false }, 'rosso', 'boh')), /Un attimo/);
  assert.ok((await apri({ accesso: { stato: 'pronto' } }, 'rosso')).querySelector('a.tasto[href="#accesso"]'));
});

// ── Nell'app intera ──

const finche = async (condizione) => {
  for (let i = 0; i < 200; i++) { if (condizione()) return; await passa(); }
  assert.fail(`non è successo: ${condizione}`);
};
/** L'app con la casa finta: come con l'archivio vero, gli elenchi nuovi arrivano un attimo dopo la scrittura e la pagina si ridisegna. */
async function app(hash, casa, lento = {}) {
  togliBozze();
  apriPagina(hash);
  const { archivio: finto, scritto, vini, assaggi, ...resto } = casa;
  let manda;
  const archivio = Object.fromEntries(Object.entries(finto).map(([nome, f]) => [nome, async (...a) => {
    const id = await f(...a);
    setTimeout(() => manda({ vini: [...vini], assaggi: [...assaggi] }));
    await passa(lento[nome] ?? 0);
    return id;
  }]));
  await avvia({ carica: async () => datiProva(), apriSessione: async ({ alCambio }) => { manda = alCambio; alCambio({ ...resto, archivio, vini: [...vini], assaggi: [...assaggi] }); } });
  return document;
}
const titolo = () => testoDi(document.querySelector('h1'));

test('app: gli elenchi che arrivano mentre si salva non fanno perdere niente; dopo si torna alla scheda di prima', async () => {
  const c = casaFinta();
  const scheda = `#scheda/catalogo/${CODICE_PECORINO}`;
  const doc = await app(scheda, c, { salvaVino: 30, salvaAssaggio: 30 });
  await finche(() => tasto(doc, /L’ho assaggiato/));
  location.hash = tasto(doc, /L’ho assaggiato/).getAttribute('href');
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'adoro');
  scrivi(doc, 'note', 'mia');
  doc.querySelector('[data-salva]').click();
  await passa(15);
  assert.match(testoDi(doc.querySelector('[data-salva]')), /Salvo…/, 'la pagina si è ridisegnata, ma sta ancora salvando');
  doc.querySelector('[data-salva]').click();
  await finche(() => titolo() === 'Salvato');
  await passa(20);
  assert.equal(titolo(), 'Salvato');
  assert.equal(location.hash, `#assaggio/${CODICE_PECORINO}/${c.assaggi[0].id}`);
  assert.deepEqual([c.assaggi.length, c.vini.length, c.assaggi[0].note], [1, 1, 'mia']);
  assert.equal(document.activeElement, doc.querySelector('h1'));
  tasto(doc, /Cambia qualcosa/).click();
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'no');
  await salva(doc);
  await finche(() => titolo() === 'Salvato');
  assert.match(t(doc), /Non mi piace/);
  assert.deepEqual([c.assaggi.length, c.assaggi[0].voto], [1, 'no']);
  const lunga = history.length;
  tasto(doc, /Torna alla scheda/).click();
  await finche(() => location.hash === scheda);
  assert.equal(history.length, lunga);
  await finche(() => doc.querySelector('.voti'));
});

test('app: eliminare riporta indietro, e chi sta scrivendo non perde niente se l’altra persona cambia qualcosa', async () => {
  const c = casaFinta({ vini: [rosso()], assaggi: [{ ...assaggioProva('rosso'), id: 'un-altro' }] });
  const doc = await app('#scheda/casa/rosso', c);
  await finche(() => doc.querySelector('.voti a'));
  location.hash = doc.querySelector('.voti a').getAttribute('href');
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'adoro');
  c.vini[0].prezzo = 12;
  await c.archivio.aggiornaVino('c', 'rosso', {});
  scegli(doc, 'cibo', 'pizza');
  assert.deepEqual([scelto(doc, 'voto'), scelto(doc, 'cibo')], [['adoro'], ['pizza']]);
  tasto(doc, /^Elimina l’assaggio$/).click();
  tasto(doc, /^Elimina$/).click();
  await finche(() => location.hash === '#scheda/casa/rosso' && doc.querySelector('.azioni'));
  await finche(() => !doc.querySelector('.voti'));
  assert.equal(c.assaggi.length, 0);
});

test('app: "Togline una" si ricorda di averla tolta anche se gli elenchi arrivano prima; se non riesce si riprova', async () => {
  let rotto = true;
  const c = casaFinta({ vini: [rosso({ inCasa: 1 })] });
  const vera = c.archivio.aggiornaVino;
  c.archivio.aggiornaVino = (...a) => { if (rotto) throw Object.assign(new Error('no'), { code: 'x' }); return vera(...a); };
  const doc = await app('#assaggio/rosso', c, { aggiornaVino: 20 });
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'adoro');
  await salva(doc);
  await finche(() => titolo() === 'Salvato');
  await zitta(async () => {
    tasto(doc, /Togline una/).click();
    await finche(() => doc.querySelector('.da-fare .errore'));
  });
  await finche(() => tasto(doc, /Togline una/));
  rotto = false;
  tasto(doc, /Togline una/).click();
  await passa(60);
  assert.match(t(doc), /Non ne avete più in casa/);
  assert.equal(tasto(doc, /Togline una/), undefined);
  assert.equal(c.vini[0].inCasa, 0);
});

// ── I voti nella scheda ──

test('scheda: "I vostri voti" solo quando c’è un assaggio, sopra i tasti', async () => {
  const vini = [rosso()];
  assert.equal((await disegnaVista('scheda', ['casa', 'rosso'], casaFinta({ vini }))).querySelector('.voti'), null);
  const assaggi = [assaggioProva('rosso', { autore: 'lei', voto: 'mi-piace', data: '2025-11-14' })];
  const doc = await disegnaVista('scheda', ['casa', 'rosso'], casaFinta({ vini, assaggi }));
  const voti = doc.querySelector('.voti');
  assert.match(testoDi(voti), /I vostri voti.*Tu Non l’hai ancora assaggiato.*Dora Mi piace · 14 novembre 2025/);
  assert.equal(voti.querySelector('a').getAttribute('href'), '#assaggio/rosso/rosso-lei');
  assert.ok(voti.compareDocumentPosition(doc.querySelector('.azioni')) & 4, 'prima dei tasti');
});

test('scheda: più assaggi della stessa persona, l’ultimo in vista e gli altri a un tocco', async () => {
  const assaggi = [{ ...assaggioProva('rosso', { voto: 'no', data: '2025-01-01' }), id: 'primo' }, { ...assaggioProva('rosso', { voto: 'adoro', data: '2025-02-01' }), id: 'secondo' }];
  const voti = (await disegnaVista('scheda', ['casa', 'rosso'], casaFinta({ vini: [rosso()], assaggi, membri: ['io'] }))).querySelector('.voti');
  assert.match(testoDi(voti.querySelector('.persone')), /Tu Lo adoro/);
  assert.doesNotMatch(testoDi(voti), /Dora|altra persona/, 'da soli');
  assert.equal(voti.querySelector('details a').getAttribute('href'), '#assaggio/rosso/primo');
});
