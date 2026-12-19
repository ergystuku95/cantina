// Prova delle regole di Firestore sull'emulatore (project id "demo-": non tocca nulla di reale).
// Si salta da sola se l'emulatore non e' raggiungibile; per lanciarla: npm run test:regole
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { conElenco, FIRESTORE, regoleCon, saltaSeSpento } from './aiuti-emulatore.mjs';

// Il testo delle regole per le prove: senza emulatore.
const VERE = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const RIGA = /function elenco\(\) \{ return \[[^\]]*\]; \}/g;
const senzaElenco = (testo) => testo.replace(RIGA, '');

test('le prove mettono il loro elenco() qualunque ci sia nel file: un uid o due', () => {
  const conUno = conElenco(VERE, ['anna']);
  assert.deepEqual(conUno.match(RIGA), ["function elenco() { return ['anna']; }"]);
  assert.equal(senzaElenco(conUno), senzaElenco(VERE), 'il resto del file non cambia');
  const conDue = conElenco(VERE, ['uidPrimoDiProva000000000001', 'uidSecondoDiProva00000000002']); // come quando ci saranno i due codici veri
  assert.deepEqual(conDue.match(RIGA), ["function elenco() { return ['uidPrimoDiProva000000000001', 'uidSecondoDiProva00000000002']; }"]);
  assert.equal(conElenco(conDue, ['anna', 'dora']), conElenco(VERE, ['anna', 'dora']));
  assert.equal(conElenco(conDue, ['anna']), conUno);
  assert.equal(conElenco(conUno, ['anna', 'dora']), conElenco(VERE, ['anna', 'dora']));
  assert.deepEqual(conElenco(VERE, ['a$&b']).match(RIGA), ["function elenco() { return ['a$&b']; }"], 'gli uid entrano come sono');
});

test('elenco() che manca o che compare due volte: errore chiaro', () => {
  const riga = VERE.match(RIGA)[0];
  assert.throws(() => conElenco(VERE.replace(riga, 'function lista() { return []; }'), ['anna']), /elenco\(\).*trovate 0/);
  assert.throws(() => conElenco(VERE.replace(riga, `${riga}\n    ${riga}`), ['anna']), /elenco\(\).*trovate 2/);
  assert.throws(() => conElenco(VERE.replace(riga, `${riga}\n    function elenco() {\n      return [];\n    }`), ['anna']), /elenco\(\).*trovate 2/);
});

const saltare = await saltaSeSpento(FIRESTORE);

let env;
before(async () => {
  if (saltare) return;
  env = await initializeTestEnvironment({
    projectId: 'demo-cantina',
    firestore: { ...FIRESTORE, rules: regoleCon('anna', 'dora') },
  });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => { if (env) await env.clearFirestore(); });

const db = (uid) => env.authenticatedContext(uid).firestore();
const semina = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const casa = (membri) => semina((d) => setDoc(doc(d, 'case/c1'), { membri }));

test('estraneo: non legge ne crea la casa ne il proprio profilo', { skip: saltare }, async () => {
  await casa(['anna']);
  const e = db('estraneo');
  await assertFails(getDoc(doc(e, 'case/c1')));
  await assertFails(setDoc(doc(e, 'case/c2'), { membri: ['estraneo'] }));
  await assertFails(getDoc(doc(e, 'utenti/estraneo')));
  await assertFails(setDoc(doc(e, 'utenti/estraneo'), { x: 1 }));
});

test('anna crea la casa solo con se stesso; dora non puo crearla', { skip: saltare }, async () => {
  await assertSucceeds(setDoc(doc(db('anna'), 'case/c1'), { membri: ['anna'] }));
  await env.clearFirestore();
  await assertFails(setDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora'] }));
  await assertFails(setDoc(doc(db('dora'), 'case/c1'), { membri: ['dora'] }));
});

test('dora non legge i vini finche anna non la aggiunge; dopo si', { skip: saltare }, async () => {
  await casa(['anna']);
  await semina((d) => setDoc(doc(d, 'case/c1/vini/x'), { nome: 'prova' }));
  await assertFails(getDoc(doc(db('dora'), 'case/c1/vini/x')));
  await assertSucceeds(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora'] }));
  await assertSucceeds(getDoc(doc(db('dora'), 'case/c1/vini/x')));
});

test('dora non toglie anna dai membri; nessuno cancella la casa', { skip: saltare }, async () => {
  await casa(['anna', 'dora']);
  await assertFails(updateDoc(doc(db('dora'), 'case/c1'), { membri: ['dora'] }));
  await assertFails(deleteDoc(doc(db('anna'), 'case/c1')));
  await assertFails(deleteDoc(doc(db('dora'), 'case/c1')));
});

test('assaggi: dora crea solo con autore dora; legge ma non tocca quelli di anna', { skip: saltare }, async () => {
  await casa(['anna', 'dora']);
  await semina((d) => setDoc(doc(d, 'case/c1/assaggi/a1'), { autore: 'anna', voto: 4 }));
  const dora = db('dora');
  await assertSucceeds(getDoc(doc(dora, 'case/c1/assaggi/a1')));
  await assertSucceeds(setDoc(doc(dora, 'case/c1/assaggi/a2'), { autore: 'dora', voto: 5 }));
  await assertFails(setDoc(doc(dora, 'case/c1/assaggi/a3'), { autore: 'anna', voto: 5 }));
  await assertFails(updateDoc(doc(dora, 'case/c1/assaggi/a1'), { voto: 1 }));
  await assertFails(deleteDoc(doc(dora, 'case/c1/assaggi/a1')));
  await assertSucceeds(deleteDoc(doc(dora, 'case/c1/assaggi/a2')));
});

test('in elenco ma non membro: dora non legge ne scrive vini e assaggi della casa di anna', { skip: saltare }, async () => {
  await casa(['anna']);
  await semina((d) => setDoc(doc(d, 'case/c1/vini/x'), { nome: 'prova' }));
  await semina((d) => setDoc(doc(d, 'case/c1/assaggi/a1'), { autore: 'anna', voto: 4 }));
  const dora = db('dora');
  await assertFails(setDoc(doc(dora, 'case/c1/vini/y'), { nome: 'suo' }));
  await assertFails(updateDoc(doc(dora, 'case/c1/vini/x'), { nome: 'cambiato' }));
  await assertFails(deleteDoc(doc(dora, 'case/c1/vini/x')));
  await assertFails(getDoc(doc(dora, 'case/c1/assaggi/a1')));
  await assertFails(setDoc(doc(dora, 'case/c1/assaggi/a2'), { autore: 'dora', voto: 5 }));
  await assertFails(updateDoc(doc(dora, 'case/c1/assaggi/a1'), { voto: 1 }));
  await assertFails(deleteDoc(doc(dora, 'case/c1/assaggi/a1')));
});

test('estraneo: non scrive vini, nemmeno se nella casa ci fosse il suo uid', { skip: saltare }, async () => {
  await casa(['anna']);
  await semina((d) => setDoc(doc(d, 'case/c1/vini/x'), { nome: 'prova' }));
  const e = db('estraneo');
  await assertFails(setDoc(doc(e, 'case/c1/vini/y'), { nome: 'suo' }));
  await assertFails(updateDoc(doc(e, 'case/c1/vini/x'), { nome: 'cambiato' }));
  await assertFails(deleteDoc(doc(e, 'case/c1/vini/x')));
  await casa(['anna', 'estraneo']); // un uid tolto dall'elenco resta tra i membri: non basta
  await assertFails(getDoc(doc(e, 'case/c1/vini/x')));
  await assertFails(setDoc(doc(e, 'case/c1/vini/y'), { nome: 'suo' }));
  await assertFails(updateDoc(doc(e, 'case/c1/vini/x'), { nome: 'cambiato' }));
  await assertFails(setDoc(doc(e, 'case/c1/assaggi/a1'), { autore: 'estraneo', voto: 5 }));
});

test('assaggi: nessuno cambia l\'autore, ne del proprio ne di quello di un altro', { skip: saltare }, async () => {
  await casa(['anna', 'dora']);
  await semina((d) => setDoc(doc(d, 'case/c1/assaggi/a1'), { autore: 'anna', voto: 4 }));
  await assertFails(updateDoc(doc(db('anna'), 'case/c1/assaggi/a1'), { autore: 'dora' }));
  await assertFails(updateDoc(doc(db('dora'), 'case/c1/assaggi/a1'), { autore: 'dora' }));
  await assertFails(setDoc(doc(db('dora'), 'case/c1/assaggi/a1'), { autore: 'dora', voto: 1 }));
  await assertSucceeds(updateDoc(doc(db('anna'), 'case/c1/assaggi/a1'), { voto: 5 }));
});

test('membri senza doppioni', { skip: saltare }, async () => {
  await casa(['anna']);
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'anna'] }));
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora', 'dora'] }));
  await casa(['anna', 'dora']);
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora', 'dora'] }));
  await assertSucceeds(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora'] }));
});

test('membri deve essere una lista', { skip: saltare }, async () => {
  await assertFails(setDoc(doc(db('anna'), 'case/c2'), { membri: 'anna' }));
  await assertFails(setDoc(doc(db('anna'), 'case/c2'), { membri: { 0: 'anna' } }));
  await casa(['anna']);
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: 'anna' }));
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: { 0: 'anna', 1: 'dora' } }));
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: null }));
});

test('un terzo membro no: chi non e in elenco', { skip: saltare }, async () => {
  await casa(['anna', 'dora']);
  await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora', 'estraneo'] }));
  await assertFails(updateDoc(doc(db('dora'), 'case/c1'), { membri: ['anna', 'dora', 'estraneo'] }));
});

test('nessuno legge o scrive utenti/, nemmeno il proprietario', { skip: saltare }, async () => {
  await semina((d) => setDoc(doc(d, 'utenti/anna'), { x: 1 }));
  for (const uid of ['anna', 'dora', 'estraneo']) {
    const d = db(uid);
    await assertFails(getDoc(doc(d, `utenti/${uid}`)));
    await assertFails(setDoc(doc(d, `utenti/${uid}`), { x: 2 }));
    await assertFails(getDoc(doc(d, 'utenti/anna')));
    await assertFails(updateDoc(doc(d, 'utenti/anna'), { x: 2 }));
    await assertFails(deleteDoc(doc(d, 'utenti/anna')));
  }
});

/** Un'altra prova con un altro elenco(), su un altro progetto dell'emulatore per non toccare le regole di sopra. */
async function conAltroElenco(projectId, uid, prova) {
  const altro = await initializeTestEnvironment({ projectId, firestore: { ...FIRESTORE, rules: regoleCon(...uid) } });
  try {
    await altro.clearFirestore();
    await prova((u) => altro.authenticatedContext(u).firestore(), (membri) => altro.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'case/c1'), { membri })));
  } finally { await altro.cleanup(); }
}

test('con un uid solo in elenco(): anna crea la casa e nessun altro ci entra', { skip: saltare }, async () => {
  await conAltroElenco('demo-elenco-uno', ['anna'], async (db) => {
    await assertSucceeds(setDoc(doc(db('anna'), 'case/c1'), { membri: ['anna'] }));
    await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora'] }));
    await assertFails(getDoc(doc(db('dora'), 'case/c1')));
    await assertFails(setDoc(doc(db('dora'), 'case/c2'), { membri: ['dora'] }));
  });
});

test('un terzo membro no anche se fosse in elenco: al massimo 2', { skip: saltare }, async () => {
  await conAltroElenco('demo-elenco-tre', ['anna', 'dora', 'zeta'], async (db, casa) => {
    await casa(['anna']);
    await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora', 'zeta'] }));
    await assertSucceeds(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora'] }));
    await assertFails(updateDoc(doc(db('anna'), 'case/c1'), { membri: ['anna', 'dora', 'zeta'] }));
    await assertFails(updateDoc(doc(db('dora'), 'case/c1'), { membri: ['anna', 'dora', 'zeta'] }));
  });
});
