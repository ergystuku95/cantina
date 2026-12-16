import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avvia, VISTE, offline } from '../js/guscio.js';
import { NOMI_VISTE } from '../js/rotte.js';
import { leggiBozza, tieniBozza } from '../js/bozze.js';
import { etichettaTenuta, tieniEtichetta } from '../js/etichetta-letta.js';
import { proponiAnnulla } from '../js/viste/casa-parti.js';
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
  apriPagina('#info');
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

test('sostituire la pagina con un’altra vista: si parte dall’alto, e Indietro torna a quella prima', async () => {
  let ctx;
  await conVistaLenta(async (lenta) => {
    apriPagina();
    await avvia({ carica: async () => datiProva() });
    location.hash = '#impara';
    await finche(() => lenta.finisci);
    lenta.finisci();
    ({ ctx } = lenta);
    await finche(() => titolo() === 'In ritardo');
    window.scrollTo(0, 500);
    ctx.vai('#info', { sostituisci: true });
    await finche(() => titolo() === 'Info');
    assert.equal(window.scrollY, 0);
    document.querySelector('a.indietro').click();
    await finche(() => titolo() === 'Cantina');
  });
});

test('chi esce non lascia niente: né bozze, né la foto dell’etichetta, né "Annulla"', () => conVistaPersonale(async (s) => {
  tieniBozza('uno/v1', { note: 'segreta' });
  sessionStorage.setItem('cantina-trovati', '[]');
  tieniEtichetta({ file: 'foto', codice: null });
  proponiAnnulla('Tolto dalla lista.', async () => {});
  s.alCambio({ vini: [] });
  assert.equal(leggiBozza('uno/v1').note, 'segreta');
  s.alCambio({ utente: null, vini: [] });
  assert.equal(leggiBozza('uno/v1'), null);
  assert.equal(etichettaTenuta(), null);
  assert.equal(sessionStorage.getItem('cantina-trovati'), '[]', 'è del catalogo, non di chi esce');
  assert.doesNotMatch(testoDi(document.body), /Annulla/);
}));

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
  location.hash = '#info';
  await finche(() => titolo() === 'Info');
  arrivano(datiProva());
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(titolo(), 'Info');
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
    location.hash = '#info';
    await finche(() => titolo() === 'Info');
    window.scrollTo(0, 300);
    fine(lenta);
    await attimo();
    assert.equal(titolo(), 'Info');
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.title, 'Info · Cantina');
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
  location.hash = '#info';
  await finche(() => titolo() === 'Info');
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
  location.hash = '#info'; // stesso numero della scheda di prima, ma è un'altra pagina
  await finche(() => titolo() === 'Info');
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
  location.hash = '#info';
  await finche(() => titolo() === 'Info');
  delete lenta.finisci;
  history.back();
  await finche(() => lenta.finisci); // ancora da disegnare
  window.scrollTo(0, 0);
  history.forward();
  await finche(() => titolo() === 'Info');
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

// Al posto di #impara una vista che mostra i dati della casa; `s` raccoglie quello che succede.
async function conVistaPersonale(prova, { personali = ['utente', 'vini'], hash = '' } = {}) {
  const vera = VISTE.impara;
  const s = { disegni: 0, segnali: [] };
  VISTE.impara = { personali, disegna(contenitore, ctx) {
    s.disegni++;
    s.ctx = ctx;
    s.segnali.push(ctx.segnale);
    const note = document.createElement('textarea');
    note.name = 'note';
    contenitore.replaceChildren(Object.assign(document.createElement('h1'), { textContent: `Vini: ${ctx.vini.length}` }), note, document.createElement('button'));
  } };
  apriPagina(hash);
  try {
    await avvia({ carica: async () => datiProva(), apriSessione: async (verso) => Object.assign(s, verso) });
    await finche(() => s.alCambio);
    await prova(s);
  } finally { VISTE.impara = vera; }
}
const apriImpara = async () => { location.hash = '#impara'; await finche(() => titolo()?.startsWith('Vini')); };

test('i dati della casa cambiano: si ridisegna solo chi li usa, e solo per i suoi', () => conVistaPersonale(async (s) => {
  await apriImpara();
  s.alCambio({ vini: [{ id: 'a' }] });
  assert.equal(titolo(), 'Vini: 1');
  assert.equal(s.disegni, 2);
  assert.deepEqual(s.segnali.map((x) => x.aborted), [true, false]);
  await attimo();
  assert.equal(document.title, 'Vini: 1 · Cantina');
  s.alCambio({ assaggi: [{ id: 'x' }] });
  assert.equal(s.disegni, 2);
  location.hash = '#info';
  await finche(() => titolo() === 'Info');
  const prima = document.querySelector('h1');
  s.alCambio({ vini: [] });
  assert.equal(document.querySelector('h1'), prima, 'chi non li usa resta com’è');
}));

test('il contesto è vivo: chi non si ridisegna trova comunque i dati di adesso', () => conVistaPersonale(async (s) => {
  await apriImpara();
  const { ctx } = s;
  assert.equal(ctx.archivio, null);
  s.alCambio({ archivio: 'archivio', casa: { id: 'c1' } });
  assert.equal(ctx.archivio, 'archivio');
  assert.equal(ctx.casa.id, 'c1');
  assert.equal(ctx.vista, 'impara');
  assert.equal({ ...ctx }.archivio, 'archivio');
}, { personali: undefined }));

test('mentre si scrive la pagina aspetta, e quello che si è scritto resta', () => conVistaPersonale(async (s) => {
  await apriImpara();
  const campo = document.querySelector('textarea');
  campo.focus();
  campo.value = 'una nota a me';
  s.alCambio({ vini: [{ id: 'a' }] });
  assert.equal(titolo(), 'Vini: 0');
  assert.equal(document.querySelector('textarea'), campo);
  campo.blur();
  await finche(() => titolo() === 'Vini: 1');
  await attimo();
  assert.equal(document.querySelector('textarea').value, 'una nota a me');
}));

test('se i dati cambiano mentre la pagina si disegna, si ridisegna alla fine', () => conVistaLenta(async (lenta) => {
  apriPagina('#impara');
  VISTE.impara.personali = ['vini'];
  let verso;
  avvia({ carica: async () => datiProva(), apriSessione: async (v) => { verso = v; } });
  await finche(() => lenta.finisci);
  lenta.finisci();
  await finche(() => verso);
  delete lenta.finisci;
  verso.alCambio({ vini: [1] });
  await finche(() => lenta.finisci);
  const prima = lenta.finisci;
  verso.alCambio({ vini: [1, 2] });
  prima();
  await finche(() => lenta.finisci !== prima);
  lenta.finisci();
  await finche(() => titolo() === 'In ritardo');
  assert.equal(lenta.ctx.vini.length, 2);
}));

test('l’accesso si carica dopo il primo disegno; se non si carica resta tutto il resto', async () => {
  apriPagina();
  const voce = console.error;
  console.error = () => {};
  let homePrima;
  try {
    await avvia({ carica: async () => datiProva(), apriSessione: async () => { homePrima = !!document.querySelector('.scansiona'); throw new TypeError('Load failed'); } });
    assert.equal(homePrima, true);
    await attimo();
  } finally { console.error = voce; }
  assert.ok(document.querySelector('.scansiona'));
  location.hash = '#accesso';
  await finche(() => /Non riesco ad aprire l’accesso/.test(document.body.textContent));
  assert.ok([...document.querySelectorAll('button')].some((b) => /Riprova/.test(b.textContent)));
});

test('una modifica rifiutata dal server si vede in ogni pagina, finché non la si chiude', () => conVistaPersonale(async (s) => {
  s.alGuasto({ azione: 'salvare', cosa: 'vino', id: 'x', codice: 'permission-denied' });
  const striscia = document.querySelector('[role="alert"]');
  assert.match(testoDi(striscia), /non è stata salvata/);
  await apriImpara();
  assert.match(testoDi(document.querySelector('[role="alert"]')), /non è stata salvata/);
  striscia.querySelector('button').click();
  assert.equal(testoDi(striscia), '');
  s.alGuasto({ azione: 'leggere', cosa: 'vino', codice: 'permission-denied' });
  s.alCambio({ vini: [] });
  assert.match(testoDi(striscia), /Non riesco ad aggiornare/);
  s.alCambio({ utente: null, vini: [] });
  assert.equal(testoDi(striscia), '', 'di chi esce non resta neanche l’avviso');
}));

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
