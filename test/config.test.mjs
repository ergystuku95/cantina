import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firebaseConfig, scegliConfig } from '../js/config.js';

const VERA = { projectId: 'esempio' };
const scegli = (u, config) => scegliConfig(new URL(u), config);

test('senza progetto Firebase non c’è accesso', () => {
  assert.equal(scegli('https://example.github.io/cantina/', null), null);
  assert.equal(scegli('http://localhost:8080/', null), null);
});

test('?emulatore=1 vale solo su questo computer, con un progetto demo-', () => {
  for (const u of ['http://localhost:8080/?emulatore=1', 'http://127.0.0.1:8080/?sw=1&emulatore=1#home']) {
    for (const config of [null, VERA]) {
      const s = scegli(u, config);
      assert.equal(s.config.projectId, 'demo-cantina', u);
      assert.ok(s.emulatori.auth && s.emulatori.firestore);
    }
  }
  for (const u of ['https://example.github.io/cantina/?emulatore=1', 'https://localhost.example.com/?emulatore=1', 'http://192.168.1.5:8080/?emulatore=1']) {
    assert.equal(scegli(u, null), null, u);
    assert.deepEqual(scegli(u, VERA), { config: VERA }, u);
  }
  assert.deepEqual(scegli('http://localhost:8080/?emulatore=0', VERA), { config: VERA });
});

test('le porte degli emulatori sono quelle di firebase.json, e non quella di npm run servi', () => {
  const { emulators } = JSON.parse(readFileSync('firebase.json', 'utf8'));
  const { emulatori } = scegli('http://localhost/?emulatore=1');
  assert.equal(new URL(emulatori.auth).port, String(emulators.auth.port));
  assert.equal(emulatori.firestore[1], emulators.firestore.port);
  assert.notEqual(emulators.firestore.port, 8080);
});

test('la configurazione è quella del progetto vero, coi soli campi pubblici', () => {
  assert.equal(firebaseConfig.projectId, 'cantina-rubino-26');
  assert.equal(firebaseConfig.authDomain, 'cantina-rubino-26.firebaseapp.com');
  assert.match(firebaseConfig.apiKey, /^AIza[\w-]{35}$/);
  assert.deepEqual(Object.keys(firebaseConfig).sort(), ['apiKey', 'appId', 'authDomain', 'messagingSenderId', 'projectId', 'storageBucket']);
  assert.equal(JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default, firebaseConfig.projectId);
  assert.deepEqual(scegli('https://ergystuku95.github.io/cantina/', firebaseConfig), { config: firebaseConfig });
});
