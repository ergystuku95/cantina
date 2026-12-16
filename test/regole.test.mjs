// Prova delle regole di Firestore sull'emulatore (project id "demo-": non tocca nulla di reale).
// Si salta da sola se l'emulatore non e' raggiungibile; per lanciarla: npm run test:regole
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { FIRESTORE, regoleCon, saltaSeSpento } from './aiuti-emulatore.mjs';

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
