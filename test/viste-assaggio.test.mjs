import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, casaFinta, datiProva, disegnaVista, finche, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';
import { oggi } from '../js/assaggio.js';
import { salvaAssaggio } from '../js/viste/assaggio-salva.js';
import { tieniBozza, togliBozze } from '../js/bozze.js';
import { modulo } from '../js/viste/assaggio-modulo.js';
import { cercaBottiglia } from '../js/vini-casa.js';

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

test('chi ha bevuto senza nessuno: la stessa parola nel modulo e nel riassunto', async () => {
  const a = assaggioProva('rosso', { autore: 'lei', conChi: 'solo' });
  const c = casaFinta({ vini: [rosso()], assaggi: [a] });
  assert.match(testoDi(gruppo(await apri(c, 'rosso'), 'conChi')), /^In solitaria/);
  const letto = t(await apri(c, 'rosso', a.id));
  assert.ok(letto.includes('In solitaria'), letto);
  assert.equal(letto.includes('Da solo'), false);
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

test('salvaAssaggio: nel vino solo i campi toccati, e solo se sono diversi', async () => {
  const campi = { voto: 'adoro', data: '2026-12-01' };
  const salvato = async (vini, bozza, id) => {
    const c = casaFinta({ vini, assaggi: id ? [{ ...assaggioProva('rosso'), id }] : [] });
    const a = await salvaAssaggio(c, { vino: { codice: CODICE_PECORINO, nome: 'Pecorino', marca: 'Zio', tipologia: 'bianco' }, casa: vini[0] ?? null }, { id, bozza, campi });
    return { a, chiamate: c.scritto.map(([nome, , ...resto]) => [nome, ...resto]), c };
  };
  const nostro = () => [rosso({ prezzo: 8.5, negozio: 'Bottega' })];
  const niente = await salvato(nostro(), {});
  assert.deepEqual(niente.chiamate.map(([n]) => n), ['salvaAssaggio']);
  assert.deepEqual([niente.a.vinoId, niente.a.autore, niente.a.voto, niente.a.id], ['rosso', 'io', 'adoro', niente.c.assaggi[0].id]);
  assert.deepEqual((await salvato(nostro(), { prezzo: '8,50', negozio: ' Bottega ' })).chiamate.length, 1, 'uguali: non si riscrivono');
  assert.deepEqual((await salvato(nostro(), { prezzo: '9' })).chiamate[0], ['aggiornaVino', 'rosso', { prezzo: 9 }]);
  assert.deepEqual((await salvato(nostro(), { prezzo: '', tipologia: 'bianco' })).chiamate[0], ['aggiornaVino', 'rosso', { tipologia: 'bianco', prezzo: null }]);
  const nuovo = await salvato([], { negozio: 'Bar' });
  assert.deepEqual([nuovo.a.vinoId, nuovo.c.vini[0].negozio, nuovo.c.vini[0].prezzo, nuovo.c.vini[0].produttore], [CODICE_PECORINO, 'Bar', null, 'Zio']);
  const cambiato = await salvato(nostro(), {}, 'a1');
  assert.deepEqual(cambiato.chiamate, [['aggiornaAssaggio', 'a1', campi]]);
  assert.equal(cambiato.a.id, 'a1');
});

// ── Nell'app intera ──

const app = (hash, casa, dopo = {}) => { togliBozze(); return appFinta(hash, casa, { dopo }); };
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
  await finche(() => doc.querySelector('.gusti a.voto'));
});

test('app: eliminare riporta indietro, e chi sta scrivendo non perde niente se l’altra persona cambia qualcosa', async () => {
  const c = casaFinta({ vini: [rosso()], assaggi: [{ ...assaggioProva('rosso'), id: 'un-altro' }] });
  const doc = await app('#scheda/casa/rosso', c);
  await finche(() => doc.querySelector('.gusti a.voto'));
  location.hash = doc.querySelector('.gusti a.voto').getAttribute('href');
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'adoro');
  doc.altra('rosso', (v) => { v.prezzo = 12; });
  scegli(doc, 'cibo', 'pizza');
  assert.deepEqual([scelto(doc, 'voto'), scelto(doc, 'cibo')], [['adoro'], ['pizza']]);
  assert.equal(doc.querySelector('[name="prezzo"]').value, '12', 'il suo prezzo è arrivato anche nel modulo');
  await salva(doc);
  await finche(() => titolo() === 'Salvato');
  assert.equal(c.vini[0].prezzo, 12, 'salvando il mio assaggio resta');
  assert.deepEqual([c.assaggi[0].voto, c.assaggi[0].cibo], ['adoro', 'pizza']);
  tasto(doc, /Cambia qualcosa/).click();
  await finche(() => tasto(doc, /^Elimina l’assaggio$/));
  tasto(doc, /^Elimina l’assaggio$/).click();
  tasto(doc, /^Elimina$/).click();
  await finche(() => location.hash === '#scheda/casa/rosso' && doc.querySelector('.azioni'));
  await finche(() => !doc.querySelector('.gusti a.voto'));
  assert.equal(c.assaggi.length, 0);
});

test('app: salvare l’assaggio non cancella prezzo e negozio che l’altra persona ha scritto mentre il modulo era aperto', async () => {
  const note = (doc) => { const n = doc.querySelector('[name="note"]'); n.closest('details').open = true; n.focus(); scrivi(doc, 'note', 'buono'); };
  const ripensato = (doc) => { const p = doc.querySelector('[name="prezzo"]'); p.closest('details').open = true; p.focus(); scrivi(doc, 'prezzo', '7'); scrivi(doc, 'prezzo', ''); };
  for (const [tocca, prezzo, negozio] of [
    [() => {}, 8.5, 'Bottega'], [note, 8.5, 'Bottega'], [ripensato, 8.5, 'Bottega'],
    [(doc) => scrivi(doc, 'negozio', 'Enoteca'), 8.5, 'Enoteca'], [(doc) => scrivi(doc, 'prezzo', '9'), 9, 'Bottega'],
  ]) {
    const c = casaFinta({ vini: [rosso()] });
    const doc = await app('#assaggio/rosso', c);
    await finche(() => doc.querySelector('[data-salva]'));
    scegli(doc, 'voto', 'adoro');
    tocca(doc);
    doc.altra('rosso', (v) => Object.assign(v, { prezzo: 8.5, negozio: 'Bottega' }));
    await salva(doc);
    await finche(() => titolo() === 'Salvato');
    assert.deepEqual([c.vini[0].prezzo, c.vini[0].negozio], [prezzo, negozio], String(tocca));
  }
});

test('app: un prezzo che c’era, tolto apposta, si toglie', async () => {
  const c = casaFinta({ vini: [rosso({ prezzo: 8.5, negozio: 'Bottega' })] });
  const doc = await app('#assaggio/rosso', c);
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'adoro');
  scrivi(doc, 'prezzo', '');
  await salva(doc);
  await finche(() => titolo() === 'Salvato');
  assert.deepEqual([c.vini[0].prezzo, c.vini[0].negozio], [null, 'Bottega']);
});

// ── La bozza segue il vino ── A metà assaggio un vino può prendere un codice a barre, o entrare nella casa con un altro id.

const CODICE = '4006381333931';
/** Riempie un po' di modulo; `scritto(doc)` dice cosa si vede. */
function comincia(doc) {
  scegli(doc, 'voto', 'adoro');
  scegli(doc, 'corpo', 5);
  scegli(doc, 'cibo', 'pizza');
  scrivi(doc, 'note', 'buono');
}
const scritto = (doc) => [...['voto', 'corpo', 'cibo'].flatMap((d) => scelto(doc, d)), doc.querySelector('[name="note"]').value, doc.querySelector('[data-salva]').disabled];
const TUTTO = ['adoro', '5', 'pizza', 'buono', false];
const bozze = () => Object.keys(sessionStorage).filter((k) => k.startsWith('cantina-bozza/'));
async function vaiA(doc, hash) {
  location.hash = hash;
  await passa();
  await finche(() => doc.querySelector('[data-salva]'));
}

test('app: un codice che arriva a metà bozza non butta via niente, e la bozza finisce quando si salva', async () => {
  const c = casaFinta({ vini: [rosso()] });
  const doc = await app('#assaggio/rosso', c);
  await finche(() => doc.querySelector('[data-salva]'));
  comincia(doc);
  doc.altra('rosso', (v) => { v.codice = CODICE; });
  await passa();
  assert.deepEqual(scritto(doc), TUTTO);
  await vaiA(doc, `#assaggio/${CODICE}`);
  assert.deepEqual(scritto(doc), TUTTO, 'anche arrivandoci dal codice');
  await salva(doc);
  await finche(() => titolo() === 'Salvato');
  assert.deepEqual(c.assaggi.map((a) => [a.vinoId, a.voto, a.risposte.corpo, a.cibo, a.note]), [['rosso', 'adoro', 5, 'pizza', 'buono']]);
  assert.deepEqual(bozze(), []);
});

test('app: un codice che arriva a metà salvataggio non riaccende "Salva"', async () => {
  const c = casaFinta({ vini: [rosso()] });
  const doc = await app('#assaggio/rosso', c, { salvaAssaggio: 40 });
  await finche(() => doc.querySelector('[data-salva]'));
  comincia(doc);
  doc.querySelector('[data-salva]').click();
  doc.altra('rosso', (v) => { v.codice = CODICE; });
  await passa();
  assert.match(testoDi(doc.querySelector('[data-salva]')), /Salvo…/);
  assert.equal(doc.querySelector('[data-salva]').disabled, true);
  doc.querySelector('[data-salva]').click();
  await finche(() => titolo() === 'Salvato');
  await passa(60);
  assert.equal(c.assaggi.length, 1);
  assert.deepEqual(bozze(), []);
});

test('app: un vino del catalogo che entra nella casa con un altro id, mentre si scrive o mentre si salva', async () => {
  for (const salvando of [false, true]) {
    const c = casaFinta({ vini: [vinoProva('a-mano', { nome: 'Pecorino di zio' })] });
    togliBozze();
    const doc = await appFinta(`#assaggio/${CODICE_PECORINO}`, c, { prima: { salvaVino: 30 }, dopo: { salvaVino: 20, salvaAssaggio: 20 } });
    await finche(() => doc.querySelector('[data-salva]'));
    comincia(doc);
    if (salvando) doc.querySelector('[data-salva]').click();
    doc.altra('a-mano', (v) => { v.codice = CODICE_PECORINO; });
    await passa();
    assert.deepEqual(scritto(doc), salvando ? [...TUTTO.slice(0, 4), true] : TUTTO);
    if (!salvando) {
      await vaiA(doc, '#assaggio/a-mano');
      assert.deepEqual(scritto(doc), TUTTO, 'anche arrivandoci dalla lista');
    }
    doc.querySelector('[data-salva]').click();
    await finche(() => titolo() === 'Salvato');
    await passa(60);
    assert.deepEqual(c.assaggi.map((a) => [a.vinoId, a.voto, a.note]), [['a-mano', 'adoro', 'buono']]);
    assert.deepEqual([c.vini.length, bozze()], [1, []]);
  }
});

test('una bozza scritta con la chiave di prima (il codice, non l’id della casa) si ritrova', async () => {
  const c = casaFinta({ vini: [rosso({ codice: '036000291452' })] });
  await apri(c, 'rosso');
  tieniBozza('c/io/0036000291452/nuovo', { voto: 'adoro' });
  assert.deepEqual(scelto(await riapri(c, 'rosso'), 'voto'), ['adoro']);
  togliBozze();
});

test('app: "Rimetti in lista" e subito "Togline una": contano tutti e due, anche se l’altra persona ne aggiunge una', async () => {
  const c = casaFinta({ vini: [rosso({ stato: 'comprato', inCasa: 2 })] });
  togliBozze();
  const doc = await appFinta('#assaggio/rosso', c, { prima: { aggiornaVino: 30 }, dopo: { aggiornaVino: 30 } });
  await finche(() => doc.querySelector('[data-salva]'));
  scegli(doc, 'voto', 'adoro');
  doc.querySelector('[name="ricomprerei"]').click();
  await salva(doc);
  await finche(() => titolo() === 'Salvato');
  tasto(doc, /Rimetti in lista/).click();
  tasto(doc, /Togline una/).click();
  doc.altra('rosso', (v) => { v.inCasa++; });
  await passa(150);
  assert.deepEqual([c.vini[0].stato, c.vini[0].inCasa], ['in-lista', 2]);
  assert.match(t(doc), /Ne avete ancora 2 in casa/);
  assert.match(t(doc), /In lista/);
  assert.equal(tasto(doc, /Togline una/), undefined);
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

// ── Bevuto insieme ──

/** Salva il voto di `io` e apre "Salvato", come dopo il salvataggio. */
async function salvaEApri(c, doc) {
  await salva(doc);
  const stato = history.state;
  const mio = c.assaggi.find((a) => a.autore === 'io');
  const dopo = await disegnaVista('assaggio', [mio.vinoId, mio.id], c);
  history.replaceState(stato, '');
  await dopo.ridisegna();
  return { mio, dopo };
}

test('il voto in risposta a un assaggio insieme: la data è quella, e niente "Togline una"', async () => {
  const suo = assaggioProva('rosso', { autore: 'lei', conChi: 'altro', data: '2026-12-15' });
  const c = casaFinta({ vini: [rosso({ inCasa: 2, stato: 'comprato' })], assaggi: [suo] });
  const doc = await apri(c, 'rosso');
  assert.equal(doc.querySelector('[name="data"]').value, '2026-12-15', 'il giorno in cui l’avete bevuto');
  scegli(doc, 'voto', 'mi-piace');
  const { mio, dopo } = await salvaEApri(c, doc);
  assert.equal(mio.data, '2026-12-15');
  assert.match(t(dopo), /Salvato/);
  assert.match(t(dopo), /Ne avete ancora 2 in casa/);
  assert.equal(tasto(dopo, /Togline una/), undefined, 'la bottiglia l’ha già tolta chi ha bevuto con te');
  assert.equal(c.vini[0].inCasa, 2);
});

test('il voto in risposta: la data si può cambiare; e se l’altra persona ha bevuto da sola, oggi e "Togline una"', async () => {
  const c = casaFinta({ vini: [rosso({ inCasa: 2, stato: 'comprato' })], assaggi: [assaggioProva('rosso', { autore: 'lei', conChi: 'altro', data: '2026-12-15' })] });
  const doc = await apri(c, 'rosso');
  scrivi(doc, 'data', '2026-12-14');
  scegli(doc, 'voto', 'mi-piace');
  assert.equal((await salvaEApri(c, doc)).mio.data, '2026-12-14');
  const sola = casaFinta({ vini: [rosso({ inCasa: 2, stato: 'comprato' })], assaggi: [assaggioProva('rosso', { autore: 'lei', conChi: 'solo', data: '2026-12-15' })] });
  const altro = await apri(sola, 'rosso');
  assert.equal(altro.querySelector('[name="data"]').value, oggi());
  scegli(altro, 'voto', 'mi-piace');
  assert.ok(tasto((await salvaEApri(sola, altro)).dopo, /Togline una/));
});

test('salvato resta salvato: se dopo il salvataggio qualcosa si rompe, non dice "non salvato"', async () => {
  const c = casaFinta({ vini: [rosso()] });
  const doc = await apri(c, 'rosso');
  scegli(doc, 'voto', 'adoro');
  const vera = history.replaceState;
  history.replaceState = () => { throw new DOMException('no', 'SecurityError'); };
  try { await zitta(() => salva(doc)); } finally { history.replaceState = vera; }
  assert.equal(c.assaggi.length, 1);
  assert.doesNotMatch(t(doc), /Non sono riuscito a salvare/);
  assert.deepEqual(doc.andati, [[`#assaggio/rosso/${c.assaggi[0].id}`, { sostituisci: true }]]);
});

test('salvato resta salvato: anche se si rompe chi aspetta l’assaggio salvato', async () => {
  togliBozze();
  const c = casaFinta({ vini: [rosso()] });
  const andati = [];
  const doc = await disegnaVista('home', [], c);
  const ctx = { ...c, dati: datiProva(), parametri: ['rosso'], vai: (...x) => andati.push(x), indietro() {}, rinfresca() {}, segnale: new AbortController().signal };
  const cerca = () => cercaBottiglia('rosso', { dati: ctx.dati, vini: c.vini });
  modulo(doc.getElementById('vista'), ctx, cerca, null, { quandoSalvato: () => { throw new Error('rotto'); }, quandoEliminato() {} });
  scegli(doc, 'voto', 'adoro');
  await zitta(() => salva(doc));
  assert.equal(c.assaggi.length, 1);
  assert.doesNotMatch(t(doc), /Non sono riuscito a salvare/);
  assert.deepEqual(andati, [[`#assaggio/rosso/${c.assaggi[0].id}`, { sostituisci: true }]]);
});

// ── I voti nella scheda ──

test('scheda: il voto di chi l’ha assaggiato, che porta al suo assaggio, sopra i tasti', async () => {
  const vini = [rosso()];
  assert.equal((await disegnaVista('scheda', ['casa', 'rosso'], casaFinta({ vini }))).querySelector('.gusti a.voto'), null);
  const assaggi = [assaggioProva('rosso', { autore: 'lei', voto: 'mi-piace', data: '2025-11-14' })];
  const doc = await disegnaVista('scheda', ['casa', 'rosso'], casaFinta({ vini, assaggi }));
  const voti = doc.querySelector('.gusti .persone');
  assert.match(testoDi(voti), /^Tu .+ Dora Mi piace · 14 novembre 2025$/);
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
