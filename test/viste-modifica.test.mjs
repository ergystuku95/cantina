import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appFinta, assaggioProva, casaFinta, disegnaVista, finche, passa, tasto, testoDi, vinoProva, CODICE_PECORINO } from './aiuti-dom.mjs';

const scrivi = (doc, nome, testo) => {
  const campo = doc.querySelector(`[name="${nome}"]`);
  campo.value = testo;
  campo.dispatchEvent(new window.Event('input', { bubbles: true }));
};
const valori = (doc) => ['nome', 'produttore', 'prezzo', 'negozio'].map((n) => doc.querySelector(`[name="${n}"]`).value);
const ZONA = { id: 'chianti', sicurezza: 'certo' };

// ── Dove si apre ──

test('scheda: in fondo "Modifica", solo per un vino della casa', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianty' }), vinoProva(CODICE_PECORINO, { codice: CODICE_PECORINO })] });
  const doc = await disegnaVista('scheda', ['casa', 'x'], c);
  const ultimo = doc.querySelector('main').lastElementChild;
  assert.equal(testoDi(ultimo), 'Modifica');
  assert.equal(ultimo.querySelector('a').getAttribute('href'), '#modifica/x');
  const dalCatalogo = await disegnaVista('scheda', ['catalogo', CODICE_PECORINO], c);
  assert.ok(dalCatalogo.querySelector(`a[href="#modifica/${CODICE_PECORINO}"]`), 'è nella casa anche se si arriva dal catalogo');
  for (const [fonte, id] of [['catalogo', '8000000000102'], ['den', 'chianti'], ['vit', 'sangiovese']]) {
    assert.equal((await disegnaVista('scheda', [fonte, id], c)).querySelector('a[href^="#modifica"]'), null, `${fonte}: non è un vino della casa`);
  }
  assert.equal((await disegnaVista('scheda', ['casa', 'x'], { ...c, caricati: false })).querySelector('a[href^="#modifica"]'), null);
});

// ── Cambiare ──

test('modifica: nome, produttore, prezzo e negozio; si scrive solo quello che cambia', async () => {
  let tornato = 0;
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', produttore: 'Zio', prezzo: 8.5, den: ZONA })] });
  const doc = await disegnaVista('modifica', ['x'], { ...c, indietro: () => { tornato++; } });
  assert.equal(testoDi(doc.querySelector('h1')), 'Modifica il vino');
  assert.deepEqual(valori(doc), ['Chianti', 'Zio', '8,50', '']);
  assert.ok(doc.querySelector('[name="nome"]').required, 'solo il nome è obbligatorio');
  assert.deepEqual(['produttore', 'prezzo', 'negozio'].map((n) => doc.querySelector(`[name="${n}"]`).required), [false, false, false]);
  scrivi(doc, 'negozio', ' Enoteca sotto casa ');
  scrivi(doc, 'prezzo', '9');
  tasto(doc, /^Salva$/).click();
  await passa();
  assert.deepEqual(c.scritto, [['aggiornaVino', 'c', 'x', { prezzo: 9, negozio: 'Enoteca sotto casa' }]]);
  assert.equal(tornato, 1);
  assert.deepEqual([c.vini[0].nome, c.vini[0].prezzo, c.vini[0].negozio], ['Chianti', 9, 'Enoteca sotto casa']);
});

test('modifica: produttore, prezzo e negozio si possono svuotare; il nome no', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', produttore: 'Zio', prezzo: 8.5, negozio: 'Coop', den: ZONA })] });
  const doc = await disegnaVista('modifica', ['x'], c);
  scrivi(doc, 'nome', '  ');
  tasto(doc, /^Salva$/).click();
  await passa();
  assert.match(testoDi(doc.querySelector('.errore')), /Scrivi il nome del vino\./);
  assert.equal(doc.activeElement, doc.querySelector('[name="nome"]'));
  scrivi(doc, 'nome', 'Chianti');
  for (const n of ['produttore', 'prezzo', 'negozio']) scrivi(doc, n, '');
  tasto(doc, /^Salva$/).click();
  await passa();
  assert.deepEqual(c.scritto, [['aggiornaVino', 'c', 'x', { produttore: null, prezzo: null, negozio: null }]]);
});

test('modifica: niente prezzi assurdi, con la stessa frase dell’assaggio', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', den: ZONA })] });
  const doc = await disegnaVista('modifica', ['x'], c);
  for (const prezzo of ['20000', 'otto', '8,555', '-3']) {
    scrivi(doc, 'prezzo', prezzo);
    tasto(doc, /^Salva$/).click();
    await passa();
    assert.match(testoDi(doc.querySelector('.errore')), /Il prezzo non va bene\. Scrivilo così: 8,50\./, prezzo);
    assert.equal(doc.activeElement, doc.querySelector('[name="prezzo"]'));
  }
  assert.deepEqual(c.scritto, []);
  scrivi(doc, 'prezzo', '€ 1.250,50');
  tasto(doc, /^Salva$/).click();
  await passa();
  assert.deepEqual(c.scritto, [['aggiornaVino', 'c', 'x', { prezzo: 1250.5 }]]);
});

test('modifica: "Annulla" torna indietro senza scrivere', async () => {
  let tornato = 0;
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', den: ZONA })] });
  const doc = await disegnaVista('modifica', ['x'], { ...c, indietro: () => { tornato++; } });
  scrivi(doc, 'nome', 'Altro');
  tasto(doc, /^Annulla$/).click();
  await passa();
  assert.deepEqual([tornato, c.scritto], [1, []]);
});

test('modifica: cambiando il nome, zona, uva e tipo si rifanno; scelti a mano restano', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianty', tipologia: 'rosso' }), vinoProva('y', { nome: 'Chianti', den: { ...ZONA, manuale: true }, tipologia: 'rosso' })] });
  let doc = await disegnaVista('modifica', ['x'], c);
  scrivi(doc, 'nome', 'Chianti');
  tasto(doc, /^Salva$/).click();
  await passa();
  const [, , , campi] = c.scritto.at(-1);
  assert.deepEqual([campi.nome, campi.den], ['Chianti', ZONA]);
  doc = await disegnaVista('modifica', ['y'], c);
  scrivi(doc, 'nome', 'Il rosso dello zio');
  tasto(doc, /^Salva$/).click();
  await passa();
  assert.equal(c.scritto.at(-1)[3].nome, 'Il rosso dello zio');
  assert.ok(!('den' in c.scritto.at(-1)[3]), 'la zona scelta a mano resta');
  assert.deepEqual(c.vini[1].den, { ...ZONA, manuale: true });
});

test('modifica: si scrive solo quello che si è toccato, non quello che intanto ha cambiato l’altra persona', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', prezzo: 8, den: ZONA })] });
  const doc = await appFinta('#modifica/x', c);
  await finche(() => doc.querySelector('[name="negozio"]'));
  doc.altra('x', (v) => { v.prezzo = 12; });
  await passa(20);
  scrivi(doc, 'negozio', 'Coop');
  tasto(doc, /^Salva$/).click();
  await finche(() => c.scritto.length);
  assert.deepEqual(c.scritto[0].slice(2), ['x', { negozio: 'Coop' }]);
  assert.equal(c.vini[0].prezzo, 12);
});

// ── Togliere ──

test('modifica: "Togli questo vino", con conferma, se nessuno l’ha assaggiato', async () => {
  const andato = [];
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Curiosità', den: ZONA })], assaggi: [assaggioProva('altro')] });
  const doc = await disegnaVista('modifica', ['x'], { ...c, vai: (r, o) => andato.push([r, o]) });
  tasto(doc, /^Togli questo vino$/).click();
  assert.match(testoDi(doc.querySelector('main')), /Togliere questo vino\?/);
  assert.equal(c.scritto.length, 0, 'prima si chiede');
  tasto(doc, /^No, tienilo$/).click();
  assert.ok(tasto(doc, /^Togli questo vino$/), 'si torna come prima');
  tasto(doc, /^Togli questo vino$/).click();
  tasto(doc, /^Sì, toglilo$/).click();
  await passa();
  assert.deepEqual(c.scritto, [['eliminaVino', 'c', 'x']]);
  assert.deepEqual(c.vini, []);
  assert.deepEqual(andato, [['#home', { sostituisci: true }]]);
});

test('modifica: un vino assaggiato non si toglie, e si dice perché', async () => {
  const vini = [vinoProva('x', { nome: 'Chianti', den: ZONA })];
  const casi = [
    [[assaggioProva('x')], 'Non si può togliere: l’hai assaggiato, e il tuo voto resterebbe senza vino.'],
    [[assaggioProva('x', { autore: 'lei' })], 'Non si può togliere: Dora l’ha assaggiato, e il suo voto resterebbe senza vino.'],
    [[assaggioProva('x'), assaggioProva('x', { autore: 'lei' })], 'Non si può togliere: l’avete assaggiato tutti e due, e i vostri voti resterebbero senza vino.'],
  ];
  for (const [assaggi, frase] of casi) {
    const doc = await disegnaVista('modifica', ['x'], casaFinta({ vini, assaggi }));
    assert.equal(tasto(doc, /Togli questo vino/), undefined);
    assert.match(testoDi(doc.querySelector('main')), new RegExp(frase));
  }
  const senzaNome = await disegnaVista('modifica', ['x'], casaFinta({ vini, assaggi: [assaggioProva('x', { autore: 'lei' })], nomi: {} }));
  assert.match(testoDi(senzaNome.querySelector('main')), /Non si può togliere: l’altra persona l’ha assaggiato/);
});

test('modifica: se intanto l’altra persona l’ha assaggiato, alla conferma non si toglie', async () => {
  const c = casaFinta({ vini: [vinoProva('x', { nome: 'Chianti', den: ZONA })] });
  const doc = await disegnaVista('modifica', ['x'], c);
  tasto(doc, /^Togli questo vino$/).click();
  c.assaggi.push(assaggioProva('x', { autore: 'lei' }));
  tasto(doc, /^Sì, toglilo$/).click();
  await passa();
  assert.deepEqual(c.scritto, []);
  assert.match(testoDi(doc.querySelector('main')), /Dora l’ha assaggiato/);
});

test('modifica: un vino che non c’è', async () => {
  const doc = await disegnaVista('modifica', ['boh'], casaFinta());
  assert.equal(testoDi(doc.querySelector('h1')), 'Non trovo questo vino');
});
