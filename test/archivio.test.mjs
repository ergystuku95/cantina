// L'archivio contro l'emulatore di Firestore, con le regole vere. Per lanciarlo: npm run test:emulatori
import { describe, test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import * as F from 'firebase/firestore';
import { creaArchivio } from '../js/archivio.js';
import { FIRESTORE, finche, regoleCon, saltaSeSpento } from './aiuti-emulatore.mjs';
import { conOnLine } from './aiuti-rete.mjs';

const skip = await saltaSeSpento(FIRESTORE);
const VINO = { codice: null, nome: 'Rosso', produttore: 'Zio', stato: 'visto', aggiuntoDa: 'UID_ANNA', inCasa: 0 };
const ASSAGGIO = { autore: 'UID_ANNA', vinoId: 'v1', data: '2026-12-16', voto: 'adoro' };
const CODICE = '8001234567890';
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Con un Firestore finto: quello che con l'emulatore non si può far succedere a comando ──
/**
 * `diario`: le scritture. `guasto(codice)` e `dato(docs, dallaCopia)`: cosa riceve chi ascolta. `server`: la risposta a getDocFromServer.
 * `copia`: i vini che questo telefono conosce, per id.
 */
function finto({ server = async () => ({ exists: () => false }), copia = {} } = {}) {
  const f = { diario: [], chieste: [] };
  const scrive = (nome) => async (rif, dati, opzioni) => { f.diario.push([nome, rif.id, dati, opzioni?.mergeFields]); };
  const nota = (id) => ({ id, exists: () => true, data: () => copia[id] });
  f.F = {
    collection: (db, ...p) => p.join('/'), doc: (_, id = 'nuovo') => ({ id }), query: (_, dove) => dove, where: (campo, __, valore) => [campo, valore],
    serverTimestamp: () => 'adesso', increment: (n) => ({ piu: n }),
    getDocFromCache: async ({ id }) => { if (!copia[id]) throw new Error('non c’è'); return nota(id); },
    getDocsFromCache: async ([campo, valore]) => ({ docs: Object.keys(copia).filter((id) => copia[id][campo] === valore).map(nota) }),
    getDocFromServer: async (rif) => { f.chieste.push(rif.id); return server(rif); },
    setDoc: scrive('setDoc'), updateDoc: scrive('updateDoc'),
    onSnapshot: (_, opzioni, dato, guasto) => {
      f.dato = (docs, fromCache) => dato({ docs, metadata: { fromCache } });
      f.guasto = (code) => guasto(Object.assign(new Error('x'), { code }));
      return () => {};
    },
  };
  return f;
}

test('la casa: solo permission-denied è "negata"; ogni altro guasto è un guasto', () => {
  for (const [codice, atteso] of [['permission-denied', { negato: true }], ['unavailable', { errore: true }], ['internal', { errore: true }], ['failed-precondition', { errore: true }]]) {
    const f = finto();
    const visti = [];
    creaArchivio({}, f.F).osservaCasa('x', (c) => visti.push(c));
    f.guasto(codice);
    assert.deepEqual(visti, [atteso], codice);
  }
});

test('la casa: la copia vuota aspetta il server; chi risponde, si guasta o smette di ascoltare ferma l’attesa', async () => {
  const casa = { id: 'c1', data: () => ({ membri: ['x'] }) };
  const casi = [
    [() => {}, [{ senzaRete: true }]],
    [(f) => f.dato([], false), [null]],
    [(f) => f.dato([casa], true), [{ id: 'c1', membri: ['x'], nomi: {} }]],
    [(f) => f.guasto('unavailable'), [{ errore: true }]],
    [(f, ferma) => ferma(), []],
  ];
  for (const [poi, atteso] of casi) {
    const f = finto();
    const visti = [];
    const ferma = creaArchivio({}, f.F, { silenzioMs: 20 }).osservaCasa('x', (c) => visti.push(c));
    f.dato([], true);
    assert.deepEqual(visti, [], 'non si sa ancora');
    poi(f, ferma);
    await pausa(50);
    assert.deepEqual(visti, atteso);
  }
});

test('un vino che qui non si conosce: si chiede al server, ma non più a lungo del tempo dato', async () => {
  for (const server of [() => new Promise(() => {}), async () => { throw new Error('unavailable'); }]) {
    const f = finto({ server });
    const { salvaVino } = creaArchivio({}, f.F, { serverMs: 60 });
    const da = Date.now();
    assert.deepEqual(await Promise.all([salvaVino('c1', { ...VINO, codice: CODICE }), salvaVino('c1', { ...VINO, id: 'altro' })]), [CODICE, 'altro']);
    assert.ok(Date.now() - da < 110, 'un vino non aspetta l’altro');
    assert.deepEqual(f.chieste.sort(), [CODICE, 'altro']);
    assert.deepEqual(f.diario.map(([n, id]) => [n, id]).sort(), [['setDoc', CODICE], ['setDoc', 'altro']]);
  }
});

/** Una pagina finta che può andare in secondo piano: `nascondi()`. */
async function conPagina(prova) {
  const pagina = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  globalThis.document = pagina;
  try { await prova(() => { pagina.visibilityState = 'hidden'; pagina.dispatchEvent(new Event('visibilitychange')); }); } finally { delete globalThis.document; }
}

test('se la pagina va in secondo piano mentre si aspetta il server, si scrive subito', () => conPagina(async (nascondi) => {
  const f = finto({ server: () => new Promise(() => {}) });
  const { salvaVino } = creaArchivio({}, f.F, { serverMs: 3000 });
  const da = Date.now();
  const salvato = salvaVino('c1', { ...VINO, codice: CODICE });
  await pausa(20);
  assert.deepEqual(f.diario, []);
  nascondi();
  assert.equal(await salvato, CODICE);
  await salvaVino('c1', { ...VINO, id: 'altro' }); // già in secondo piano: non si aspetta per niente
  assert.ok(Date.now() - da < 500);
  assert.deepEqual([f.diario.length, f.chieste], [2, [CODICE]]);
}));

test('scritte(): aspetta i salvataggi in corso, anche quelli che non riescono', async () => {
  let rispondi;
  const f = finto({ server: () => new Promise((r) => { rispondi = r; }) });
  const { salvaVino, scritte } = creaArchivio({}, f.F);
  await scritte(); // niente in corso
  const salvato = salvaVino('c1', { ...VINO, codice: CODICE });
  let fatto = false;
  const attesa = scritte().then(() => { fatto = true; });
  await pausa(20);
  assert.equal(fatto, false);
  rispondi({ exists: () => false });
  await attesa;
  assert.equal(f.diario.length, 1, 'è nella copia: adesso Firestore sa che c’è');
  await salvato;
  f.F.setDoc = () => { throw new Error('chiuso'); };
  const guasto = salvaVino('c1', { ...VINO, id: 'b' }).catch((e) => e.message);
  await pausa(1);
  rispondi({ exists: () => false });
  await scritte();
  assert.equal(await guasto, 'chiuso');
});

test('se il telefono dice che è senza rete, o il vino è nuovo di sicuro, al server non si chiede', async () => {
  const f = finto({ server: () => new Promise(() => {}) });
  const { salvaVino } = creaArchivio({}, f.F);
  const da = Date.now();
  await conOnLine(false, () => salvaVino('c1', { ...VINO, codice: CODICE }));
  await salvaVino('c1', VINO);
  assert.ok(Date.now() - da < 200);
  assert.deepEqual(f.chieste, []);
  assert.equal(f.diario.length, 2);
});

test('di un vino che non si conosce non si scrive quello che non dice niente', async () => {
  const f = finto();
  const { salvaVino } = creaArchivio({}, f.F);
  await salvaVino('c1', { ...VINO, codice: CODICE });
  await salvaVino('c1', { ...VINO, id: 'b', stato: 'comprato', inCasa: 2 });
  assert.deepEqual(f.diario.map((d) => d[3].sort()), [
    ['aggiunto', 'aggiuntoDa', 'codice', 'nome', 'produttore'], ['aggiunto', 'aggiuntoDa', 'inCasa', 'nome', 'produttore', 'stato', 'statoDal']]);
});

test('le bottiglie si scrivono come differenza; solo se il numero è già sotto zero si riscrive intero', async () => {
  const copia = { ce: { inCasa: 2 }, zero: {}, sotto: { inCasa: -1 } };
  const f = finto({ copia });
  const { aggiornaVino, salvaVino } = creaArchivio({}, f.F);
  for (const [id, bottiglie] of [['ce', 1], ['ce', -1], ['zero', -1], ['sotto', 1], ['sotto', -1], ['ignoto', 1]]) await aggiornaVino('c1', id, { bottiglie });
  assert.deepEqual(f.diario.map(([, id, dati]) => [id, dati.inCasa]), [
    ['ce', { piu: 1 }], ['ce', { piu: -1 }], ['zero', { piu: -1 }], ['sotto', 1], ['sotto', 0], ['ignoto', { piu: 1 }]]);
  f.diario.length = 0;
  await salvaVino('c1', { ...VINO, id: 'ce', inCasa: 2 });
  await salvaVino('c1', { ...VINO, id: 'nuovo', inCasa: 2 });
  assert.deepEqual(f.diario.map(([nome, id, dati]) => [nome, id, dati.inCasa]), [['updateDoc', 'ce', { piu: 2 }], ['setDoc', 'nuovo', { piu: 2 }]], 'anche aggiungendolo di nuovo, o se qui non si sa che c’è');
  await assert.rejects(aggiornaVino('c1', 'ce', { inCasa: 3 }), TypeError, 'il numero intero cancellerebbe quello che fa l’altro');
});

test('chi legge non vede mai meno di zero bottiglie', () => {
  const f = finto();
  let vini;
  creaArchivio({}, f.F).osservaVini('c1', (v) => { vini = v; });
  f.dato([{ id: 'a', data: () => ({ inCasa: -2 }) }, { id: 'b', data: () => ({ inCasa: 2 }) }, { id: 'c', data: () => ({}) }], true);
  assert.deepEqual(vini.map((v) => v.inCasa), [0, 2, 0]);
});

test('statoDal: si segna quando lo stato cambia davvero, e solo allora', async () => {
  const f = finto({ copia: { a: { stato: 'in-lista' }, b: {} } });
  const { aggiornaVino, salvaVino } = creaArchivio({}, f.F);
  await aggiornaVino('c1', 'a', { stato: 'in-lista' });
  await aggiornaVino('c1', 'a', { stato: 'comprato', bottiglie: 1 });
  await aggiornaVino('c1', 'a', { bottiglie: 1, prezzo: 3 });
  await aggiornaVino('c1', 'b', { stato: 'visto' });
  await salvaVino('c1', { ...VINO, id: 'b', stato: 'in-lista' });
  await salvaVino('c1', { ...VINO, id: 'nuovo', stato: 'in-lista' });
  assert.deepEqual(f.diario.map(([, , dati]) => dati.statoDal), [undefined, 'adesso', undefined, undefined, 'adesso', 'adesso']);
});

test('lo stesso codice è lo stesso vino, anche sotto un altro id; un codice che c’è non cambia mai', async () => {
  const copia = { scritto: { nome: 'Rosso', produttore: 'Zio' }, altro: { nome: 'Rosso', codice: '8000000000101' } };
  const f = finto({ copia });
  const { salvaVino } = creaArchivio({}, f.F);
  assert.equal(await salvaVino('c1', { ...VINO, codice: CODICE, id: 'scritto' }), 'scritto', 'scritto a mano: prende il codice');
  assert.deepEqual(f.diario, [['updateDoc', 'scritto', { codice: CODICE }, undefined]]);
  copia.scritto.codice = CODICE;
  assert.equal(await salvaVino('c1', { ...VINO, codice: CODICE, prezzo: 5 }), 'scritto', 'ritrovato dal codice');
  assert.deepEqual(f.diario.at(-1).slice(0, 3), ['updateDoc', 'scritto', { prezzo: 5 }]);
  assert.equal(await salvaVino('c1', { ...VINO, codice: '4006381333931', id: 'altro' }), '4006381333931', 'un altro codice è un’altra bottiglia');
  assert.equal(f.diario.at(-1)[0], 'setDoc');
});

test('scritte(): aspetta anche le modifiche', async () => {
  const f = finto({ copia: { a: {} } });
  const { aggiornaVino, scritte } = creaArchivio({}, f.F);
  aggiornaVino('c1', 'a', { bottiglie: 1 });
  await scritte();
  assert.equal(f.diario.length, 1);
});

describe('archivio', { skip }, () => {
  let env;
  before(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-archivio', firestore: { ...FIRESTORE, rules: regoleCon('UID_ANNA', 'UID_DORA') } });
  });
  after(() => env.cleanup());
  beforeEach(() => env.clearFirestore());
  // Con una scrittura ancora in viaggio l'emulatore non riesce a svuotarsi per il test dopo ("Transaction lock timeout").
  let telefoni = [];
  afterEach(async () => { await Promise.all(telefoni.map((db) => F.waitForPendingWrites(db))); telefoni = []; });

  /** Un telefono nuovo: la sua copia locale è vuota. */
  const telefono = (uid, opzioni) => { const db = env.authenticatedContext(uid).firestore(); telefoni.push(db); return { db, ...creaArchivio(db, F, opzioni) }; };
  const semina = (percorso, dati) => env.withSecurityRulesDisabled((c) => F.setDoc(F.doc(c.firestore(), percorso), dati));
  /** Quello che c'è davvero sul server. */
  async function sulServer(percorso) {
    let dati;
    await env.withSecurityRulesDisabled(async (c) => { dati = (await F.getDocs(F.collection(c.firestore(), percorso))).docs.map((d) => ({ id: d.id, ...d.data() })); });
    return dati;
  }
  /** I dati di una casa come li vede chi ascolta; `adesso()` dà gli ultimi. */
  function guarda(osserva) {
    const visti = [];
    const ferma = osserva((x) => visti.push(x));
    return { visti, ferma, adesso: () => visti.at(-1) };
  }
  const casaDi = (...membri) => semina('case/c1', { membri });

  test('la casa: negata a chi non è nell’elenco, assente per chi c’è, poi trovata', async () => {
    assert.deepEqual(await telefono('estraneo').trovaCasa('estraneo'), { negato: true });
    const anna = telefono('UID_ANNA');
    assert.equal(await anna.trovaCasa('UID_ANNA'), null);
    const id = await anna.creaCasa('UID_ANNA');
    assert.deepEqual(await anna.trovaCasa('UID_ANNA'), { id, membri: ['UID_ANNA'], nomi: {} });
  });

  test('crearla due volte non ne fa due; chi non è il primo dell’elenco non può, e non gliene resta traccia', async () => {
    const anna = telefono('UID_ANNA');
    assert.equal(await anna.creaCasa('UID_ANNA'), await anna.creaCasa('UID_ANNA'));
    assert.equal((await sulServer('case')).length, 1);
    const dora = telefono('UID_DORA');
    const vista = guarda((cb) => dora.osservaCasa('UID_DORA', cb));
    await finche(() => vista.visti.length);
    await assert.rejects(dora.creaCasa('UID_DORA'), { code: 'permission-denied' });
    assert.deepEqual(vista.visti.filter(Boolean), [], 'non è mai comparsa');
  });

  test('aggiungere l’altro: la casa gli compare da sola, e ricrearla non lo toglie', async () => {
    const anna = telefono('UID_ANNA');
    const dora = telefono('UID_DORA');
    const vista = guarda((cb) => dora.osservaCasa('UID_DORA', cb));
    await finche(() => vista.visti.length);
    const id = await anna.creaCasa('UID_ANNA');
    await anna.aggiungiMembro(id, 'UID_DORA');
    await finche(() => vista.adesso()?.id === id);
    assert.deepEqual(vista.adesso().membri, ['UID_ANNA', 'UID_DORA']);
    await assert.rejects(anna.creaCasa('UID_ANNA'), { code: 'permission-denied' });
    assert.equal((await sulServer('case'))[0].membri.length, 2);
    await assert.rejects(anna.aggiungiMembro(id, 'estraneo'), { code: 'permission-denied' });
  });

  test('i nomi: ognuno scrive il suo, si vedono a tutti e due, e le regole di adesso lo permettono', async () => {
    const anna = telefono('UID_ANNA');
    const dora = telefono('UID_DORA');
    const id = await anna.creaCasa('UID_ANNA', '  Anna ');
    await anna.aggiungiMembro(id, 'UID_DORA');
    const vista = guarda((cb) => dora.osservaCasa('UID_DORA', cb));
    await finche(() => vista.adesso()?.nomi?.UID_ANNA === 'Anna');
    await dora.salvaNome(id, 'UID_DORA', 'D'.repeat(30));
    const sua = guarda((cb) => anna.osservaCasa('UID_ANNA', cb));
    await finche(() => sua.adesso()?.nomi?.UID_DORA);
    assert.deepEqual(sua.adesso(), { id, membri: ['UID_ANNA', 'UID_DORA'], nomi: { UID_ANNA: 'Anna', UID_DORA: 'D'.repeat(20) } });
    await anna.salvaNome(id, 'UID_ANNA', ' ');
    await finche(() => vista.adesso().nomi.UID_ANNA === null);
    assert.deepEqual((await sulServer('case'))[0].membri, ['UID_ANNA', 'UID_DORA']);
  });

  test('un nome si scrive anche senza rete, e ricreare la casa non cancella i nomi', async () => {
    const anna = telefono('UID_ANNA');
    const id = await anna.creaCasa('UID_ANNA', 'Anna');
    await anna.creaCasa('UID_ANNA');
    assert.deepEqual((await sulServer('case'))[0].nomi, { UID_ANNA: 'Anna' });
    await anna.trovaCasa('UID_ANNA');
    await F.disableNetwork(anna.db);
    await anna.salvaNome(id, 'UID_ANNA', 'Dora');
    assert.equal((await anna.trovaCasa('UID_ANNA')).nomi.UID_ANNA, 'Dora');
    await F.enableNetwork(anna.db);
    await finche(async () => (await sulServer('case'))[0].nomi.UID_ANNA === 'Dora');
  });

  test('"non lo so" detto a mano si salva e resta, anche se il vino si aggiunge di nuovo', async () => {
    await casaDi('UID_ANNA');
    const { salvaVino, aggiornaVino } = telefono('UID_ANNA');
    await salvaVino('c1', { ...VINO, codice: CODICE, den: { id: 'conero', sicurezza: 'probabile' } });
    await aggiornaVino('c1', CODICE, { den: { id: null, manuale: true } });
    await salvaVino('c1', { ...VINO, codice: CODICE, den: { id: 'conero', sicurezza: 'certo' }, stato: 'in-lista' });
    await finche(async () => (await sulServer('case/c1/vini'))[0]?.stato === 'in-lista');
    assert.deepEqual((await sulServer('case/c1/vini'))[0].den, { id: null, manuale: true });
  });

  test('senza rete, e senza averla mai letta: non si sa, e non è "negata"', async () => {
    const anna = telefono('UID_ANNA', { silenzioMs: 30 });
    await F.disableNetwork(anna.db);
    assert.deepEqual(await anna.trovaCasa('UID_ANNA'), { senzaRete: true });
  });

  test('senza rete, ma già letta: c’è', async () => {
    await casaDi('UID_ANNA');
    const anna = telefono('UID_ANNA');
    await anna.trovaCasa('UID_ANNA');
    await F.disableNetwork(anna.db);
    assert.equal((await anna.trovaCasa('UID_ANNA')).id, 'c1');
  });

  test('lo stesso vino due volte resta uno, e il secondo non peggiora il primo', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    const { salvaVino, aggiornaVino, osservaVini } = telefono('UID_ANNA');
    const vini = guarda((cb) => osservaVini('c1', cb));
    const id1 = await salvaVino('c1', { ...VINO, codice: CODICE, stato: 'in-lista', negozio: 'Enoteca' });
    await aggiornaVino('c1', id1, { bottiglie: 3 });
    await finche(() => vini.adesso()?.[0]?.inCasa === 3);
    const id2 = await salvaVino('c1', { ...VINO, codice: CODICE, prezzo: 9.5, produttore: null, aggiuntoDa: 'UID_DORA' });
    assert.equal(id1, CODICE);
    assert.equal(id1, id2);
    await finche(async () => (await sulServer('case/c1/vini'))[0]?.prezzo === 9.5);
    const [v, ...altri] = await sulServer('case/c1/vini');
    assert.deepEqual(altri, []);
    assert.deepEqual([v.stato, v.inCasa, v.negozio, v.produttore, v.aggiuntoDa], ['in-lista', 3, 'Enoteca', 'Zio', 'UID_ANNA']);
  });

  test('due tocchi insieme: il secondo aspetta il primo', async () => {
    await casaDi('UID_ANNA');
    const { salvaVino } = telefono('UID_ANNA');
    await Promise.all([salvaVino('c1', { ...VINO, codice: CODICE, stato: 'comprato' }), salvaVino('c1', { ...VINO, codice: CODICE })]);
    await finche(async () => (await sulServer('case/c1/vini')).length);
    assert.equal((await sulServer('case/c1/vini'))[0].stato, 'comprato');
  });

  test('senza codice ogni vino è nuovo; con il suo id è lo stesso', async () => {
    await casaDi('UID_ANNA');
    const { salvaVino } = telefono('UID_ANNA');
    const a = await salvaVino('c1', VINO);
    const b = await salvaVino('c1', VINO);
    assert.notEqual(a, b);
    assert.equal(await salvaVino('c1', { ...VINO, id: a, prezzo: 5 }), a);
    await finche(async () => (await sulServer('case/c1/vini')).length === 2);
  });

  test('senza rete: si salva subito, si rilegge, e quando torna arriva al server', async () => {
    await casaDi('UID_ANNA');
    const { db, salvaVino, aggiornaVino, osservaVini, salvaAssaggio, osservaAssaggi } = telefono('UID_ANNA');
    await F.disableNetwork(db);
    const da = Date.now();
    const id = await salvaVino('c1', { ...VINO, codice: CODICE, stato: 'comprato', prezzo: 7 });
    await salvaVino('c1', { ...VINO, codice: CODICE, negozio: 'Enoteca' });
    await aggiornaVino('c1', id, { bottiglie: 1 });
    const idAssaggio = await salvaAssaggio('c1', { ...ASSAGGIO, vinoId: id });
    assert.ok(Date.now() - da < 2000, 'non aspetta la rete');
    const vini = guarda((cb) => osservaVini('c1', cb));
    const assaggi = guarda((cb) => osservaAssaggi('c1', cb));
    await finche(() => vini.visti.length && assaggi.visti.length);
    const [v] = vini.adesso();
    assert.deepEqual([v.id, v.stato, v.prezzo, v.negozio, v.inCasa], [CODICE, 'comprato', 7, 'Enoteca', 1]);
    assert.ok(v.aggiunto.toDate() instanceof Date, 'la data c’è anche prima del server');
    assert.ok(assaggi.adesso()[0].creato.toDate() instanceof Date);
    assert.deepEqual(await sulServer('case/c1/vini'), []);
    await F.enableNetwork(db);
    await finche(async () => (await sulServer('case/c1/assaggi')).length === 1 && (await sulServer('case/c1/vini'))[0]?.inCasa === 1);
    assert.equal((await sulServer('case/c1/assaggi'))[0].id, idAssaggio);
  });

  test('un vino si toglie anche senza rete, dopo le scritture che aspettano; l’altra persona lo può togliere', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    const { db, salvaVino, aggiornaVino, eliminaVino, osservaVini } = telefono('UID_ANNA');
    const id = await salvaVino('c1', { ...VINO, codice: CODICE });
    await finche(async () => (await sulServer('case/c1/vini')).length === 1);
    await F.disableNetwork(db);
    const da = Date.now();
    aggiornaVino('c1', id, { prezzo: 9 });
    assert.equal(await eliminaVino('c1', id), id);
    assert.ok(Date.now() - da < 2000, 'non aspetta la rete');
    const vini = guarda((cb) => osservaVini('c1', cb));
    await finche(() => vini.visti.length);
    assert.deepEqual(vini.adesso(), []);
    await F.enableNetwork(db);
    await finche(async () => (await sulServer('case/c1/vini')).length === 0);
    const dora = telefono('UID_DORA');
    const altro = await dora.salvaVino('c1', VINO);
    await finche(async () => (await sulServer('case/c1/vini')).length === 1);
    await dora.eliminaVino('c1', altro);
    await finche(async () => (await sulServer('case/c1/vini')).length === 0);
  });

  // Il vino com'è per la casa, e lo stesso codice salvato da un telefono che non l'ha mai visto.
  const DELLA_CASA = {
    ...VINO, codice: CODICE, nome: 'Nome corretto', produttore: 'Zio Corretto', stato: 'comprato', inCasa: 3, den: { id: 'offida', sicurezza: 'certo', manuale: true },
    negozio: 'Enoteca', prezzo: 8, aggiuntoDa: 'UID_DORA', aggiunto: F.Timestamp.fromMillis(1_700_000_000_000),
  };
  const DI_NUOVO = { ...VINO, codice: CODICE, nome: 'Nome di OFF', den: { id: 'conero', sicurezza: 'probabile' }, prezzo: 9 };

  test('un vino della casa che questo telefono non conosce, con la rete: si aggiunge e basta', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    await semina(`case/c1/vini/${CODICE}`, DELLA_CASA);
    assert.equal(await telefono('UID_ANNA').salvaVino('c1', DI_NUOVO), CODICE);
    await finche(async () => (await sulServer('case/c1/vini'))[0].prezzo === 9);
    const [{ id, ...v }] = await sulServer('case/c1/vini');
    assert.deepEqual(v, { ...DELLA_CASA, prezzo: 9 });
  });

  test('lo stesso senza rete: quante bottiglie, a che punto è e i valori che qui mancano restano', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    await semina(`case/c1/vini/${CODICE}`, DELLA_CASA);
    const { db, salvaVino } = telefono('UID_ANNA');
    await F.disableNetwork(db);
    await salvaVino('c1', DI_NUOVO);
    await F.enableNetwork(db);
    await finche(async () => (await sulServer('case/c1/vini'))[0].prezzo === 9);
    const [v] = await sulServer('case/c1/vini');
    assert.deepEqual([v.stato, v.inCasa, v.negozio], ['comprato', 3, 'Enoteca']);
  });

  test('un vino salvato senza stato né bottiglie: le regole lo accettano, e chi legge li trova', async () => {
    await casaDi('UID_ANNA');
    const { salvaVino, aggiornaVino, osservaVini, esporta } = telefono('UID_ANNA');
    const vini = guarda((cb) => osservaVini('c1', cb));
    await salvaVino('c1', { ...VINO, codice: CODICE });
    await finche(async () => (await sulServer('case/c1/vini')).length);
    const [v] = await sulServer('case/c1/vini');
    assert.ok(!('stato' in v) && !('inCasa' in v));
    await finche(() => vini.adesso()?.length);
    for (const letto of [vini.adesso()[0], (await esporta('c1', 'UID_ANNA')).vini[0]]) assert.deepEqual([letto.stato, letto.inCasa, letto.prezzo], ['visto', 0, null]);
    await salvaVino('c1', { ...VINO, codice: CODICE, stato: 'comprato' });
    await aggiornaVino('c1', CODICE, { bottiglie: 1 });
    await finche(() => vini.adesso()[0].inCasa === 1);
    assert.equal(vini.adesso()[0].stato, 'comprato');
  });

  test('due telefoni sullo stesso contatore, uno senza rete: si sommano; nessuno vede meno di zero', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    await semina('case/c1/vini/v', { ...VINO, inCasa: 2, aggiunto: F.Timestamp.fromMillis(1_700_000_000_000) });
    const [a, b] = [telefono('UID_ANNA'), telefono('UID_DORA')];
    const [vistiA, vistiB] = [a, b].map((x) => guarda((cb) => x.osservaVini('c1', cb)));
    await finche(() => vistiA.adesso()?.length && vistiB.adesso()?.length);
    await F.disableNetwork(a.db);
    await Promise.all([1, 1, 1].map((bottiglie) => a.aggiornaVino('c1', 'v', { bottiglie })));
    await finche(() => vistiA.adesso()[0].inCasa === 5);
    await b.aggiornaVino('c1', 'v', { bottiglie: -1 });
    await finche(async () => (await sulServer('case/c1/vini'))[0].inCasa === 1);
    await F.enableNetwork(a.db);
    await finche(() => vistiA.adesso()[0].inCasa === 4 && vistiB.adesso()[0].inCasa === 4);
    // Tutti e due senza rete tolgono le ultime quattro: sul server si va sotto zero, e il primo che ne aggiunge una riparte da una.
    for (const x of [a, b]) await F.disableNetwork(x.db);
    for (const x of [a, b]) await x.aggiornaVino('c1', 'v', { bottiglie: -4 });
    for (const x of [a, b]) await F.enableNetwork(x.db);
    await finche(async () => (await sulServer('case/c1/vini'))[0].inCasa === -4);
    await finche(() => vistiA.adesso()[0].inCasa === 0 && vistiB.adesso()[0].inCasa === 0);
    await Promise.all([a, b].map((x) => F.waitForPendingWrites(x.db)));
    await a.aggiornaVino('c1', 'v', { bottiglie: 1 });
    await finche(() => vistiB.adesso()[0].inCasa === 1);
  });

  test('statoDal è l’ora del server; il codice arriva a un vino scritto a mano, e da lì si ritrova', async () => {
    await casaDi('UID_ANNA');
    const { db, salvaVino, aggiornaVino, osservaVini } = telefono('UID_ANNA');
    const vini = guarda((cb) => osservaVini('c1', cb));
    const id = await salvaVino('c1', VINO);
    await finche(() => vini.adesso()?.length);
    assert.equal(vini.adesso()[0].statoDal, undefined, 'non è mai cambiato: vale quando è stato aggiunto');
    await F.disableNetwork(db);
    await aggiornaVino('c1', id, { stato: 'in-lista' });
    await finche(() => vini.adesso()[0].stato === 'in-lista');
    assert.ok(Math.abs(vini.adesso()[0].statoDal.toMillis() - Date.now()) < 5000, 'anche prima che risponda il server');
    assert.equal(await salvaVino('c1', { ...VINO, codice: CODICE, id }), id);
    assert.equal(await salvaVino('c1', { ...VINO, codice: CODICE, prezzo: 6 }), id);
    await F.enableNetwork(db);
    await finche(async () => (await sulServer('case/c1/vini'))[0]?.prezzo === 6);
    const [v, ...altri] = await sulServer('case/c1/vini');
    assert.deepEqual([altri.length, v.codice, v.stato], [0, CODICE, 'in-lista']);
    assert.ok(v.statoDal.toMillis() >= v.aggiunto.toMillis());
  });

  test('un rifiuto del server arriva a chi ascolta, e la modifica sparisce', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    await semina('case/c1/assaggi/a1', { ...ASSAGGIO, autore: 'UID_DORA' });
    const { salvaAssaggio, aggiornaAssaggio, osservaAssaggi, osservaErrori } = telefono('UID_ANNA');
    const assaggi = guarda((cb) => osservaAssaggi('c1', cb));
    await finche(() => assaggi.adesso()?.length === 1);
    const errori = [];
    const basta = osservaErrori((e) => errori.push(e));
    await aggiornaAssaggio('c1', 'a1', { voto: 'no' });
    await finche(() => errori.length);
    assert.deepEqual(errori, [{ azione: 'salvare', cosa: 'assaggio', id: 'a1', codice: 'permission-denied' }]);
    await finche(() => assaggi.adesso()[0].voto === 'adoro');
    basta();
    const id = await salvaAssaggio('c1', { ...ASSAGGIO, autore: 'UID_DORA' });
    await finche(() => !assaggi.adesso().some((a) => a.id === id) && assaggi.visti.some((v) => v.length === 2));
    assert.equal(errori.length, 1);
  });

  test('assaggi: si salvano, si correggono, si tolgono', async () => {
    await casaDi('UID_ANNA');
    const { salvaAssaggio, aggiornaAssaggio, eliminaAssaggio } = telefono('UID_ANNA');
    const id = await salvaAssaggio('c1', { ...ASSAGGIO, risposte: { corpo: 5 }, note: 'buono' });
    assert.equal(await aggiornaAssaggio('c1', id, { voto: 'mi-piace', autore: 'UID_DORA' }), id);
    await finche(async () => (await sulServer('case/c1/assaggi'))[0]?.voto === 'mi-piace');
    const [a] = await sulServer('case/c1/assaggi');
    assert.deepEqual([a.autore, a.risposte.corpo, a.risposte.tannino, a.note], ['UID_ANNA', 5, null, 'buono']);
    await eliminaAssaggio('c1', id);
    await finche(async () => (await sulServer('case/c1/assaggi')).length === 0);
  });

  test('i valori sbagliati si fermano prima di scrivere', async () => {
    await casaDi('UID_ANNA');
    const { salvaVino, aggiornaVino } = telefono('UID_ANNA');
    await assert.rejects(salvaVino('c1', { ...VINO, stato: 'bevuto' }), TypeError);
    await assert.rejects(aggiornaVino('c1', 'x', { bottiglie: 1.5 }), TypeError);
    assert.equal(await aggiornaVino('c1', 'x', {}), 'x', 'niente da cambiare');
    assert.deepEqual(await sulServer('case/c1/vini'), []);
  });

  test('chi smette di ascoltare non riceve più niente; chiudi ferma tutti', async () => {
    await casaDi('UID_ANNA');
    const { salvaVino, osservaVini, chiudi } = telefono('UID_ANNA');
    const uno = guarda((cb) => osservaVini('c1', cb));
    const due = guarda((cb) => osservaVini('c1', cb));
    await finche(() => uno.visti.length && due.visti.length);
    uno.ferma();
    await salvaVino('c1', VINO);
    await finche(() => due.adesso().length === 1);
    assert.deepEqual(uno.adesso(), []);
    chiudi();
    await salvaVino('c1', VINO);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(due.adesso().length, 1);
  });

  test('esporta: la casa, i vini e solo i propri assaggi, in JSON', async () => {
    await casaDi('UID_ANNA', 'UID_DORA');
    const { salvaVino, salvaAssaggio, esporta } = telefono('UID_ANNA');
    await semina('case/c1', { membri: ['UID_ANNA', 'UID_DORA'], nomi: { UID_ANNA: 'Anna', UID_DORA: 'Dora' } });
    await semina('case/c1/assaggi/di-dora', { ...ASSAGGIO, autore: 'UID_DORA' });
    await semina('case/c1/vini/di-dora', { ...VINO, aggiuntoDa: 'UID_DORA' });
    await salvaVino('c1', { ...VINO, codice: CODICE });
    await salvaAssaggio('c1', { ...ASSAGGIO, vinoId: CODICE, conChi: 'altro' });
    await finche(async () => (await sulServer('case/c1/assaggi')).length === 2);
    const e = JSON.parse(JSON.stringify(await esporta('c1', 'UID_ANNA')));
    assert.deepEqual(e.casa, { nome: 'Anna' }, 'l’id resta solo se è il proprio codice');
    const mio = e.vini.find((v) => v.id === CODICE);
    assert.equal(e.vini.length, 2);
    assert.equal(mio.aggiuntoDa, 'UID_ANNA');
    assert.equal('aggiuntoDa' in e.vini.find((v) => v.id !== CODICE), false);
    assert.equal(e.assaggi[0].conChi, 'altro', 'chi c’era, senza dire chi è');
    assert.doesNotMatch(JSON.stringify(e), /UID_DORA|Dora/, 'dell’altra persona né il nome né il codice');
    assert.match(mio.aggiunto, /^\d{4}-\d{2}-\d{2}T/);
    assert.deepEqual(e.assaggi.map((a) => a.autore), ['UID_ANNA']);
    assert.match(e.esportato, /^\d{4}-/);
  });

  test('esporta: l’id della casa è il codice di chi l’ha creata, e all’altra persona non si dà', async () => {
    await semina('case/UID_ANNA', { membri: ['UID_ANNA', 'UID_DORA'], nomi: { UID_ANNA: 'Anna', UID_DORA: 'Dora' } });
    await semina('case/UID_ANNA/vini/suo', { ...VINO, aggiuntoDa: 'UID_ANNA' });
    const e = JSON.parse(JSON.stringify(await telefono('UID_DORA').esporta('UID_ANNA', 'UID_DORA')));
    assert.deepEqual(e.casa, { nome: 'Dora' });
    assert.equal(e.vini.length, 1);
    assert.doesNotMatch(JSON.stringify(e), /UID_ANNA|Anna/);
    assert.deepEqual((await telefono('UID_ANNA').esporta('UID_ANNA', 'UID_ANNA')).casa, { id: 'UID_ANNA', nome: 'Anna' });
  });
});
