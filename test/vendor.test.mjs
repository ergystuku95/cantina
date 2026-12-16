import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';

const pacchetto = JSON.parse(readFileSync('package.json', 'utf8'));
const esportati = (file) => {
  const t = readFileSync(file, 'utf8');
  return t.slice(t.lastIndexOf('export{')).match(/\{([^}]*)\}/)[1].split(',').map((x) => x.split(' as ').pop().trim());
};

test('versioni esatte', () => {
  for (const [nome, v] of Object.entries({ ...pacchetto.dependencies, ...pacchetto.devDependencies })) assert.match(v, /^\d+\.\d+\.\d+$/, nome);
});

test('firebase.js: solo accesso e Firestore', () => {
  const nomi = esportati('vendor/firebase.js');
  for (const x of ['initializeApp', 'initializeAuth', 'indexedDBLocalPersistence', 'onAuthStateChanged', 'signInWithEmailAndPassword',
    'createUserWithEmailAndPassword', 'sendPasswordResetEmail', 'signOut', 'initializeFirestore', 'persistentLocalCache',
    'persistentMultipleTabManager', 'onSnapshot', 'query', 'where', 'setDoc', 'updateDoc', 'deleteDoc']) assert.ok(nomi.includes(x), x);
  assert.ok(nomi.length < 30);
});

test('zxing.js: lettore di codici a barre', () => {
  assert.deepEqual(esportati('vendor/zxing.js').sort(), ['BarcodeFormat', 'BrowserMultiFormatOneDReader', 'DecodeHintType']);
});

test('tesseract: worker, due core e il modello italiano che ci aspettiamo', () => {
  for (const f of ['tesseract.esm.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js']) {
    assert.ok(statSync(`vendor/tesseract/${f}`).size > 50_000, f);
  }
  const sha = createHash('sha256').update(readFileSync('vendor/tesseract/ita.traineddata')).digest('hex');
  assert.equal(sha, 'b8f89e1e785118dac4d51ae042c029a64edb5c3ee42ef73027a6d412748d8827');
  assert.ok(readFileSync('sw.js', 'utf8').includes(`'cantina-ocr-${pacchetto.devDependencies['tesseract.js']}'`));
});

test('LICENZE.txt nomina ogni libreria con la sua versione', () => {
  const t = readFileSync('vendor/LICENZE.txt', 'utf8');
  for (const n of ['firebase', '@zxing/browser', '@zxing/library', 'tesseract.js', 'tesseract.js-core']) {
    assert.ok(t.includes(`${n} ${pacchetto.devDependencies[n]}`), n);
  }
  assert.match(t, /ita\.traineddata.*Apache-2\.0/);
  assert.match(t, /Apache License/);
});
