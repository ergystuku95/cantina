import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frasiGusto } from '../js/gusto.js';
import { palato, persona, voce } from './aiuti-gusto.mjs';

const nomi = (vini) => vini.map((v) => v.nome);
const frasi = (...voci) => frasiGusto(voci.map(([voto, cifre, tipologia = 'rosso'], i) => voce(`${voto} ${i}`, voto, cifre, { tipologia })));
const testi = (...voci) => frasi(...voci).map((f) => f.testo);

test('una frase quando piaciuti e non piaciuti sono chiaramente diversi, con i vini che la dimostrano', () => {
  const [f, ...altre] = frasi(['adoro', '13233'], ['mi-piace', '13233'], ['no', '13533'], ['cosi-cosi', '13533'], ['adoro', '13-33', 'bianco']);
  assert.equal(f.testo, 'Ti piacciono i rossi con poco tannino.');
  assert.deepEqual([f.tipologia, nomi(f.piaciuti), nomi(f.nonPiaciuti)], ['rosso', ['adoro 0', 'mi-piace 1'], ['no 2', 'cosi-cosi 3']]);
  assert.deepEqual(altre, []);
});

test('al massimo una frase per tipologia, con i due tratti più netti', () => {
  assert.deepEqual(testi(['adoro', '13233'], ['mi-piace', '13233'], ['no', '13555'], ['no', '13554']), ['Ti piacciono i rossi di corpo medio con poco tannino.']);
  assert.deepEqual(testi(['adoro', '15-11', 'bianco'], ['adoro', '15-11', 'bianco'], ['no', '12-55', 'bianco'], ['no', '12-45', 'bianco'],
    ['adoro', '13533'], ['adoro', '13533'], ['no', '13133'], ['no', '13233']), ['Ti piacciono i rossi con tanto tannino.', 'Ti piacciono i bianchi leggeri e poco alcolici.']);
});

test('se sono piaciuti tutti, si dice solo quello che spicca', () => {
  assert.deepEqual(testi(['adoro', '14-33', 'bianco'], ['mi-piace', '14-33', 'bianco'], ['adoro', '15-33', 'bianco']), ['Ti piacciono i bianchi molto freschi.']);
  assert.deepEqual(testi(['adoro', '13333'], ['mi-piace', '13333'], ['adoro', '13333']), [], '«secchi» per un rosso è un’ovvietà');
  assert.deepEqual(testi(['adoro', '43-33', 'dolce'], ['mi-piace', '53-33', 'dolce'], ['adoro', '43-33', 'dolce']), []);
  assert.deepEqual(testi(['adoro', '24-22', 'spumante'], ['mi-piace', '24-22', 'spumante'], ['adoro', '14-22', 'spumante']), ['Ti piacciono gli spumanti secchi e molto freschi.']);
});

test('se sono piaciuti quasi tutti, il solo bocciato deve stare dall’altra parte', () => {
  const alcolici = [['adoro', '13334'], ['adoro', '13334'], ['mi-piace', '13334']];
  assert.deepEqual(testi(...alcolici, ['no', '13332']), ['Ti piacciono i rossi alcolici.']);
  assert.deepEqual(testi(...alcolici, ['no', '13335']), [], 'è ancora più alcolico: non dimostra niente');
  assert.deepEqual(testi(['adoro', '13335'], ['adoro', '13335'], ['mi-piace', '13335'], ['no', '13334']), [], 'è alcolico anche quello bocciato');
  assert.deepEqual(testi(...alcolici, ['no', '1333-']), [], 'di quello bocciato non si sa');
  const leggeri = [['adoro', '13323'], ['adoro', '13323'], ['mi-piace', '13323']];
  assert.deepEqual(testi(...leggeri, ['no', '13353']), ['Ti piacciono i rossi leggeri.']);
  assert.deepEqual(testi(...leggeri, ['no', '13313']), []);
});

test('«secchi» si dice quando la differenza sta proprio lì', () => {
  assert.deepEqual(testi(['adoro', '13-33', 'bianco'], ['mi-piace', '13-33', 'bianco'], ['no', '53-33', 'bianco'], ['no', '43-33', 'bianco']), ['Ti piacciono i bianchi secchi.']);
  assert.deepEqual(testi(['adoro', '43-44', 'dolce'], ['mi-piace', '33-44', 'dolce'], ['no', '53-44', 'dolce'], ['no', '53-44', 'dolce']), ['Tra i vini dolci preferisci quelli meno dolci.']);
});

test('se la parola è la stessa per i piaciuti e per gli altri, si confrontano', () => {
  assert.deepEqual(testi(['adoro', '13433'], ['mi-piace', '13433'], ['no', '13533'], ['no', '13533']), ['Tra i rossi preferisci quelli meno tannici.']);
  // Piacciono un vino leggero e uno medio: «leggeri» sarebbe falso, «più leggeri» no.
  assert.deepEqual(testi(['adoro', '13313'], ['mi-piace', '13333'], ['no', '13353'], ['no', '13353']), ['Tra i rossi preferisci quelli più leggeri.']);
  // Se uno dei due tratti si può dire solo così, si confrontano tutti e due: nessuno si perde.
  assert.deepEqual(testi(['adoro', '13223'], ['mi-piace', '13233'], ['no', '13543'], ['no', '13443']), ['Tra i rossi preferisci quelli meno tannici e più leggeri.']);
});

// Un vino solo non fa un gusto: la media si sposta, ma la frase sarebbe falsa per quasi tutti gli altri.
test('un confronto si dice solo se vale per due terzi dei vini piaciuti, e degli altri', () => {
  const veri = (vini) => frasiGusto(persona(vini)).map((f) => f.testo);
  assert.deepEqual(veri({ 'vit:merlot': 'adoro', 'vit:montepulciano': 'adoro', 'vit:aleatico': 'mi-piace', 'vit:negroamaro': 'no', 'vit:nero-d-avola': 'cosi-cosi' }), []);
  assert.deepEqual(veri({ 'vit:pinot-nero': 'adoro', 'vit:nebbiolo': 'adoro', 'vit:primitivo': 'mi-piace', 'vit:schiava': 'mi-piace', 'vit:merlot': 'cosi-cosi', 'vit:lambrusco': 'no' }), []);
  assert.deepEqual(testi(['adoro', '13313'], ['mi-piace', '13353'], ['no', '13353'], ['no', '13353']), [], 'uno leggero e uno pieno');
  assert.deepEqual(testi(['adoro', '23333'], ['mi-piace', '23333'], ['no', '13333'], ['no', '13333']), [], 'tra dolcezza 1 e 2 non si sente niente');
  assert.deepEqual(testi(['adoro', '13-33'], ['mi-piace', '13-33'], ['mi-piace', '13233'], ['no', '13533'], ['no', '13533']), [], 'di due su tre il tannino non si sa');
});

test('con pochi dati, o senza differenze, nessuna frase', () => {
  assert.deepEqual(testi(), []);
  assert.deepEqual(testi(['adoro', '15-11', 'bianco'], ['adoro', '15-11', 'bianco']), []);
  assert.deepEqual(testi(['adoro', '13233'], ['mi-piace', '13233'], ['no', '13533']), [], 'uno solo non piaciuto, due piaciuti');
  assert.deepEqual(testi(['no', '15555'], ['no', '15555'], ['no', '15555'], ['no', '15555']), []);
  assert.deepEqual(testi(['adoro', '13233'], ['mi-piace', '13433'], ['no', '13333'], ['no', '13333']), []);
  assert.deepEqual(testi(['adoro', '13133'], ['mi-piace', '13133'], ['adoro', '13133'], ['no', '13133']), [], 'uno uguale che non è piaciuto basta a tacere');
  assert.deepEqual(frasiGusto([1, 2, 3].map((n) => ({ ...voce(`m${n}`, 'adoro', '13233'), valori: palato('-----') }))), []);
});
