import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assaggioDaSalvare, campiAssaggio, campiVino, diversi, unisciVino, vinoDaSalvare } from '../js/dati-casa.js';

const VINO = { codice: '8001234567890', nome: 'Rosso', aggiuntoDa: 'anna', stato: 'visto' };
const ASSAGGIO = { autore: 'anna', vinoId: '8001234567890', data: '2026-12-16', voto: 'adoro' };
const rifiuta = (f, campo) => assert.throws(f, (e) => e instanceof TypeError && e.message.includes(campo), campo);

test('vino: solo i campi previsti, niente undefined, i mancanti sono null', () => {
  const v = vinoDaSalvare({ ...VINO, marca: 'x', foto: 'https://x', produttore: undefined, miniatura: undefined });
  assert.deepEqual(v, {
    codice: '8001234567890', nome: 'Rosso', produttore: null, den: null, vit: null, tipologia: null, annata: null,
    stato: 'visto', aggiuntoDa: 'anna', inCasa: 0, prezzo: null, negozio: null, miniatura: null,
  });
});

test('vino: den e vit con la sicurezza, e il segno di chi l’ha scelto a mano', () => {
  const v = vinoDaSalvare({ ...VINO, den: { id: 'offida', sicurezza: 'probabile', altro: 1 }, vit: { id: 'pecorino', manuale: true } });
  assert.deepEqual(v.den, { id: 'offida', sicurezza: 'probabile' });
  assert.deepEqual(v.vit, { id: 'pecorino', sicurezza: 'certo', manuale: true });
});

test('vino: i testi presi da fuori si accorciano, quelli vuoti sono null; l’HTML resta testo', () => {
  const v = vinoDaSalvare({ ...VINO, nome: `  ${'🍷'.repeat(250)}`, produttore: '  ', negozio: '<b>Bar</b>' });
  assert.equal([...v.nome].length, 200);
  assert.ok(v.nome.isWellFormed());
  assert.equal(v.produttore, null);
  assert.equal(v.negozio, '<b>Bar</b>');
});

test('vino: un UPC-A è lo stesso codice con lo zero davanti', () => {
  assert.equal(vinoDaSalvare({ ...VINO, codice: '012345678905' }).codice, '0012345678905');
});

test('vino: tipi e valori sbagliati si rifiutano, senza ripetere il valore', () => {
  const sbagliati = { codice: 'a/b', nome: ' ', den: { id: '' }, vit: 'pecorino', tipologia: 'viola', annata: '2019', stato: 'bevuto',
    aggiuntoDa: null, inCasa: -1, prezzo: NaN, negozio: 5, miniatura: 'https://x/y.jpg' };
  for (const [campo, valore] of Object.entries(sbagliati)) {
    rifiuta(() => vinoDaSalvare({ ...VINO, [campo]: valore }), campo);
  }
  rifiuta(() => vinoDaSalvare({ ...VINO, miniatura: `data:image/jpeg;base64,${'A'.repeat(70_000)}` }), 'miniatura');
  assert.ok(vinoDaSalvare({ ...VINO, miniatura: 'data:image/jpeg;base64,AAAA' }).miniatura);
  rifiuta(() => vinoDaSalvare({ ...VINO, inCasa: 1.5 }), 'inCasa');
  assert.throws(() => vinoDaSalvare({ ...VINO, negozio: 5 }), (e) => !e.message.includes('5'));
});

test('campiVino: solo quelli dati; null cancella; chi e quando non si cambiano', () => {
  assert.deepEqual(campiVino({ bottiglie: -2, prezzo: null, negozio: undefined, aggiuntoDa: 'dora', aggiunto: 1, codice: '1', id: 'x' }), { bottiglie: -2, prezzo: null });
  assert.deepEqual(campiVino({ bottiglie: 0, stato: undefined }), {}, 'nessuna bottiglia: niente da cambiare');
  rifiuta(() => campiVino({ inCasa: 2 }), 'inCasa');
  for (const n of [1.5, '1', 1000, null]) rifiuta(() => campiVino({ bottiglie: n }), 'bottiglie');
  rifiuta(() => campiVino({ stato: null }), 'stato');
  rifiuta(() => campiVino({ nome: null }), 'nome');
});

test('lo stesso vino di nuovo: si aggiunge, non si peggiora', () => {
  const vecchio = { ...vinoDaSalvare({ ...VINO, stato: 'comprato', inCasa: 2, prezzo: 8, produttore: 'Zio', annata: 2020 }), aggiunto: 'allora' };
  assert.deepEqual(unisciVino(vecchio, vinoDaSalvare({ ...VINO, aggiuntoDa: 'dora', stato: 'in-lista', inCasa: 0 })), {});
  assert.deepEqual(unisciVino(vecchio, vinoDaSalvare({ ...VINO, prezzo: 9.5, negozio: 'Enoteca' })), { prezzo: 9.5, negozio: 'Enoteca' });
  assert.deepEqual(unisciVino({ ...vecchio, stato: 'visto' }, vinoDaSalvare({ ...VINO, stato: 'in-lista' })), { stato: 'in-lista' });
  assert.deepEqual(unisciVino(vecchio, vinoDaSalvare({ ...VINO, stato: 'comprato', inCasa: 1 })), { bottiglie: 1 }, 'una bottiglia in più, anche se qui non si sapeva che il vino c’era');
  assert.deepEqual(unisciVino({ ...vecchio, codice: null }, vinoDaSalvare(VINO)), { codice: VINO.codice });
  assert.deepEqual(unisciVino({ ...vecchio, codice: '8000000000101' }, vinoDaSalvare(VINO)), {}, 'un codice che c’è non cambia');
});

test('lo stesso vino di nuovo: nome e produttore che ci sono già non cambiano, quelli che mancano si aggiungono', () => {
  const nuovo = vinoDaSalvare({ ...VINO, nome: 'Nome di OFF', produttore: 'Produttore di OFF' });
  assert.deepEqual(unisciVino(vinoDaSalvare({ ...VINO, produttore: 'Zio' }), nuovo), {});
  assert.deepEqual(unisciVino(vinoDaSalvare(VINO), nuovo), { produttore: 'Produttore di OFF' });
  assert.deepEqual(unisciVino({ ...vinoDaSalvare(VINO), nome: '' }, nuovo), { nome: 'Nome di OFF', produttore: 'Produttore di OFF' });
});

test('lo stesso vino di nuovo: la scelta a mano vince sempre, il certo vince sul probabile', () => {
  const con = (den, altro = {}) => vinoDaSalvare({ ...VINO, den, ...altro });
  const amano = { id: 'offida', sicurezza: 'certo', manuale: true };
  const certo = { id: 'conero', sicurezza: 'certo' };
  const forse = { id: 'esino', sicurezza: 'probabile' };
  assert.deepEqual(unisciVino(con(amano, { tipologia: 'bianco' }), con(certo, { tipologia: 'rosso' })), {});
  assert.deepEqual(unisciVino(con(certo), con(amano)), { den: amano });
  assert.deepEqual(unisciVino(con(certo), con(forse)), {});
  assert.deepEqual(unisciVino(con(forse), con(certo)), { den: certo });
  assert.deepEqual(unisciVino(con(amano), con({ ...amano, id: 'conero' })), { den: { ...amano, id: 'conero' } });
  assert.deepEqual(unisciVino(con(certo), con(null)), {});
  assert.deepEqual(unisciVino({ ...con(null), den: { sicurezza: 'certo', manuale: true, id: 'offida' } }, con(amano)), {}, 'stessi valori, altro ordine');
});

test('assaggio: completo, con le risposte mancanti a null', () => {
  assert.deepEqual(assaggioDaSalvare({ ...ASSAGGIO, risposte: { corpo: 3, boh: 9 }, profumi: ['fiori'], extra: 1 }), {
    ...ASSAGGIO, risposte: { dolcezza: null, acidita: null, tannino: null, corpo: 3, alcol: null },
    profumi: ['fiori'], cibo: null, conChi: null, ricomprerei: null, note: '',
  });
});

test('assaggio: valori sbagliati rifiutati; una nota troppo lunga non si taglia di nascosto', () => {
  const sbagliati = { autore: '', vinoId: 'a/b', data: '2026-02-30', voto: 'boh', risposte: { corpo: 2 }, profumi: ['fiori', 'erbe', 'miele', 'spezie'],
    cibo: 'sassi', conChi: 'tutti', ricomprerei: 'si', note: 'a'.repeat(2001) };
  for (const [campo, valore] of Object.entries(sbagliati)) rifiuta(() => assaggioDaSalvare({ ...ASSAGGIO, [campo]: valore }), campo);
  rifiuta(() => assaggioDaSalvare({ ...ASSAGGIO, profumi: ['sassi'] }), 'profumi');
  for (const campo of ['autore', 'vinoId', 'data', 'voto']) rifiuta(() => assaggioDaSalvare({ ...ASSAGGIO, [campo]: undefined }), campo);
});

test('campiAssaggio: l’autore, il vino e la data di creazione restano', () => {
  assert.deepEqual(campiAssaggio({ voto: 'no', autore: 'dora', vinoId: 'x', creato: 1, note: 'ok' }), { voto: 'no', note: 'ok' });
});

test('diversi: solo i campi che cambiano davvero', () => {
  const vit = { id: 'pecorino', sicurezza: 'certo', manuale: true };
  assert.deepEqual(diversi({ vit: { manuale: true, id: 'pecorino', sicurezza: 'certo' }, prezzo: 8 }, { vit, prezzo: 9, negozio: null }), { prezzo: 9 });
  assert.deepEqual(diversi({ prezzo: 8 }, { prezzo: null }), { prezzo: null });
});
