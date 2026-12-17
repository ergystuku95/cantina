import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disegnaVista, testoDi } from './aiuti-dom.mjs';
import { conOnLine } from './aiuti-rete.mjs';

const EMAIL = 'anna@example.com';
const PAROLA = 'una-parola-di-prova';
const errore = (code) => Object.assign(new Error(`Firebase: ${EMAIL} (${code})`), { code });
const passa = () => new Promise((r) => setTimeout(r, 2));

/** Le azioni dell'accesso, finte: `detto` raccoglie le chiamate. */
function accesso(cambia = {}) {
  const detto = [];
  const segna = (nome) => async (...a) => { detto.push([nome, ...a]); return cambia[nome]?.(...a); };
  const azioni = Object.fromEntries(['entra', 'registra', 'recupera', 'inSospeso', 'esci', 'creaCasa', 'riprova'].map((n) => [n, segna(n)]));
  return { detto, accesso: { stato: cambia.stato ?? 'pronto', ...azioni } };
}
const apri = (opzioni) => disegnaVista('accesso', [], opzioni);
const tasto = (doc, re) => [...doc.querySelectorAll('main button')].find((b) => re.test(b.textContent || b.getAttribute('aria-label')));
const campo = (doc, nome) => doc.querySelector(`input[name="${nome}"]`);
const invia = async (doc) => { doc.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await passa(); };
const riempi = (doc, email, password) => { campo(doc, 'email').value = email; campo(doc, 'password').value = password; };
const avvisi = (doc) => testoDi(doc.querySelector('form [role="alert"]'));

// ── Prima di entrare ──
test('senza progetto Firebase: "L’accesso arriva presto."', async () => {
  const doc = await apri({});
  assert.match(testoDi(doc.body), /L’accesso arriva presto\./);
  assert.equal(doc.querySelector('form'), null);
  assert.ok(doc.querySelector('h1') && doc.querySelector('a.indietro'));
});

test('mentre Firebase si carica si aspetta; se non si carica si può riprovare', async () => {
  const attesa = await apri(accesso({ stato: 'in-arrivo' }));
  assert.match(testoDi(attesa.querySelector('[role="status"]')), /Un attimo/);
  const a = accesso({ stato: 'guasto' });
  const doc = await apri(a);
  assert.match(testoDi(doc.body), /Non riesco ad aprire l’accesso/);
  tasto(doc, /Riprova/).click();
  assert.deepEqual(a.detto.map(([n]) => n), ['riprova']);
});

test('il modulo: etichette, riempimento automatico e tastiera giusti', async () => {
  const doc = await apri(accesso());
  assert.equal(doc.querySelector('form').noValidate, true, 'i messaggi sono i nostri, in italiano');
  for (const nome of ['email', 'password']) assert.ok(doc.querySelector(`label[for="${campo(doc, nome).id}"]`), nome);
  assert.equal(campo(doc, 'email').getAttribute('autocomplete'), 'username');
  assert.equal(campo(doc, 'email').getAttribute('inputmode'), 'email');
  assert.equal(campo(doc, 'password').type, 'password');
  assert.equal(campo(doc, 'password').getAttribute('autocomplete'), 'current-password');
  assert.equal(doc.querySelector('form button[type="submit"]').textContent, 'Entra');
  assert.ok(tasto(doc, /^Crea account$/) && tasto(doc, /Password dimenticata/));
  tasto(doc, /^Crea account$/).click();
  assert.equal(testoDi(doc.querySelector('h1')), 'Crea account');
  assert.equal(campo(doc, 'password').getAttribute('autocomplete'), 'new-password');
  assert.equal(doc.querySelectorAll('input[type="password"]').length, 1);
  assert.match(testoDi(doc.body), /8 caratteri/);
});

test('vedere la password', async () => {
  const doc = await apri(accesso());
  const occhio = doc.querySelector('button[aria-label="Mostra la password"]');
  riempi(doc, '', PAROLA);
  occhio.click();
  assert.equal(campo(doc, 'password').type, 'text');
  assert.equal(occhio.getAttribute('aria-pressed'), 'true');
  assert.equal(campo(doc, 'password').value, PAROLA);
  occhio.click();
  assert.equal(campo(doc, 'password').type, 'password');
});

test('entra: il tasto si ferma, lo dice, e non parte due volte', async () => {
  let finisci;
  const a = accesso({ entra: () => new Promise((r) => { finisci = r; }) });
  const doc = await apri(a);
  riempi(doc, EMAIL, PAROLA);
  await invia(doc);
  const entra = doc.querySelector('form button[type="submit"]');
  assert.equal(entra.disabled, true);
  assert.match(testoDi(entra), /Entro…/);
  await invia(doc);
  assert.deepEqual(a.detto, [['entra', EMAIL, PAROLA]]);
  finisci();
  await passa();
});

test('gli errori: una frase semplice, e il tasto torna', async () => {
  const casi = [
    ['auth/invalid-credential', /^Email o password sbagliate\.$/], ['auth/wrong-password', /^Email o password sbagliate\.$/],
    ['auth/user-not-found', /^Email o password sbagliate\.$/], ['auth/user-disabled', /^Email o password sbagliate\.$/],
    ['auth/too-many-requests', /Troppi tentativi/], ['auth/network-request-failed', /Non riesco a raggiungere/], ['auth/boh', /Qualcosa è andato storto/],
  ];
  for (const [codice, atteso] of casi) {
    const doc = await apri(accesso({ entra: async () => { throw errore(codice); } }));
    riempi(doc, EMAIL, PAROLA);
    await conOnLine(true, () => invia(doc));
    assert.match(avvisi(doc), atteso, codice);
    assert.doesNotMatch(avvisi(doc), /example|Firebase|auth\//);
    assert.equal(doc.querySelector('form button[type="submit"]').disabled, false);
    assert.equal(campo(doc, 'email').value, EMAIL, 'quello che si è scritto resta');
  }
  const doc = await apri(accesso({ entra: async () => { throw errore('auth/network-request-failed'); } }));
  riempi(doc, EMAIL, PAROLA);
  await conOnLine(false, () => invia(doc));
  assert.match(avvisi(doc), /Sei senza rete/);
});

test('se dalla console non si fanno più account nuovi, lo si dice', async () => {
  const doc = await apri(accesso({ registra: async () => { throw errore('auth/admin-restricted-operation'); } }));
  tasto(doc, /^Crea account$/).click();
  riempi(doc, EMAIL, PAROLA);
  await invia(doc);
  assert.equal(avvisi(doc), 'Non si possono creare nuovi account.');
});

test('campi vuoti o sbagliati: si dice prima di chiedere al server', async () => {
  const a = accesso();
  const doc = await apri(a);
  await invia(doc);
  assert.match(avvisi(doc), /Scrivi la tua email/);
  riempi(doc, 'anna', PAROLA);
  await invia(doc);
  assert.match(avvisi(doc), /Scrivi la tua email/);
  riempi(doc, EMAIL, '');
  await invia(doc);
  assert.match(avvisi(doc), /Scrivi la password/);
  assert.deepEqual(a.detto, []);
});

test('crea account: almeno 8 caratteri, l’email già scritta resta, errori suoi', async () => {
  const a = accesso({ registra: async () => { throw errore('auth/email-already-in-use'); } });
  const doc = await apri(a);
  riempi(doc, EMAIL, '');
  tasto(doc, /^Crea account$/).click();
  assert.equal(campo(doc, 'email').value, EMAIL);
  riempi(doc, EMAIL, '1234567');
  await invia(doc);
  assert.match(avvisi(doc), /almeno 8 caratteri/);
  assert.deepEqual(a.detto, []);
  riempi(doc, EMAIL, PAROLA);
  await invia(doc);
  assert.deepEqual(a.detto, [['registra', EMAIL, PAROLA]]);
  assert.match(avvisi(doc), /C’è già un account con questa email/);
  tasto(doc, /Ho già un account/).click();
  assert.equal(testoDi(doc.querySelector('h1')), 'Accedi');
  assert.equal(campo(doc, 'email').value, EMAIL);
});

test('passando da "Accedi" a "Crea account" e ritorno, il fuoco va al titolo e il nome della pagina cambia', async () => {
  const doc = await apri(accesso());
  for (const [re, titolo] of [[/^Crea account$/, 'Crea account'], [/Ho già un account/, 'Accedi']]) {
    tasto(doc, re).click();
    assert.equal(doc.activeElement, doc.querySelector('h1'));
    assert.equal(testoDi(doc.activeElement), titolo);
    assert.equal(doc.title, `${titolo} · Cantina`);
  }
});

test('password dimenticata: risponde allo stesso modo, che l’email ci sia o no', async () => {
  const frase = 'Se l’indirizzo è registrato, trovi un’email per cambiare la password. Guarda anche nello spam.';
  for (const recupera of [async () => {}, ...['auth/user-not-found', 'auth/too-many-requests', 'auth/invalid-email'].map((c) => async () => { throw errore(c); })]) {
    const a = accesso({ recupera });
    const doc = await apri(a);
    riempi(doc, EMAIL, '');
    tasto(doc, /Password dimenticata/).click();
    await passa();
    assert.deepEqual(a.detto, [['recupera', EMAIL]]);
    assert.match(testoDi(doc.body), new RegExp(frase.replaceAll('.', '\\.')));
  }
  // Senza rete l'email non parte: dire il contrario farebbe aspettare per niente.
  const doc = await apri(accesso({ recupera: async () => { throw errore('auth/network-request-failed'); } }));
  riempi(doc, EMAIL, '');
  tasto(doc, /Password dimenticata/).click();
  await passa();
  assert.doesNotMatch(testoDi(doc.body), /Se l’indirizzo è registrato/);
  riempi(doc, '', '');
  tasto(doc, /Password dimenticata/).click();
  assert.match(avvisi(doc), /Scrivi la tua email/);
});

test('email e password non finiscono in console, nell’indirizzo o nella memoria del telefono', async () => {
  const detto = [];
  const veri = { ...console };
  for (const m of ['log', 'warn', 'error', 'info']) console[m] = (...a) => detto.push(a.map((x) => x?.stack ?? String(x)).join(' '));
  try {
    const doc = await apri(accesso({ entra: async () => { throw errore('auth/boh'); } }));
    riempi(doc, EMAIL, PAROLA);
    await invia(doc);
  } finally { Object.assign(console, veri); }
  const fuori = `${detto.join(' ')} ${location.href} ${JSON.stringify(history.state)} ${JSON.stringify({ ...localStorage })}`;
  assert.doesNotMatch(fuori, /anna|una-parola/);
});

// ── Dopo ──
const UTENTE = { uid: 'abc', email: EMAIL };

test('negato: il codice personale, da copiare e mandare', async () => {
  const doc = await apri({ utente: { uid: 'abc' }, casa: { negato: true } });
  assert.match(doc.body.textContent, /Il tuo codice personale: abc/);
  assert.match(testoDi(doc.body), /Mandalo a chi gestisce l’app/);
  assert.equal(tasto(doc, /Crea la casa/), undefined);
});

test('copia: lo dice; se non si può, il codice si seleziona', async () => {
  const doc = await apri({ ...accesso(), utente: UTENTE, casa: { negato: true } });
  const copiati = [];
  const con = async (clipboard) => {
    const vero = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true });
    try { tasto(doc, /Copia|Copiato/).click(); await passa(); } finally { Object.defineProperty(globalThis, 'navigator', vero); }
  };
  await con({ writeText: async (t) => { copiati.push(t); } });
  assert.deepEqual(copiati, ['abc']);
  assert.match(testoDi(doc.querySelector('main')), /Copiato/);
  for (const rotta of [undefined, { writeText: async () => { throw new Error('NotAllowedError'); } }]) {
    await con(rotta);
    assert.equal(window.getSelection().toString(), 'abc');
    assert.match(testoDi(doc.querySelector('main')), /Tieni premuto sul codice/);
  }
});

test('senza casa: il codice per chi ce l’ha già si vede subito, prima di "Crea la casa"', async () => {
  const doc = await apri({ ...accesso(), utente: UTENTE, casa: null });
  const testo = testoDi(doc.body);
  assert.match(testo, /L’altra persona ha già la casa\? ?Mandale questo codice/);
  assert.match(testo, /Il tuo codice personale: abc/);
  assert.ok(tasto(doc, /^Copia$/));
  assert.ok(testo.indexOf('abc') < testo.indexOf('Crea la casa'));
  assert.ok(!tasto(doc, /Crea la casa/).classList.contains('primario'), 'è la seconda strada');
});

test('senza casa: si crea; se non si può, si dice che la crea l’altra persona, e il codice resta', async () => {
  const a = accesso({ creaCasa: async () => { throw errore('permission-denied'); } });
  const doc = await apri({ ...a, utente: UTENTE, casa: null });
  campo(doc, 'nome').value = 'Anna';
  tasto(doc, /Crea la casa/).click();
  assert.equal(tasto(doc, /Creo la casa/).disabled, true);
  await passa();
  assert.deepEqual(a.detto, [['creaCasa', 'Anna']]);
  assert.match(testoDi(doc.activeElement), /La casa la crea l’altra persona/);
  assert.equal(testoDi(doc.body).match(/Il tuo codice personale: abc/g).length, 1, 'serve a chi lo aggiunge');
  assert.equal(tasto(doc, /Crea la casa/), undefined);
  const giu = await apri({ ...accesso({ creaCasa: async () => { throw errore('unavailable'); } }), utente: UTENTE, casa: null });
  tasto(giu, /Crea la casa/).click();
  await passa();
  assert.doesNotMatch(testoDi(giu.body), /la crea l’altra persona/);
  assert.ok(tasto(giu, /Crea la casa/), 'si può riprovare');
});

test('rete assente, guasto e attesa non fanno mai vedere il codice né "Crea la casa"', async () => {
  for (const [casa, atteso] of [[{ senzaRete: true }, /Serve la rete la prima volta/], [{ errore: true }, /Non riesco a leggere la casa/], [{ attesa: true }, /Un attimo/]]) {
    const doc = await apri({ ...accesso(), utente: UTENTE, casa });
    assert.match(testoDi(doc.body), atteso);
    assert.doesNotMatch(testoDi(doc.body), /codice personale|Crea la casa/);
    assert.ok(tasto(doc, /^Esci$/));
  }
});

test('se l’archivio non si apre si vede il guasto, non un’attesa senza fine; e si può uscire', async () => {
  const a = accesso({ stato: 'guasto' });
  const doc = await apri({ ...a, utente: UTENTE, casa: { attesa: true } });
  assert.match(testoDi(doc.body), /Non riesco ad aprire i dati della casa/);
  assert.doesNotMatch(testoDi(doc.body), /Un attimo|codice personale|Crea la casa/);
  assert.ok(tasto(doc, /^Esci$/));
  tasto(doc, /Riprova/).click();
  assert.deepEqual(a.detto.map(([n]) => n), ['riprova']);
});

test('nella casa da soli: un collegamento porta dove si aggiunge l’altra persona; in due non c’è', async () => {
  const aggiungi = (doc) => [...doc.querySelectorAll('main a')].find((a) => /Aggiungi l’altra persona/.test(a.textContent));
  const sola = await apri({ ...accesso(), utente: UTENTE, casa: { id: 'c', membri: ['abc'] } });
  assert.equal(aggiungi(sola).getAttribute('href'), '#info');
  assert.ok(sola.querySelector('.riquadro').contains(aggiungi(sola)), 'accanto a "Per ora ci sei solo tu"');
  assert.equal(aggiungi(await apri({ ...accesso(), utente: UTENTE, casa: { id: 'c', membri: ['abc', 'def'] } })), undefined);
});

test('nella casa: quanti si è, e chi è entrato', async () => {
  const sola = await apri({ ...accesso(), utente: UTENTE, casa: { id: 'c', membri: ['abc'] } });
  assert.match(testoDi(sola.body), /per ora ci sei solo tu/i);
  assert.match(testoDi(sola.body), /anna@example\.com/);
  const due = await apri({ ...accesso(), utente: UTENTE, casa: { id: 'c', membri: ['abc', 'def'] } });
  assert.match(testoDi(due.body), /siete in due/i);
});

test('il proprio nome: si scrive, si salva, e il tasto dice se è salvato', async () => {
  const salvati = [];
  const archivio = { salvaNome: async (...x) => { salvati.push(x); } };
  const doc = await apri({ ...accesso(), archivio, utente: UTENTE, casa: { id: 'c', membri: ['abc', 'def'], nomi: { def: 'Dora' } } });
  assert.equal(campo(doc, 'nome').maxLength, 20);
  assert.equal(tasto(doc, /^Salva$/).disabled, true, 'niente da salvare');
  const scrivi = (t) => { campo(doc, 'nome').value = t; campo(doc, 'nome').dispatchEvent(new window.Event('input')); };
  scrivi('  Anna ');
  assert.equal(tasto(doc, /^Salva$/).disabled, false);
  await invia(doc);
  assert.deepEqual(salvati, [['c', 'abc', 'Anna']]);
  assert.ok(tasto(doc, /^Salvato$/));
  scrivi('Anna M');
  assert.ok(tasto(doc, /^Salva$/));
  const rotto = await apri({ ...accesso(), archivio: { salvaNome: async () => { throw errore('x'); } }, utente: UTENTE, casa: { id: 'c', membri: ['abc'], nomi: { abc: 'Anna' } } });
  assert.equal(campo(rotto, 'nome').value, 'Anna');
  assert.ok(tasto(rotto, /^Salvato$/));
  campo(rotto, 'nome').value = 'Altro';
  campo(rotto, 'nome').dispatchEvent(new window.Event('input'));
  const vera = console.error;
  console.error = (...x) => assert.doesNotMatch(x.join(' '), /example/);
  try { await invia(rotto); } finally { console.error = vera; }
  assert.match(avvisi(rotto), /Non sono riuscito a salvare/);
  assert.ok(tasto(rotto, /^Salva$/));
});

test('esci: subito se è tutto salvato, se no chiede', async () => {
  const a = accesso({ inSospeso: async () => false });
  const doc = await apri({ ...a, utente: UTENTE, casa: { id: 'c', membri: ['abc'] } });
  tasto(doc, /^Esci$/).click();
  await passa();
  assert.deepEqual(a.detto.map(([n]) => n), ['inSospeso', 'esci']);

  const b = accesso({ inSospeso: async () => true });
  const due = await apri({ ...b, utente: UTENTE, casa: { id: 'c', membri: ['abc'] } });
  tasto(due, /^Esci$/).click();
  await passa();
  assert.deepEqual(b.detto.map(([n]) => n), ['inSospeso']);
  assert.match(testoDi(due.body), /non sono ancora arrivate/);
  tasto(due, /Resta/).click();
  assert.ok(tasto(due, /^Esci$/));
  tasto(due, /^Esci$/).click();
  await passa();
  tasto(due, /Esci lo stesso/).click();
  await passa();
  assert.equal(b.detto.at(-1)[0], 'esci');
});

test('un’email strana resta testo', async () => {
  const doc = await apri({ ...accesso(), utente: { uid: 'abc', email: '<img src=x>@example.com' }, casa: null });
  assert.equal(doc.querySelector('main img'), null);
});
