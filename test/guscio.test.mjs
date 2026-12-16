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

test('#scansiona aspetta il catalogo: senza, ogni vino sembrerebbe sconosciuto', async () => {
  apriPagina('#scansiona');
  let arrivano;
  avvia({ carica: () => new Promise((r) => { arrivano = r; }) });
  await finche(() => /Un attimo/.test(document.body.textContent));
  arrivano(datiProva());
  await finche(() => titolo() === 'Scansiona');
  await finche(() => document.title === 'Scansiona · Cantina');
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

// Una vista che finisce quando lo dice il test, al posto di #impara.
async function conVistaLenta(prova) {
  const vera = VISTE.impara;
  const voce = console.error;
  const lenta = { errori: [] };
  VISTE.impara = { disegna: async (contenitore, ctx) => {
    lenta.ctx = ctx;
    await new Promise((finisci, rompi) => Object.assign(lenta, { finisci, rompi }));
    contenitore.replaceChildren(Object.assign(document.createElement('h1'), { textContent: 'In ritardo' }));
  } };
  console.error = (e) => lenta.errori.push(e);
  try { await prova(lenta); } finally { VISTE.impara = vera; console.error = voce; }
}
const attimo = () => new Promise((r) => setTimeout(r, 20));

for (const [come, fine] of [['finisce', (l) => l.finisci()], ['si rompe', (l) => l.rompi(new Error('tardi'))]]) {
  test(`una vista che ${come} in ritardo non tocca la pagina nuova`, () => conVistaLenta(async (lenta) => {
    apriPagina();
    await avvia({ carica: async () => datiProva() });
    location.hash = '#impara';
    await finche(() => lenta.finisci);
    location.hash = '#lista';
    await finche(() => titolo() === 'La nostra lista');
    window.scrollTo(0, 300);
    fine(lenta);
    await attimo();
    assert.equal(titolo(), 'La nostra lista');
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.title, 'La nostra lista · Cantina');
    assert.equal(window.scrollY, 300);
    assert.deepEqual(lenta.errori, []);
  }));
}

test('segnale: si interrompe quando si cambia pagina, non prima', () => conVistaLenta(async (lenta) => {
  apriPagina();
  await avvia({ carica: async () => datiProva() });
  location.hash = '#impara';
  await finche(() => lenta.finisci);
  lenta.finisci();
  await finche(() => titolo() === 'In ritardo');
  assert.equal(lenta.ctx.segnale.aborted, false, 'la vista è ancora aperta');
  location.hash = '#lista';
  await finche(() => titolo() === 'La nostra lista');
  assert.equal(lenta.ctx.segnale.aborted, true);
}));

test('Indietro ritrova il punto della pagina; una pagina nuova parte dall’alto', async () => {
  apriPagina();
  await avvia({ carica: async () => datiProva() });
  location.hash = '#cerca/pecorino';
  await finche(() => document.querySelector('input'));
  window.scrollTo(0, 1500);
  location.hash = '#scheda/vit/pecorino';
  await finche(() => document.querySelector('.barra'));
  assert.equal(window.scrollY, 0);
  window.scrollTo(0, 700);
  document.querySelector('a.indietro').click();
  await finche(() => document.querySelector('input'));
  assert.equal(window.scrollY, 1500);
  location.hash = '#lista'; // stesso numero della scheda di prima, ma è un'altra pagina
  await finche(() => titolo() === 'La nostra lista');
  assert.equal(window.scrollY, 0);
  assert.equal(history.scrollRestoration, 'manual', 'se no il browser sposta la pagina prima di noi');
});

test('lasciare una pagina ancora vuota non fa perdere il punto di prima', () => conVistaLenta(async (lenta) => {
  apriPagina();
  await avvia({ carica: async () => datiProva() });
  location.hash = '#impara';
  await finche(() => lenta.finisci);
  lenta.finisci();
  await finche(() => titolo() === 'In ritardo');
  window.scrollTo(0, 900);
  location.hash = '#lista';
  await finche(() => titolo() === 'La nostra lista');
  delete lenta.finisci;
  history.back();
  await finche(() => lenta.finisci); // ancora da disegnare
  window.scrollTo(0, 0);
  history.forward();
  await finche(() => titolo() === 'La nostra lista');
  delete lenta.finisci;
  history.back();
  await finche(() => lenta.finisci);
  lenta.finisci();
  await finche(() => titolo() === 'In ritardo');
  assert.equal(window.scrollY, 900);
}));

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
