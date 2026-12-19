import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assaggiDi, COMPRA, conMossa, filtra, fuoriLista, inRisposta, SCHEDE, schede, ultimoAssaggio, rovescio } from '../js/lista.js';

const quando = (ms) => ({ toMillis: () => ms });
const vino = (id, altro = {}) => ({ id, nome: id, stato: 'visto', inCasa: 0, aggiunto: quando(0), ...altro });
const assaggio = (vinoId, autore, altro = {}) => ({ id: `${vinoId}-${autore}-${altro.data ?? ''}`, vinoId, autore, data: '2026-12-01', voto: 'mi-piace', creato: quando(1), ...altro });
const id = (vini) => vini.map((v) => v.id);

test('ogni vino nella sua scheda, o in più di una', () => {
  const s = schede([
    vino('lista', { stato: 'in-lista' }), vino('lista-e-casa', { stato: 'in-lista', inCasa: 1 }), vino('comprato', { stato: 'comprato', inCasa: 2 }),
    vino('bevuto', { stato: 'comprato' }), vino('visto'), vino('visto-in-casa', { inCasa: 1 }), vino('assaggiato-in-lista', { stato: 'in-lista' }),
  ], [assaggio('bevuto', 'due'), assaggio('assaggiato-in-lista', 'uno'), assaggio('sparito', 'uno')]);
  assert.deepEqual(Object.keys(s), SCHEDE);
  assert.deepEqual(id(s['da-comprare']).sort(), ['assaggiato-in-lista', 'lista', 'lista-e-casa']);
  assert.deepEqual(id(s.comprati), ['comprato'], 'assaggiato da uno dei due: non è più da assaggiare');
  assert.deepEqual(id(s.assaggiati).sort(), ['assaggiato-in-lista', 'bevuto']);
  assert.deepEqual(id(s['in-casa']).sort(), ['comprato', 'lista-e-casa', 'visto-in-casa']);
});

test('i più recenti in alto: per data di aggiunta, gli assaggiati per l’ultimo assaggio', () => {
  const vini = [vino('a', { aggiunto: quando(1), stato: 'in-lista' }), vino('b', { aggiunto: quando(3), stato: 'in-lista' }), vino('c', { aggiunto: null, stato: 'in-lista' }), vino('d', { aggiunto: quando(2), stato: 'in-lista' })];
  const assaggi = [assaggio('b', 'uno', { data: '2026-11-01' }), assaggio('a', 'uno', { data: '2026-10-01' }), assaggio('a', 'due', { data: '2026-12-05' }), assaggio('d', 'uno', { data: '2026-11-01', creato: quando(9) })];
  const s = schede(vini, assaggi);
  assert.deepEqual(id(s['da-comprare']), ['b', 'd', 'a', 'c']);
  assert.deepEqual(id(s.assaggiati), ['a', 'd', 'b']);
  assert.deepEqual(id(vini), ['a', 'b', 'c', 'd'], 'l’elenco ricevuto non cambia');
});

test('gli assaggi di un vino, e l’ultimo di ciascuno', () => {
  const assaggi = [assaggio('a', 'uno', { data: '2026-01-01', voto: 'no' }), assaggio('a', 'uno', { data: '2026-02-01', voto: 'adoro' }), assaggio('a', 'due'), assaggio('b', 'uno')];
  assert.deepEqual(assaggiDi(assaggi, 'a').map((a) => a.data), ['2026-12-01', '2026-02-01', '2026-01-01']);
  assert.equal(ultimoAssaggio(assaggi, 'a', 'uno').voto, 'adoro');
  assert.equal(ultimoAssaggio(assaggi, 'b', 'due'), null);
  const stessoGiorno = [assaggio('a', 'uno', { creato: quando(5), voto: 'adoro' }), assaggio('a', 'uno', { creato: quando(2), voto: 'no' })];
  assert.equal(ultimoAssaggio(stessoGiorno, 'a', 'uno').voto, 'adoro');
});

test('filtri: di chi, voto (l’ultimo di ciascuno) e tipologia, insieme', () => {
  const vini = [vino('mio', { t: 'rosso' }), vino('suo', { t: 'bianco' }), vino('tutti', { t: 'rosso' }), vino('boh', { t: null })];
  const assaggi = [assaggio('mio', 'uno', { voto: 'adoro' }), assaggio('suo', 'due', { voto: 'adoro' }),
    assaggio('tutti', 'uno', { voto: 'adoro' }), assaggio('tutti', 'due', { voto: 'no', data: '2026-12-02' }), assaggio('boh', 'uno', { voto: 'adoro', data: '2026-01-01' }), assaggio('boh', 'uno', { voto: 'no' })];
  const con = (filtri) => id(filtra(vini, assaggi, filtri, { io: 'uno', altro: 'due', tipologia: (v) => v.t }));
  assert.deepEqual(con({}), ['mio', 'suo', 'tutti', 'boh']);
  assert.deepEqual(con({ chi: 'io' }), ['mio', 'tutti', 'boh']);
  assert.deepEqual(con({ chi: 'altro' }), ['suo', 'tutti']);
  assert.deepEqual(con({ chi: 'tutti' }), ['tutti']);
  assert.deepEqual(con({ voto: 'adoro' }), ['mio', 'suo', 'tutti'], 'basta uno dei due');
  assert.deepEqual(con({ voto: 'no' }), ['tutti', 'boh']);
  assert.deepEqual(con({ voto: 'adoro', chi: 'altro' }), ['suo'], 'il suo voto, non il mio');
  assert.deepEqual(con({ voto: 'adoro', chi: 'tutti' }), [], 'tutti e due con quel voto');
  assert.deepEqual(con({ tipologia: 'rosso' }), ['mio', 'tutti']);
  assert.deepEqual(con({ tipologia: 'rosso', voto: 'no' }), ['tutti']);
});

test('i più recenti in alto: conta da quando il vino è in quello stato; un’ora che il server non ha ancora dato è adesso', () => {
  const vini = [
    vino('mai-cambiato', { aggiunto: quando(5) }), vino('spostato-prima', { aggiunto: quando(1), statoDal: quando(8) }),
    vino('in-attesa', { aggiunto: quando(1), statoDal: null }), vino('spostato-tardi', { aggiunto: quando(1), statoDal: quando(9) }),
  ].map((v) => ({ ...v, stato: 'in-lista' }));
  assert.deepEqual(id(schede(vini, [])['da-comprare']), ['in-attesa', 'spostato-tardi', 'spostato-prima', 'mai-cambiato']);
});

test('le mosse: comprare aggiunge una bottiglia; togliere dalla lista lascia tra i comprati quello che è in casa', () => {
  assert.deepEqual(conMossa({ stato: 'in-lista', inCasa: 2 }, COMPRA), { stato: 'comprato', inCasa: 3 });
  assert.deepEqual(conMossa({ stato: 'visto', inCasa: 1 }, { bottiglie: -1 }), { stato: 'visto', inCasa: 0 });
  assert.deepEqual(conMossa({ stato: 'visto', inCasa: 0 }, { bottiglie: -1 }), { stato: 'visto', inCasa: 0 }, 'mai sotto zero');
  assert.deepEqual(fuoriLista({ inCasa: 0 }), { stato: 'visto' });
  assert.deepEqual(fuoriLista({ inCasa: 1 }), { stato: 'comprato' });
});

test('annullare: lo stato torna solo se è ancora quello della mossa, le bottiglie sempre', () => {
  const prima = { stato: 'in-lista', inCasa: 0 };
  assert.deepEqual(rovescio(COMPRA, prima, { stato: 'comprato', inCasa: 1 }), { stato: 'in-lista', bottiglie: -1 });
  assert.deepEqual(rovescio(COMPRA, prima, { stato: 'comprato', inCasa: 2 }), { bottiglie: -1 }, 'ne resta una in più di prima: l’ha comprato anche l’altra persona');
  assert.deepEqual(rovescio(COMPRA, { stato: 'in-lista', inCasa: 2 }, { stato: 'comprato', inCasa: 3 }), { stato: 'in-lista', bottiglie: -1 }, 'quelle che c’erano già non contano');
  assert.deepEqual(rovescio({ stato: 'comprato' }, { stato: 'in-lista', inCasa: 1 }, { stato: 'comprato', inCasa: 1 }), { stato: 'in-lista' }, 'tolto dalla lista');
  assert.deepEqual(rovescio({ stato: 'in-lista' }, { stato: 'comprato', inCasa: 0 }, { stato: 'in-lista', inCasa: 1 }), { stato: 'comprato' });
  assert.deepEqual(rovescio(COMPRA, prima, { stato: 'in-lista', inCasa: 1 }), { bottiglie: -1 });
  assert.deepEqual(rovescio({ stato: 'visto' }, prima, { stato: 'comprato', inCasa: 1 }), {});
  assert.deepEqual(rovescio({ bottiglie: -1 }, prima, { stato: 'visto', inCasa: 0 }), { bottiglie: 1 });
});

test('in risposta: l’ultimo assaggio dell’altra persona è insieme, e dopo io non ho scritto niente', () => {
  const insieme = assaggio('v', 'lei', { data: '2026-12-15', conChi: 'altro', creato: quando(10) });
  assert.equal(inRisposta([insieme], 'v', 'io'), insieme);
  assert.equal(inRisposta([insieme], 'altro-vino', 'io'), null);
  assert.equal(inRisposta([insieme], 'v', 'lei'), null, 'non si risponde a sé');
  assert.equal(inRisposta([{ ...insieme, conChi: 'solo' }], 'v', 'io'), null);
  assert.equal(inRisposta([assaggio('v', 'lei', { data: '2026-12-20', creato: quando(20) }), insieme], 'v', 'io'), null, 'vale il suo ultimo');
  const prima = assaggio('v', 'io', { data: '2026-10-01', creato: quando(5) });
  assert.equal(inRisposta([prima, insieme], 'v', 'io'), insieme, 'un mio voto di prima non è la risposta');
  const risposta = assaggio('v', 'io', { data: '2026-12-14', creato: quando(30) });
  assert.equal(inRisposta([insieme, risposta], 'v', 'io'), null, 'ho già risposto, anche con una data di prima');
  assert.equal(inRisposta([insieme, risposta], 'v', 'io', risposta.id), insieme, 'quella appena salvata non conta');
});
