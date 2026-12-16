import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avviaScanner, ErroreFotocamera, permessoFotocamera, puoScansionareDalVivo } from '../js/scanner.js';

const CODICE = '8000128042847';
const attimo = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const finche = async (condizione) => { for (let i = 0; i < 100 && !condizione(); i++) await attimo(5); };

async function conGlobali(finti, prova) {
  const veri = Object.keys(finti).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(finti)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try { return await prova(); } finally {
    for (const [k, d] of veri) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
}

/** Una fotocamera finta: `accese` conta le luci rimaste accese. */
function fotocamera({ errore = null, pronta = true, attesa = null } = {}) {
  const f = { accese: 0, richieste: [], tracce: [] };
  f.media = { getUserMedia: async (vincoli) => {
    f.richieste.push(vincoli);
    if (attesa) await attesa;
    if (errore) throw Object.assign(new Error(errore), { name: errore });
    f.accese++;
    const traccia = new EventTarget();
    let viva = true;
    traccia.stop = () => { if (viva) f.accese--; viva = false; };
    f.tracce.push(traccia);
    return { getTracks: () => [traccia] };
  } };
  f.video = { srcObject: null, readyState: pronta ? 4 : 0, videoWidth: pronta ? 1080 : 0, paused: true, play() { this.paused = false; return Promise.resolve(); } };
  return f;
}
// Un lettore che dà un codice dopo l'altro, poi niente.
const lettore = (...letture) => async () => () => letture.shift() ?? null;
const opzioni = (f, altro = {}) => ({ media: f.media, lettore: lettore(), ogniMs: 1, attesaMs: 30, ...altro });

test('puoScansionareDalVivo: serve getUserMedia, e un sito sicuro', async () => {
  const mediaDevices = { getUserMedia() {} };
  assert.equal(await conGlobali({ navigator: {} }, puoScansionareDalVivo), false);
  assert.equal(await conGlobali({ navigator: undefined }, puoScansionareDalVivo), false);
  assert.equal(await conGlobali({ navigator: { mediaDevices } }, puoScansionareDalVivo), true);
  assert.equal(await conGlobali({ navigator: { mediaDevices }, isSecureContext: false }, puoScansionareDalVivo), false);
});

test('permessoFotocamera: quello che dice il telefono, null se non lo dice', async () => {
  const permissions = { query: async ({ name }) => ({ state: name === 'camera' ? 'granted' : 'boh' }) };
  assert.equal(await conGlobali({ navigator: { permissions } }, permessoFotocamera), 'granted');
  assert.equal(await conGlobali({ navigator: {} }, permessoFotocamera), null);
});

test('fotocamera posteriore, video che parte in pagina e senza audio', async () => {
  const f = fotocamera();
  const ferma = await avviaScanner(f.video, () => {}, opzioni(f));
  const [{ audio, video }] = f.richieste;
  assert.equal(audio, false);
  assert.deepEqual(video.facingMode, { ideal: 'environment' });
  assert.ok(video.width.ideal >= 1280 && video.height.ideal >= 720);
  assert.equal(f.video.muted, true);
  assert.equal(f.video.playsInline, true);
  assert.equal(f.accese, 1);
  ferma();
  assert.equal(f.accese, 0);
  assert.equal(f.video.srcObject, null);
  ferma(); // due volte non fa danni
});

test('codice letto: una volta sola, a luce già spenta', async () => {
  const f = fotocamera();
  const letti = [];
  await avviaScanner(f.video, (c) => letti.push([c, f.accese]), opzioni(f, { lettore: lettore(null, '96385074', CODICE, null, CODICE, CODICE, CODICE) }));
  await finche(() => letti.length);
  await attimo(40); // gli altri fotogrammi non contano più
  assert.deepEqual(letti, [[CODICE, 0]]);
});

test('cambiare pagina spegne la luce, anche se il permesso arriva dopo', async () => {
  const viva = fotocamera();
  const a = new AbortController();
  await avviaScanner(viva.video, () => assert.fail('pagina chiusa'), opzioni(viva, { segnale: a.signal }));
  a.abort();
  assert.equal(viva.accese, 0);

  let concedi;
  const lenta = fotocamera({ attesa: new Promise((r) => { concedi = r; }) });
  const b = new AbortController();
  const p = avviaScanner(lenta.video, () => {}, opzioni(lenta, { segnale: b.signal }));
  b.abort();
  concedi();
  await assert.rejects(p, (e) => e.name === 'AbortError');
  assert.equal(lenta.accese, 0);

  const mai = fotocamera();
  await assert.rejects(avviaScanner(mai.video, () => {}, opzioni(mai, { segnale: b.signal })), (e) => e.name === 'AbortError');
  assert.equal(mai.richieste.length, 0);
});

test('ogni guasto ha il suo motivo, e la luce resta spenta', async () => {
  const motivo = (m) => (e) => e instanceof ErroreFotocamera && e.motivo === m;
  for (const [errore, m] of [['NotAllowedError', 'negata'], ['NotReadableError', 'occupata'], ['NotFoundError', 'assente'], ['BohError', 'ferma']]) {
    const f = fotocamera({ errore });
    await assert.rejects(avviaScanner(f.video, () => {}, opzioni(f)), motivo(m), errore);
  }
  const nera = fotocamera({ pronta: false });
  await assert.rejects(avviaScanner(nera.video, () => {}, opzioni(nera)), motivo('ferma'));
  assert.equal(nera.accese, 0);
  const senzaLettore = fotocamera();
  await assert.rejects(avviaScanner(senzaLettore.video, () => {}, opzioni(senzaLettore, { lettore: async () => { throw new Error('404'); } })), motivo('ferma'));
  assert.equal(senzaLettore.accese, 0);
});

test('un’altra app prende la fotocamera: lo dice e spegne', async () => {
  const f = fotocamera();
  const guasti = [];
  await avviaScanner(f.video, () => {}, opzioni(f, { alGuasto: (e) => guasti.push([e.motivo, f.accese]) }));
  f.tracce[0].dispatchEvent(new Event('ended'));
  assert.deepEqual(guasti, [['occupata', 0]]);
});

test('un fotogramma che non si riesce a leggere non ferma lo scanner', async () => {
  const f = fotocamera();
  const letti = [];
  let n = 0;
  await avviaScanner(f.video, (c) => letti.push(c), opzioni(f, { lettore: async () => () => { if (n++ === 0) throw new Error('fotogramma rotto'); return CODICE; } }));
  await finche(() => letti.length);
  assert.deepEqual(letti, [CODICE]);
});
