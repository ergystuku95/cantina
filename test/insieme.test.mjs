import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidati, perTe } from '../js/gusto.js';
import {
  assaggiatiInsieme, confrontoGusti, daFarProvare, daVotare, novitaComuni, perVoi, sicuriComuni, somiglianze,
} from '../js/insieme.js';
import { VOTI } from '../js/vocabolario.js';
import { assaggio, datiVeri, palato, persona, PERSONE, profilo, vino, voce } from './aiuti-gusto.mjs';

const nomi = (vini) => vini.map((v) => v.nome);
const VICINO = { livello: 'vicino', punteggio: 0.9 };
const DA_PROVARE = { livello: 'da-provare', punteggio: 0.7 };
const LONTANO = { livello: 'lontano', punteggio: 0.4 };
const POCHI = { livello: 'pochi', mancano: 2, dellaTipologia: 0 };
// Gli stessi cinque vini per Anna (io) e Dora (l'altra persona), più uno a testa.
const ANNA = [voce('w1', 'adoro', '13233'), voce('w2', 'mi-piace', '13233'), voce('w3', 'no', '14544'), voce('w4', 'mi-piace', '14-33', { tipologia: 'bianco' }),
  voce('w5', 'adoro', '13333'), voce('solo-anna', 'mi-piace', '13233')];
const DORA = [voce('w4', 'adoro', '14-33', { tipologia: 'bianco' }), voce('w1', 'mi-piace', '13233'), voce('w2', 'cosi-cosi', '11255'), voce('w3', 'no', '14544'),
  voce('w5', 'mi-piace', '13333'), voce('solo-dora', 'adoro', '13234')];

test('per voi: serve il giudizio di tutti e due; nessuno lontano e almeno uno vicino', () => {
  assert.equal(perVoi(VICINO, DA_PROVARE), true);
  assert.equal(perVoi(DA_PROVARE, VICINO), true);
  assert.equal(perVoi(VICINO, LONTANO), false);
  assert.equal(perVoi(DA_PROVARE, DA_PROVARE), false);
  assert.equal(perVoi(POCHI, VICINO), null);
  assert.equal(perVoi(LONTANO, { livello: 'sconosciuto' }), null);
  assert.equal(perVoi(VICINO, null), null, 'una persona sola nella casa');
});

test('per voi: un vino già assaggiato conta per il suo voto, su tutte le coppie', () => {
  const p = profilo('13233');
  const con = (voto) => [voce('w1', voto, '13233')];
  const buone = [];
  for (const a of Object.keys(VOTI)) for (const b of Object.keys(VOTI)) if (perVoi(perTe(p, vino('w1'), con(a)), perTe(p, vino('w1'), con(b)))) buone.push(`${a} ${b}`);
  assert.deepEqual(buone, ['adoro adoro', 'adoro mi-piace', 'mi-piace adoro', 'mi-piace mi-piace']);
  const COSI_COSI = perTe(p, vino('w1'), con('cosi-cosi'));
  assert.equal(perVoi(VICINO, COSI_COSI), false, 'vicino per chi non l’ha assaggiato, così così per chi sì');
  assert.equal(perVoi(COSI_COSI, POCHI), false, 'del suo voto si sa già');
  assert.equal(perVoi(COSI_COSI, null), null);
  assert.equal(perVoi(perTe(p, vino('w1'), con('adoro')), DA_PROVARE), true);
});

test('i nostri sicuri: piaciuti a tutti e due, prima i voti più alti', () => {
  assert.deepEqual(nomi(sicuriComuni(ANNA, DORA)), ['w1', 'w4', 'w5'], 'w2 è così così per Dora');
  assert.deepEqual(nomi(sicuriComuni(ANNA, [])), []);
  assert.deepEqual(nomi(assaggiatiInsieme(ANNA, DORA)), ['w1', 'w2', 'w3', 'w4', 'w5']);
  assert.deepEqual(assaggiatiInsieme([], DORA), []);
});

test('i nostri sicuri: a pari voto lo stesso ordine sui due telefoni', () => {
  const [a, b] = [['uno', 'due'], ['due', 'uno']].map((n) => n.map((x) => voce(x, 'adoro', '13233')));
  assert.deepEqual([nomi(sicuriComuni(a, b)), nomi(sicuriComuni(b, a))], [['due', 'uno'], ['due', 'uno']]);
});

test('da far provare: piaciuti a uno e mai assaggiati dall’altro, col voto e il giudizio', () => {
  assert.deepEqual(daFarProvare(ANNA, DORA, () => LONTANO), []);
  assert.deepEqual(daFarProvare(ANNA, DORA, () => POCHI), []);
  assert.deepEqual(daFarProvare(ANNA, DORA, () => ({ livello: 'sconosciuto' })), []);
  const [x, ...altri] = daFarProvare(ANNA, DORA, (v) => (v.id === 'id-solo-anna' ? DA_PROVARE : null));
  assert.deepEqual([x.vino.nome, x.voto, x.giudizio, altri], ['solo-anna', 'mi-piace', DA_PROVARE, []]);
  assert.deepEqual(daFarProvare(ANNA, DORA).map((y) => [y.vino.nome, y.giudizio.livello]), [['solo-anna', 'vicino']], 'senza `giudicaPer` il conto è quello di "Per te"');
  assert.deepEqual(daFarProvare(ANNA, DORA.slice(0, 2)), [], 'ha ancora pochi assaggi');
});

test('da far provare: prima i vicini, poi i più amati', () => {
  const da = [voce('a', 'mi-piace', '13233'), voce('b', 'adoro', '13233'), voce('c', 'adoro', '13233'), voce('d', 'no', '13233')];
  const giudizi = { 'id-a': VICINO, 'id-b': DA_PROVARE, 'id-c': VICINO, 'id-d': VICINO };
  assert.deepEqual(daFarProvare(da, DORA, (v) => giudizi[v.id]).map((x) => x.vino.nome), ['c', 'a', 'b']);
});

const candidato = (tipo, id, cifre, { vit = null, quanti = 0, tipologia = 'rosso' } = {}) => ({
  tipo, id, nome: id, tipologia, profilo: profilo(cifre, tipologia), quanti, den: tipo === 'den' ? { id } : null, vit: tipo === 'vit' ? { id } : vit && { id: vit },
});
test('novità: mai assaggiate da nessuno dei due e buone per tutti e due, col giudizio peggiore davanti', () => {
  const voci = [...ANNA, voce('x', 'mi-piace', '13233', { den: 'assaggiata', vit: 'uva-assaggiata' })];
  const n = novitaComuni([
    candidato('den', 'lontana', '15555'), candidato('den', 'assaggiata', '13233'), candidato('vit', 'uva-assaggiata', '13233'),
    candidato('den', 'rara', '13233', { quanti: 1 }), candidato('den', 'comune', '132-3', { quanti: 40 }), candidato('den', 'meno-giusta', '13344', { quanti: 90 }),
    candidato('den', 'bianca', '14-33', { tipologia: 'bianco' }),
  ], voci, DORA);
  assert.deepEqual(n.map((x) => x.id), ['comune', 'rara', 'meno-giusta'], 'quasi pari: prima quella che si trova; di bianchi ne hanno assaggiato uno solo');
  for (const x of n) {
    assert.equal(x.punteggio, Math.min(x.giudizi.io.punteggio, x.giudizi.altro.punteggio));
    assert.ok(perVoi(x.giudizi.io, x.giudizi.altro) && x.profilo.prezzo);
  }
  assert.deepEqual(novitaComuni(candidati(datiVeri()), ANNA, []), []);
});

test('novità: mai un vitigno insieme alla denominazione che ne è fatta, né se quella è già assaggiata', () => {
  const elenco = [candidato('vit', 'uva', '13233', { quanti: 90 }), candidato('den', 'zona', '13233', { vit: 'uva' }), candidato('vit', 'altra', '13233')];
  assert.deepEqual(novitaComuni(elenco, ANNA, DORA).map((x) => x.id), ['altra', 'zona']);
  const assaggiata = { ...voce('y', 'mi-piace', '13233', { den: 'zona' }), den: { id: 'zona', nome: 'Zona', vitignoPrincipale: 'uva' } };
  assert.deepEqual(novitaComuni(elenco, ANNA, [...DORA, assaggiata]).map((x) => x.id), ['altra']);
});

test('novità vere: chi ama i rossi leggeri e chi ama i potenti si trovano a metà strada', () => {
  const [a, b] = [persona(PERSONE.leggeri), persona(PERSONE.potenti, { uid: 'b' })];
  const n = novitaComuni(candidati(datiVeri()), a, b);
  assert.ok(n.length > 0);
  assert.ok(n.every((x) => x.tipologia === 'rosso' && !['nebbiolo', 'pinot-nero', 'sagrantino'].includes(x.id)));
  assert.deepEqual(novitaComuni(candidati(datiVeri()), a, b), n, 'la stessa domanda dà la stessa risposta');
});

// ── Dove vi somigliate e dove no ──
const tre = (cifre, tipologia = 'rosso') => ['x', 'y', 'z'].map((n) => voce(`${tipologia}-${n}`, 'mi-piace', cifre, { tipologia }));
const testi = (...a) => somiglianze(...a).map((x) => `${x.tipo}: ${x.testo}`);
test('somiglianze e differenze: poche, le più nette, almeno una per tipo', () => {
  const a = [...tre('13233'), ...tre('13-33', 'bianco')];
  const b = [...tre('13254'), ...tre('15-33', 'bianco')];
  assert.deepEqual(testi(a, b, 'Dora'), ['uguale: A tutti e due piacciono i rossi con poco tannino.', 'diverso: Dora preferisce rossi più corposi di te.', 'diverso: Dora preferisce bianchi più freschi di te.']);
  assert.deepEqual(testi(b, a, null), ['uguale: A tutti e due piacciono i rossi con poco tannino.', 'diverso: L’altra persona preferisce rossi più leggeri di te.', 'diverso: L’altra persona preferisce bianchi meno freschi di te.']);
});

test('somiglianze: non si dicono le ovvietà, né quello che è vero solo in media', () => {
  assert.deepEqual(testi(tre('13333'), tre('13333'), 'Dora').filter((t) => /secch/.test(t)), []);
  const misti = [voce('p', 'mi-piace', '13313'), voce('q', 'mi-piace', '13353'), voce('r', 'mi-piace', '13333')];
  assert.ok(testi(misti, misti, 'Dora').every((t) => !/corpo/.test(t)));
  assert.ok(somiglianze(persona(PERSONE.leggeri), persona(PERSONE.potenti), 'Dora').length <= 3);
});

test('differenze: un vino dolce adorato non fa un gusto per il dolce', () => {
  const io = persona({ 'vit:merlot': 'adoro', 'vit:montepulciano': 'mi-piace', 'vit:negroamaro': 'mi-piace' });
  const dora = persona({ 'vit:merlot': 'mi-piace', 'vit:montepulciano': 'mi-piace', 'vit:aleatico': 'adoro', 'vit:nebbiolo': 'no', 'vit:aglianico': 'no' }, { uid: 'b' });
  assert.deepEqual(somiglianze(io, dora, 'Dora').filter((x) => x.tipo === 'diverso'), []);
  // Due terzi dei suoi contro la mia media, e due terzi dei miei contro la sua.
  const [a, b] = [['13311', '13315', '13355'], ['13355', '13355', '13355']].map((x) => x.map((p, i) => voce(`v${i}`, 'adoro', p)));
  assert.deepEqual(testi(a, b, 'Dora').filter((t) => /alcol/.test(t)), []);
  assert.ok(testi(a, b, 'Dora').includes('diverso: Dora preferisce rossi più corposi di te.'));
});

test('somiglianze e confronto: solo dove tutti e due hanno almeno tre vini e uno piaciuto', () => {
  assert.deepEqual(somiglianze(tre('13233'), tre('13233').slice(1), 'Dora'), []);
  assert.deepEqual(somiglianze(tre('13233'), tre('13-33', 'bianco'), 'Dora'), []);
  assert.deepEqual(somiglianze([], [], null), []);
  const bocciati = tre('13233').map((v) => ({ ...v, assaggio: { voto: 'no' } }));
  assert.deepEqual(somiglianze(tre('13233'), bocciati, 'Dora'), []);
  assert.equal(confrontoGusti(tre('13233'), bocciati), null);
  assert.equal(confrontoGusti([], []), null);
});

test('il confronto dei gusti: la tipologia di cui tutti e due hanno più assaggi', () => {
  const a = [...tre('13233'), ...tre('14-33', 'bianco'), voce('in-più', 'adoro', '14-33', { tipologia: 'bianco' })];
  const b = [...tre('13433'), ...tre('13-23', 'bianco'), voce('altro', 'no', '13-23', { tipologia: 'bianco' })];
  assert.deepEqual(confrontoGusti(a, b), { tipologia: 'bianco', io: palato('14-33'), altro: palato('13-23') });
});

// ── Cosa c'è da votare ──
test('da votare: i vini che l’altra persona ha assaggiato con me e che non ho votato, i più recenti prima', () => {
  const vini = ['v1', 'v2', 'v3', 'v4', 'v5'].map((id) => vino(id, { id }));
  const assaggi = [
    assaggio('v1', 'b', 'adoro', { conChi: 'altro', data: '2026-11-01' }), assaggio('v1', 'b', 'no', { conChi: 'altro', data: '2026-10-01' }),
    assaggio('v2', 'b', 'adoro', { conChi: 'altro' }), assaggio('v2', 'a', 'no'), assaggio('v3', 'b', 'adoro', { conChi: 'altro', data: '2026-12-03' }),
    assaggio('v4', 'b', 'no', { conChi: 'amici', data: '2026-12-05' }), assaggio('v4', 'b', 'no', { conChi: 'altro', data: '2026-12-04' }),
    assaggio('v5', 'a', 'no', { conChi: 'altro' }), assaggio('sparito', 'b', 'adoro', { conChi: 'altro' }),
  ];
  assert.deepEqual(nomi(daVotare(assaggi, vini, 'a')), ['v3', 'v1'], 'di v4 vale l’ultimo assaggio, con gli amici');
  assert.deepEqual(nomi(daVotare(assaggi, vini, 'b')), ['v5']);
  assert.deepEqual(daVotare([], vini, 'a'), []);
});

test('un voto cambiato cambia tutto: chi la pensa come "Per te"', () => {
  const p = profilo('13233');
  assert.equal(perVoi(perTe(p, vino('w1'), ANNA), perTe(p, vino('w1'), DORA)), true);
  const ripensata = DORA.map((v) => (v.vino.nome === 'w1' ? { ...v, assaggio: { voto: 'no' } } : v));
  assert.equal(perVoi(perTe(p, vino('w1'), ANNA), perTe(p, vino('w1'), ripensata)), false);
  assert.deepEqual(nomi(sicuriComuni(ANNA, ripensata)), ['w4', 'w5']);
});
