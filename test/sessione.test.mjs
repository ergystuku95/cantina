import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apriSessione } from '../js/sessione.js';

const UNO = { uid: 'uno', email: 'uno@example.com' };
const DUE = { uid: 'due', email: 'due@example.com' };
const giro = () => new Promise((r) => setTimeout(r, 2));

/** La sessione con Firebase e archivio finti: `s.stato` è quello che vede l'app. */
function apri(opzioni = {}) {
  const s = { stato: {}, cambi: [], guasti: [], diario: [], archivi: [], ricariche: 0 };
  const legame = { db: 'db1' };
  const fb = {
    avvia: () => legame, osservaUtente: (cb) => { s.utente = async (u) => { cb(u); await giro(); }; },
    accedi: async () => {}, registrati: async () => {}, recuperaPassword: async () => {}, inSospeso: async () => { s.diario.push('in sospeso?'); return false; },
    preparaCopia: async (uid) => { s.diario.push(`copia di ${uid}`); },
    esci: async () => { s.diario.push('esci'); legame.db = 'db2'; await opzioni.esci?.(); },
  };
  const crea = (db) => {
    const a = { db, ascolti: new Set(), chiuso: false };
    const osserva = (nome) => (chi, cb) => { a.ascolti.add(nome); a[nome] = async (x) => { if (a.ascolti.has(nome)) cb(x); await giro(); }; a[`${nome}Di`] = chi; return () => a.ascolti.delete(nome); };
    Object.assign(a, {
      osservaCasa: (...a) => { opzioni.osservaCasa?.(); return osserva('casa')(...a); }, osservaVini: osserva('vini'), osservaAssaggi: osserva('assaggi'),
      osservaErrori: (cb) => { a.errore = cb; }, creaCasa: async (uid, nome) => { s.diario.push(`casa di ${uid}${nome ? `, ${nome}` : ''}`); }, scritte: async () => {},
      chiudi: () => { a.chiuso = true; a.ascolti.clear(); },
    });
    s.archivi.push(a);
    return a;
  };
  apriSessione({}, { alCambio: (c) => { s.cambi.push(Object.keys(c)); Object.assign(s.stato, c); }, alGuasto: (e) => s.guasti.push(e) }, { fb, crea, silenzioMs: 20, ricarica: () => { s.ricariche++; }, ...opzioni });
  return s;
}
const CASA = { id: 'c1', membri: ['uno'] };

test('finché non si sa chi c’è, l’accesso è in arrivo; poi nessuno', async () => {
  const s = apri();
  assert.equal(s.stato.accesso.stato, 'in-arrivo');
  await s.utente(null);
  assert.equal(s.stato.accesso.stato, 'pronto');
  assert.deepEqual([s.stato.utente, s.stato.casa, s.stato.vini, s.stato.assaggi, s.stato.archivio], [null, null, [], [], null]);
});

test('chi entra: la sua copia, la sua casa, poi vini e assaggi', async () => {
  const s = apri();
  await s.utente(UNO);
  assert.deepEqual(s.stato.utente, UNO);
  assert.deepEqual(s.stato.casa, { attesa: true });
  assert.deepEqual(s.diario, ['copia di uno']);
  const [a] = s.archivi;
  assert.equal(s.stato.archivio, a);
  assert.equal(a.casaDi, 'uno');
  await a.casa(CASA);
  assert.deepEqual(s.stato.casa, CASA);
  assert.equal(a.viniDi, 'c1');
  await a.vini([{ id: 'v' }]);
  await a.assaggi([{ id: 'a' }]);
  assert.deepEqual([s.stato.vini, s.stato.assaggi], [[{ id: 'v' }], [{ id: 'a' }]]);
  a.errore({ azione: 'salvare' });
  assert.deepEqual(s.guasti, [{ azione: 'salvare' }]);
});

test('la stessa casa che torna dal server non fa ridisegnare niente', async () => {
  const s = apri();
  await s.utente(UNO);
  const [a] = s.archivi;
  await a.casa(CASA);
  await a.vini([{ id: 'v' }]);
  const quanti = s.cambi.length;
  await a.casa({ ...CASA });
  await s.utente({ ...UNO });
  assert.equal(s.cambi.length, quanti);
  await a.casa({ id: 'c1', membri: ['uno', 'due'] });
  assert.equal(s.stato.casa.membri.length, 2);
  assert.deepEqual(s.stato.vini, [{ id: 'v' }], 'gli ascolti restano');
});

test('negata, assente, senza rete, guasta: si vede quale; un guasto non toglie la casa che c’era', async () => {
  for (const casa of [{ negato: true }, null, { senzaRete: true }, { errore: true }]) {
    const s = apri();
    await s.utente(UNO);
    await s.archivi[0].casa(casa);
    assert.deepEqual(s.stato.casa, casa);
    assert.ok(!s.archivi[0].ascolti.has('vini'));
  }
  const s = apri();
  await s.utente(UNO);
  const [a] = s.archivi;
  await a.casa(CASA);
  await a.casa({ errore: true });
  assert.deepEqual(s.stato.casa, CASA);
  await a.casa({ negato: true });
  assert.deepEqual([s.stato.casa, s.stato.vini], [{ negato: true }, []]);
  assert.ok(!a.ascolti.has('vini') && !a.ascolti.has('assaggi'));
});

test('riprova chiede di nuovo la casa; creaCasa la crea per chi è entrato', async () => {
  const s = apri();
  await s.utente(UNO);
  const [a] = s.archivi;
  await a.casa({ negato: true });
  await s.stato.accesso.riprova();
  assert.deepEqual(s.stato.casa, { attesa: true });
  await a.casa(null);
  await s.stato.accesso.creaCasa();
  assert.equal(s.diario.at(-1), 'casa di uno');
});

test('creare la casa porta con sé il nome', async () => {
  const s = apri();
  await s.utente(UNO);
  await s.archivi[0].casa(null);
  await s.stato.accesso.creaCasa('Anna');
  assert.equal(s.diario.at(-1), 'casa di uno, Anna');
});

test('caricati: vero solo quando vini e assaggi sono arrivati tutti e due', async () => {
  const s = apri();
  await s.utente(UNO);
  const [a] = s.archivi;
  assert.equal(s.stato.caricati, false);
  await a.casa(CASA);
  await a.vini([]);
  assert.equal(s.stato.caricati, false, 'una lista vuota adesso potrebbe non essere vera');
  await a.assaggi([]);
  assert.equal(s.stato.caricati, true);
  await a.vini([{ id: 'v' }]);
  assert.equal(s.stato.caricati, true);
  await a.casa(null);
  assert.equal(s.stato.caricati, false);
});

test('esci: si spegne tutto, in memoria non resta niente, e il prossimo parte da zero', async () => {
  const s = apri();
  await s.utente(UNO);
  const [a] = s.archivi;
  await a.casa(CASA);
  await a.vini([{ id: 'v' }]);
  const uscita = s.stato.accesso.esci();
  await giro();
  assert.equal(a.chiuso, true);
  assert.deepEqual([s.stato.utente, s.stato.casa, s.stato.vini, s.stato.assaggi, s.stato.archivio], [null, null, [], [], null]);
  await s.utente(null);
  await uscita;
  assert.equal(s.stato.accesso.stato, 'pronto');
  await a.vini([{ id: 'tardi' }]);
  assert.deepEqual(s.stato.vini, []);
  await s.utente(DUE);
  assert.equal(s.archivi[1].db, 'db2');
  assert.deepEqual(s.diario, ['copia di uno', 'esci', 'copia di due']);
});

test('chi entra mentre l’altro sta ancora uscendo aspetta che la sua copia sia sparita', async () => {
  let finito;
  const s = apri({ esci: () => new Promise((r) => { finito = r; }) });
  await s.utente(UNO);
  s.stato.accesso.esci();
  await giro();
  await s.utente(DUE);
  assert.equal(s.stato.utente, null);
  assert.equal(s.stato.accesso.stato, 'in-arrivo');
  finito();
  await giro();
  assert.deepEqual(s.stato.utente, DUE);
});

test('la sessione che finisce da sola svuota la memoria come Esci', async () => {
  const s = apri();
  await s.utente(UNO);
  await s.archivi[0].casa(CASA);
  await s.utente(null);
  assert.deepEqual([s.stato.utente, s.stato.casa, s.stato.archivio], [null, null, null]);
  assert.equal(s.archivi[0].chiuso, true);
});

test('se l’accesso tace lo dice, e se poi risponde va avanti', async () => {
  const s = apri();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(s.stato.accesso.stato, 'guasto');
  await s.utente(UNO);
  assert.equal(s.stato.accesso.stato, 'pronto');
});

test('riprova non butta via l’attesa: si torna ad aspettare, e chi c’è entra da solo', async () => {
  const s = apri();
  for (let i = 0; i < 2; i++) {
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(s.stato.accesso.stato, 'guasto');
    s.stato.accesso.riprova();
    await s.stato.accesso.riprova(); // il doppio tocco
    assert.equal(s.stato.accesso.stato, 'in-arrivo', 'si aspetta ancora');
  }
  await s.utente(UNO);
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual([s.stato.accesso.stato, s.stato.utente, s.ricariche], ['pronto', UNO, 0]);
});

test('Riprova toccato quando l’accesso ha già risposto, o due volte prima del ridisegno: nessun falso guasto dopo', async () => {
  for (const tocchi of [1, 2]) {
    const s = apri();
    await new Promise((r) => setTimeout(r, 40));
    const { riprova } = s.stato.accesso; // il tasto di una pagina non ancora ridisegnata
    if (tocchi === 1) await s.utente(UNO);
    for (let i = 0; i < tocchi; i++) riprova();
    if (tocchi === 2) await s.utente(UNO);
    assert.equal(s.stato.accesso.stato, 'pronto');
    await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual([s.stato.accesso.stato, s.stato.utente, s.ricariche], ['pronto', UNO, 0]);
  }
});

test('in sospeso: prima si aspetta che i salvataggi in corso siano scritti, poi si chiede se il server ha tutto', async () => {
  const s = apri();
  await s.utente(UNO);
  let scritto;
  s.archivi[0].scritte = () => new Promise((r) => { scritto = () => { s.diario.push('scritte'); r(); }; });
  const domanda = s.stato.accesso.inSospeso();
  await giro();
  assert.ok(!s.diario.includes('in sospeso?'), 'si aspetta ancora');
  scritto();
  assert.equal(await domanda, false);
  assert.deepEqual(s.diario.slice(-2), ['scritte', 'in sospeso?']);
});

test('se tace da troppo è bloccato: riprova ricarica la pagina', async () => {
  const s = apri({ bloccatoMs: 30 });
  await new Promise((r) => setTimeout(r, 40));
  s.stato.accesso.riprova();
  assert.deepEqual([s.stato.accesso.stato, s.ricariche], ['guasto', 1]);
});

test('se l’archivio non si apre lo dice, e riprova ricarica; anche quando succede riprovando', async () => {
  const voce = console.error;
  console.error = () => {};
  try {
    const chiuso = () => { throw Object.assign(new Error('terminated'), { code: 'failed-precondition' }); };
    const s = apri({ osservaCasa: chiuso });
    await s.utente(UNO);
    assert.deepEqual([s.stato.utente, s.stato.accesso.stato], [UNO, 'guasto']);
    s.stato.accesso.riprova();
    assert.equal(s.ricariche, 1);

    let guasta = false;
    const t = apri({ osservaCasa: () => { if (guasta) chiuso(); } });
    await t.utente(UNO);
    await t.archivi[0].casa({ negato: true });
    guasta = true;
    await t.stato.accesso.riprova();
    assert.equal(t.stato.accesso.stato, 'guasto');
  } finally { console.error = voce; }
});

test('se uscire non riesce lo dice, e in console non va nessun dato', async () => {
  const voce = console.error;
  const detto = [];
  console.error = (...a) => detto.push(a.join(' '));
  try {
    const s = apri({ esci: async () => { throw Object.assign(new Error(UNO.email), { code: 'auth/boh' }); } });
    await s.utente(UNO);
    await s.stato.accesso.esci();
    assert.equal(s.stato.accesso.stato, 'guasto');
  } finally { console.error = voce; }
  assert.equal(detto.length, 1);
  assert.match(detto[0], /auth\/boh/);
  assert.doesNotMatch(detto[0], /example\.com/);
});
