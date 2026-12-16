import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avvia, VISTE, offline } from '../js/guscio.js';
import { NOMI_VISTE } from '../js/rotte.js';
import { apriPagina, datiProva, testoDi, CODICE_PECORINO } from './aiuti-dom.mjs';

const finche = async (condizione) => {
  for (let i = 0; i < 200; i++) {
    if (condizione()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.fail(`non è successo: ${condizione}`);
};
const titolo = () => document.querySelector('h1')?.textContent;

test('ogni rotta ha la sua vista', () => {
  assert.deepEqual(Object.keys(VISTE).sort(), [...NOMI_VISTE].sort());
});

test('avvio, navigazione, titolo e Indietro', async () => {
  apriPagina();
  await avvia({ carica: async () => datiProva() });
  assert.ok(document.getElementById('sprite-icone'));
  assert.equal(titolo(), 'Cantina');
  assert.equal(document.title, 'Cantina');
  location.hash = '#cerca';
  await finche(() => document.querySelector('input'));
  location.hash = `#scheda/catalogo/${CODICE_PECORINO}`;
  await finche(() => document.querySelector('.barra'));
  assert.equal(document.title, 'Pecorino Terre di Chieti · Cantina');
  document.querySelector('a.indietro').click();
  await finche(() => document.querySelector('input'));
  document.querySelector('a.indietro').click();
  await finche(() => titolo() === 'Cantina');
});

test('Indietro senza cronologia porta alla home', async () => {
  apriPagina('#lista');
  await avvia({ carica: async () => datiProva() });
  document.querySelector('a.indietro').click();
  await finche(() => titolo() === 'Cantina');
});

test('scegliere la tipologia non allunga la cronologia', async () => {
  apriPagina('#scheda/den/terre-di-chieti');
  await avvia({ carica: async () => datiProva() });
  const prima = history.length;
  document.querySelectorAll('.chip')[1].click();
  await finche(() => location.hash === '#scheda/den/terre-di-chieti/bianco');
  assert.equal(document.querySelectorAll('.barra').length, 4);
  assert.equal(history.length, prima);
});

test('dati non caricati: lo dice, e Riprova funziona', async () => {
  apriPagina('#cerca');
  let prove = 0;
  await avvia({ carica: async () => { if (prove++ === 0) throw new TypeError('Load failed'); return datiProva(); } });
  assert.match(testoDi(document.body), /Non riesco a caricare i dati/);
  [...document.querySelectorAll('button')].find((b) => /Riprova/.test(b.textContent)).click();
  await finche(() => document.querySelector('input'));
});

test('la home non aspetta i dati', async () => {
  apriPagina();
  avvia({ carica: () => new Promise(() => {}) });
  await finche(() => document.querySelector('.scansiona'));
});

test('se intanto si cambia pagina, quella vecchia non torna', async () => {
  apriPagina('#cerca');
  let arrivano;
  avvia({ carica: () => new Promise((r) => { arrivano = r; }) });
  await finche(() => /Un attimo/.test(document.body.textContent));
  location.hash = '#lista';
  await finche(() => titolo() === 'La nostra lista');
  arrivano(datiProva());
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(titolo(), 'La nostra lista');
});

test('una vista che si rompe non lascia la pagina vuota', async () => {
  apriPagina('#scheda/den/x');
  const voce = console.error;
  console.error = () => {};
  try { await avvia({ carica: async () => ({}) }); } finally { console.error = voce; }
  assert.match(testoDi(document.body), /Qualcosa è andato storto/);
  assert.ok(document.querySelector('a[href="#home"]'));
});

test('service worker: in rete, o con ?sw=1; in prova sul PC si toglie quello rimasto', async () => {
  const fatto = async (u) => {
    const diario = [];
    await offline(new URL(u), {
      register: async (file, { scope }) => { diario.push(`registra ${file} ${scope}`); },
      getRegistration: async (scope) => ({ unregister: async () => { diario.push(`toglie ${scope}`); } }),
    });
    return diario;
  };
  const si = ['registra ./sw.js ./'];
  assert.deepEqual(await fatto('https://example.github.io/cantina/'), si);
  assert.deepEqual(await fatto('http://127.0.0.1:8080/?sw=1'), si);
  assert.deepEqual(await fatto('http://localhost:8080/'), ['toglie ./']);
  assert.deepEqual(await fatto('http://127.0.0.1:8080/#home'), ['toglie ./']);
  await offline(new URL('http://localhost/'), { getRegistration: async () => undefined });
  await offline(new URL('https://example.github.io/'), undefined); // browser senza service worker
});
