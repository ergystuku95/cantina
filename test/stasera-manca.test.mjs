import { test } from 'node:test';
import assert from 'node:assert/strict';
import { percheManca } from '../js/stasera-manca.js';
import { profilo, vino, voce } from './aiuti-gusto.mjs';

const PIZZA = { perChi: 'insieme', tipologia: null, cibo: 'pizza', spesa: 'fino-10' };
const in2 = (nome, altro = {}) => vino(nome, { inCasa: 1, ...altro });
const base = (altro = {}) => ({ vini: [], vociIo: [], vociAltro: [], lei: { uid: 'lei', nome: 'Dora' }, profiloDi: () => profilo('13333'), ...altro });
const dice = (quale, scelte, ctx, idee = {}) => percheManca(quale, { ...PIZZA, ...scelte }, base(ctx), idee);

test('in casa: non c’è niente, niente di adatto, o niente che vada bene a tutti e due', () => {
  assert.equal(dice('inCasa'), 'In casa non avete bottiglie.');
  assert.equal(dice('inCasa', { perChi: 'io' }, { lei: null }), 'In casa non hai bottiglie.');
  const pesce = () => profilo('13333', 'rosso', { abbinamenti: ['pesce'] });
  assert.equal(dice('inCasa', {}, { vini: [in2('a')], profiloDi: pesce }), 'In casa non avete niente adatto alla pizza.');
  assert.equal(dice('inCasa', { perChi: 'io' }, { vini: [in2('a')], profiloDi: pesce, lei: null }), 'In casa non hai niente adatto alla pizza.');
  assert.equal(dice('inCasa', { tipologia: 'rosso' }, { vini: [in2('a')], profiloDi: pesce }), 'In casa non avete nessun rosso adatto alla pizza.');
  assert.equal(dice('inCasa', { tipologia: 'spumante', cibo: 'niente' }, { vini: [in2('a')] }), 'In casa non avete nessuno spumante.');
  // Adatto c'era: allora è scartato perché è lontano dai gusti.
  assert.equal(dice('inCasa', {}, { vini: [in2('a')] }), 'In casa c’è un vino adatto alla pizza, ma non va bene a tutti e due.');
  assert.equal(dice('inCasa', { perChi: 'io' }, { vini: [in2('a')] }), 'In casa c’è un vino adatto alla pizza, ma è lontano dai tuoi gusti.');
  assert.equal(dice('inCasa', { cibo: 'niente' }, { vini: [in2('a'), in2('b')] }), 'In casa ci sono 2 vini, ma non vanno bene a tutti e due.');
});

test('in casa: di una bottiglia sconosciuta non si dice che non va bene', () => {
  const boh = () => ({ stato: 'sconosciuto', tipologia: null });
  assert.equal(dice('inCasa', {}, { vini: [in2('a')], profiloDi: boh }), 'In casa non avete niente adatto alla pizza, che io sappia.');
  assert.equal(dice('inCasa', { tipologia: 'rosso' }, { vini: [in2('a')], profiloDi: boh }), 'In casa non avete nessun rosso, che io sappia.');
  // Un rosso che con la pizza non va c'è, ma l'altra bottiglia può essere quella giusta.
  const misto = (v) => (v.nome === 'boh' ? boh() : profilo('13333', 'rosso', { abbinamenti: ['pesce'] }));
  assert.equal(dice('inCasa', { tipologia: 'rosso' }, { vini: [in2('a'), in2('boh')], profiloDi: misto }), 'In casa non avete nessun rosso adatto alla pizza, che io sappia.');
  assert.equal(dice('inCasa', {}, { vini: [in2('a'), in2('boh')], profiloDi: misto }), 'In casa non avete niente adatto alla pizza, che io sappia.');
  const senzaScheda = (v) => (v.nome === 'boh' ? { stato: 'in-arrivo', tipologia: 'rosso' } : misto(v));
  assert.equal(dice('inCasa', { tipologia: 'rosso' }, { vini: [in2('a'), in2('boh')], profiloDi: senzaScheda }), 'In casa non avete nessun rosso adatto alla pizza, che io sappia.');
  // Di un bianco senza scheda si sa che non è un rosso.
  assert.equal(dice('inCasa', { tipologia: 'rosso' }, { vini: [in2('a'), in2('boh', { tipologia: 'bianco' })], profiloDi: misto }), 'In casa non avete nessun rosso adatto alla pizza.');
  // Se la tipologia è scritta nella casa, si sa.
  assert.equal(dice('inCasa', { tipologia: 'rosso' }, { vini: [in2('a', { tipologia: 'bianco' })], profiloDi: boh }), 'In casa non avete nessun rosso.');
});

test('un vino sicuro: nessuno è piaciuto, o nessuno va bene stasera', () => {
  assert.equal(dice('sicuro'), 'Non avete ancora un vino piaciuto a tutti e due.');
  assert.equal(dice('sicuro', { perChi: 'io' }), 'Non hai ancora votato un vino che ti piace.');
  const [a, b] = [voce('a', 'adoro', '13333'), voce('a', 'mi-piace', '13333')];
  assert.equal(dice('sicuro', {}, { vociIo: [a], vociAltro: [b] }), 'Tra i vini piaciuti a tutti e due non ne trovo uno adatto alla pizza, fino a 10 €.');
  const bianco = () => profilo('13333', 'bianco');
  assert.equal(dice('sicuro', { perChi: 'io', tipologia: 'bianco', spesa: 'oltre-20' }, { vociIo: [a], profiloDi: bianco }), 'Tra i bianchi che ti piacciono non ne trovo uno adatto alla pizza, oltre i 20 €.');
  assert.equal(dice('sicuro', { cibo: 'niente', spesa: '10-20' }, { vociIo: [a], vociAltro: [b] }), 'Tra i vini piaciuti a tutti e due non ne trovo uno da 10 a 20 €.');
  assert.equal(dice('sicuro', {}, { vociIo: [a], vociAltro: [b] }, { inCasa: { voce: a.vino } }), 'Oltre a quello in casa, tra i vini piaciuti a tutti e due non ne trovo un altro adatto alla pizza, fino a 10 €.');
});

test('un vino sicuro: se di quel tipo non ne è piaciuto nessuno si dice quello', () => {
  const [a, b] = [voce('a', 'adoro', '13333'), voce('a', 'mi-piace', '13333')];
  const insieme = { vociIo: [a], vociAltro: [b] };
  assert.equal(dice('sicuro', { tipologia: 'rosato' }, insieme), 'Non avete ancora un rosato piaciuto a tutti e due.');
  assert.equal(dice('sicuro', { tipologia: 'spumante', perChi: 'io' }, insieme), 'Non hai ancora votato uno spumante che ti piace.');
  assert.match(dice('sicuro', { tipologia: 'rosso' }, insieme), /^Tra i rossi piaciuti a tutti e due non ne trovo uno/);
  // Di quello piaciuto non si sa che vino è: potrebbe essere un rosato.
  const boh = () => ({ stato: 'tipologia-incerta', tipologia: null });
  assert.equal(dice('sicuro', { tipologia: 'rosato' }, { ...insieme, profiloDi: boh }), 'Non avete ancora un rosato piaciuto a tutti e due, che io sappia.');
});

test('uno da esplorare: quello che si è cercato, coi cibi al loro posto', () => {
  assert.equal(dice('esplora'), 'Non trovo una novità adatta alla pizza, fino a 10 €, che vada bene a tutti e due.');
  assert.equal(dice('esplora', { perChi: 'io', tipologia: 'spumante', cibo: 'aperitivo' }), 'Non trovo uno spumante nuovo adatto all’aperitivo, fino a 10 €, vicino ai tuoi gusti.');
  assert.equal(dice('esplora', { cibo: 'niente' }), 'Non trovo una novità fino a 10 €, che vada bene a tutti e due.');
  assert.match(dice('esplora', { cibo: 'carne-rossa' }), /alla carne rossa/);
  assert.match(dice('esplora', { cibo: 'carne-bianca' }), /alla carne bianca/);
  assert.match(dice('esplora', { cibo: 'pesce' }), /al pesce/);
  assert.match(dice('esplora', { cibo: 'formaggi' }), /ai formaggi/);
});
