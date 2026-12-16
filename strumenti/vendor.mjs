// Prepara vendor/, le librerie che l'app carica nel browser: npm run vendor.
// Si lancia a mano quando cambia una versione in package.json; il risultato si committa (su GitHub non c'è build).
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = fileURLToPath(new URL('..', import.meta.url));
const VENDOR = join(RADICE, 'vendor');
const OCR = join(VENDOR, 'tesseract');
const MODULI = join(RADICE, 'node_modules');

// Solo quello che usa l'app: accesso con email e password, e Firestore con la copia offline.
const FIREBASE = `
  export { initializeApp } from 'firebase/app';
  export { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword,
    createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, connectAuthEmulator } from 'firebase/auth';
  export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, terminate,
    clearIndexedDbPersistence, waitForPendingWrites, setLogLevel, collection, doc, query, where, getDocFromCache, getDocFromServer,
    getDocs, getDocsFromCache, onSnapshot, setDoc, updateDoc, deleteDoc, runTransaction, arrayUnion, increment, serverTimestamp } from 'firebase/firestore';
`;
// Codici a barre: solo quelli a una dimensione (EAN, UPC).
const ZXING = `
  export { BrowserMultiFormatOneDReader, BarcodeFormat } from '@zxing/browser';
  export { DecodeHintType } from '@zxing/library';
`;

// Lettura dell'etichetta. Il worker, se gli si dà una cartella, può chiedere anche il core "relaxedsimd", che qui non c'è:
// in corePath va indicato il file, simd-lstm oppure lstm se manca SIMD.
const FILE_OCR = [
  ['tesseract.js/dist', 'tesseract.esm.min.js'],
  ['tesseract.js/dist', 'worker.min.js'],
  ['tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core', 'tesseract-core-lstm.wasm.js'],
];
const PACCHETTI_OCR = ['tesseract.js', 'tesseract.js-core', 'bmp-js', 'idb-keyval', 'is-url', 'regenerator-runtime', 'wasm-feature-detect', 'zlibjs'];
const MODELLO = {
  url: 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/ita.traineddata',
  sha256: 'b8f89e1e785118dac4d51ae042c029a64edb5c3ee42ef73027a6d412748d8827',
};

async function impacchetta(nome, contents) {
  const { metafile } = await build({
    stdin: { contents, resolveDir: RADICE }, outfile: join(VENDOR, nome),
    bundle: true, minify: true, format: 'esm', platform: 'browser', target: 'safari17', legalComments: 'none', metafile: true,
  });
  const pacchetti = Object.keys(metafile.inputs).map((f) => f.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean);
  return [...new Set(pacchetti)].sort();
}

async function modello() {
  const file = join(OCR, 'ita.traineddata');
  const impronta = (b) => createHash('sha256').update(b).digest('hex');
  if (existsSync(file) && impronta(readFileSync(file)) === MODELLO.sha256) return;
  const r = await fetch(MODELLO.url);
  if (!r.ok) throw new Error(`Modello italiano: risposta ${r.status}`);
  const corpo = Buffer.from(await r.arrayBuffer());
  if (impronta(corpo) !== MODELLO.sha256) throw new Error('Modello italiano: il file scaricato non è quello atteso');
  writeFileSync(file, corpo);
}

/** Nome, versione e licenza di ogni pacchetto, poi i testi (quelli uguali una volta sola). */
function licenze(gruppi) {
  const righe = ['Librerie incluse in questa cartella', ''];
  const testi = new Map();
  for (const [file, pacchetti] of gruppi) {
    righe.push(file);
    for (const p of pacchetti) {
      const { version, license } = JSON.parse(readFileSync(join(MODULI, p, 'package.json'), 'utf8'));
      righe.push(`  ${p} ${version} (${license})`);
      const nomeFile = readdirSync(join(MODULI, p)).find((f) => /^licen[cs]e/i.test(f));
      if (!nomeFile) continue;
      const testo = readFileSync(join(MODULI, p, nomeFile), 'utf8').replace(/\r/g, '').trim();
      const chiave = license === 'Apache-2.0' ? 'Apache-2.0' : testo;
      if (testi.has(chiave)) testi.get(chiave).di.push(p);
      else testi.set(chiave, { di: [p], testo });
    }
    righe.push('');
  }
  righe.push('tesseract/ita.traineddata (Apache-2.0), da tesseract-ocr/tessdata_fast 4.1.0', '');
  for (const [chiave, { di, testo }] of testi) {
    righe.push('='.repeat(80), chiave === 'Apache-2.0' ? 'Tutti i pacchetti Apache-2.0' : di.join(', '), '='.repeat(80), '', testo, '');
  }
  return `${righe.join('\n').trimEnd()}\n`;
}

mkdirSync(OCR, { recursive: true });
const gruppi = [['firebase.js', await impacchetta('firebase.js', FIREBASE)], ['zxing.js', await impacchetta('zxing.js', ZXING)]];
for (const [cartella, f] of FILE_OCR) copyFileSync(join(MODULI, cartella, f), join(OCR, f));
gruppi.push(['tesseract/', PACCHETTI_OCR]);
await modello();
writeFileSync(join(VENDOR, 'LICENZE.txt'), licenze(gruppi));

for (const f of readdirSync(VENDOR, { recursive: true }).sort()) {
  const s = statSync(join(VENDOR, f));
  if (s.isFile()) console.log(`${(s.size / 1024).toFixed(0).padStart(6)} KB  ${f}`);
}
