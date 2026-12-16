// L'accesso: prima con un Firebase finto, poi (se è acceso) contro l'emulatore di Auth con il file di vendor/ che usa l'app.
import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as SDK from '../vendor/firebase.js';
import { accedi, avvia, esci, inSospeso, osservaUtente, preparaCopia, recuperaPassword, registrati } from '../js/firebase.js';
import { AUTH, finche, PORTA_AUTH, saltaSeSpento } from './aiuti-emulatore.mjs';

const CONFIG = { projectId: 'demo-cantina', apiKey: 'demo' };

/** Un Firebase finto che tiene il diario delle chiamate. */
function finto({ cancella = async () => {}, attese = () => Promise.resolve() } = {}) {
  const diario = [];
  let n = 0;
  const segna = (nome, r) => (...a) => { diario.push(nome); return typeof r === 'function' ? r(...a) : r; };
  const sdk = {
    setLogLevel: (livello) => { sdk.livello = livello; }, initializeApp: () => 'app', initializeAuth: (app, o) => { sdk.opzioni = o; return {}; },
    indexedDBLocalPersistence: 'idb', browserLocalPersistence: 'local',
    persistentLocalCache: () => 'disco', persistentMultipleTabManager: () => 'schede',
    initializeFirestore: (app, { localCache = 'memoria' }) => { diario.push(`apre ${localCache}`); return { n: ++n, localCache }; },
    connectAuthEmulator: segna('auth finto'), connectFirestoreEmulator: segna('firestore finto'),
    signOut: segna('esce', async () => {}), terminate: segna('chiude', async () => {}),
    clearIndexedDbPersistence: segna('cancella', cancella), waitForPendingWrites: attese,
  };
  return { sdk, diario };
}

function conMemoria(iniziale = {}) {
  const m = new Map(Object.entries(iniziale));
  globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  return m;
}

test('avvia: accesso che resta, copia su disco, emulatori solo se chiesti', () => {
  conMemoria();
  const { sdk, diario } = finto();
  const legame = avvia({ config: CONFIG }, sdk);
  assert.deepEqual(sdk.opzioni, { persistence: ['idb', 'local'] });
  assert.equal(sdk.livello, 'error', 'negli avvisi di Firestore ci sono gli uid e i dati scritti');
  assert.equal(legame.auth.languageCode, 'it', 'le email di Firebase arrivano in italiano');
  assert.deepEqual(diario, ['apre disco']);
  const prova = finto();
  avvia({ config: CONFIG, emulatori: { auth: 'http://127.0.0.1:1', firestore: ['127.0.0.1', 2] } }, prova.sdk);
  assert.deepEqual(prova.diario.sort(), ['apre disco', 'auth finto', 'firestore finto']);
});

test('la copia locale di un altro si cancella prima di leggerla; la propria resta', async () => {
  const m = conMemoria();
  const { sdk, diario } = finto();
  const legame = avvia({ config: CONFIG }, sdk);
  await preparaCopia('uno');
  const suo = legame.db;
  diario.length = 0;
  await preparaCopia('due');
  assert.deepEqual(diario, ['chiude', 'cancella', 'apre disco']);
  assert.notEqual(legame.db, suo);
  assert.deepEqual([...m.values()], ['due']);
});

test('all’avvio la propria copia si apre com’è', async () => {
  conMemoria({ 'cantina-copia-di': 'uno' });
  const { sdk, diario } = finto();
  avvia({ config: CONFIG }, sdk);
  await preparaCopia('uno');
  assert.deepEqual(diario, ['apre disco']);
});

// Cancellare la copia in una scheda chiude il Firestore delle altre, che non lo sanno.
test('chi rientra dopo essere uscito da un’altra scheda non riusa il Firestore di prima, e non cancella la copia che l’altra sta usando', async () => {
  const m = conMemoria({ 'cantina-copia-di': 'uno' });
  for (const chi of ['uno', 'due']) {
    m.set('cantina-copia-di', 'uno');
    const { sdk, diario } = finto();
    const legame = avvia({ config: CONFIG }, sdk);
    await preparaCopia('uno');
    const vecchio = legame.db;
    m.set('cantina-copia-di', chi); // l'altra scheda: esce, cancella, rientra
    diario.length = 0;
    await preparaCopia(chi);
    assert.notEqual(legame.db, vecchio);
    assert.deepEqual(diario, ['chiude', 'apre disco'], chi);
  }
});

test('esci: prima si esce, poi si cancella la copia, e di chi c’era non resta il nome', async () => {
  const m = conMemoria();
  const { sdk, diario } = finto();
  avvia({ config: CONFIG }, sdk);
  await preparaCopia('uno');
  diario.length = 0;
  await esci();
  assert.deepEqual(diario, ['esce', 'chiude', 'cancella', 'apre disco']);
  assert.equal(m.size, 0);
  diario.length = 0;
  m.set('cantina-copia-di', 'uno');
  await preparaCopia('uno');
  assert.deepEqual(diario, [], 'quello appena aperto va bene');
});

test('se la copia non si cancella, quella vecchia non si apre: si lavora in memoria e si riprova la volta dopo', async () => {
  const m = conMemoria();
  for (const cancella of [async () => { throw new Error('bloccato'); }, () => new Promise(() => {})]) {
    m.clear();
    m.set('cantina-copia-di', 'uno');
    const { sdk, diario } = finto({ cancella });
    const legame = avvia({ config: CONFIG }, sdk);
    await preparaCopia('due', 20);
    assert.equal(legame.db.localCache, 'memoria');
    assert.deepEqual(diario, ['apre disco', 'chiude', 'cancella', 'apre memoria']);
    assert.deepEqual([...m.values()], ['uno']);
  }
});

test('inSospeso: vero se il server non ha ancora tutto', async () => {
  conMemoria();
  avvia({ config: CONFIG }, finto().sdk);
  assert.equal(await inSospeso(20), false);
  avvia({ config: CONFIG }, finto({ attese: () => new Promise(() => {}) }).sdk);
  assert.equal(await inSospeso(20), true);
  avvia({ config: CONFIG }, finto({ attese: () => Promise.reject(new Error('x')) }).sdk);
  assert.equal(await inSospeso(20), true, 'nel dubbio si chiede');
  avvia({ config: CONFIG }, finto({ attese: () => { throw new Error('chiuso da un’altra scheda'); } }).sdk);
  assert.equal(await inSospeso(20), true);
});

const skip = await saltaSeSpento(PORTA_AUTH);
describe('accesso contro l’emulatore', { skip }, () => {
  const email = `prova-${randomUUID()}@example.com`;
  const password = randomUUID();
  const visti = [];
  before(() => {
    conMemoria();
    // Qui interessa solo Auth: Firestore nel file per il browser non parte in Node.
    avvia({ config: CONFIG, emulatori: { auth: AUTH, firestore: ['127.0.0.1', 1] } }, { ...SDK, ...finto().sdk,
      initializeApp: SDK.initializeApp, initializeAuth: SDK.initializeAuth, connectAuthEmulator: SDK.connectAuthEmulator, signOut: SDK.signOut,
      indexedDBLocalPersistence: SDK.indexedDBLocalPersistence, browserLocalPersistence: SDK.browserLocalPersistence });
    osservaUtente((u) => visti.push(u));
  });

  test('crea l’account, esce, rientra', async () => {
    await finche(() => visti.length);
    assert.equal(visti[0], null);
    await registrati(` ${email} `, password);
    await finche(() => visti.at(-1));
    assert.deepEqual(Object.keys(visti.at(-1)).sort(), ['email', 'uid'], 'del resto l’app non sa niente');
    assert.equal(visti.at(-1).email, email);
    await esci();
    await finche(() => visti.at(-1) === null);
    await accedi(email, password);
    await finche(() => visti.at(-1)?.email === email);
    await esci();
  });

  test('gli errori hanno il codice che la pagina sa spiegare', async () => {
    await assert.rejects(accedi(email, 'sbagliata'), (e) => ['auth/invalid-credential', 'auth/wrong-password'].includes(e.code));
    await assert.rejects(registrati(email, password), { code: 'auth/email-already-in-use' });
    await recuperaPassword(email);
  });
});
