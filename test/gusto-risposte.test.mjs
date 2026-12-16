// Quante cose bisogna sapere di due vini per dire che si somigliano: di chi risponde "non so" si sa poco, e non si deve inventare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidati, frasiGusto, perTe, perTeNovita, punteggio, SOGLIE, vociDi } from '../js/gusto.js';
import { somiglianze } from '../js/insieme.js';
import { perchePropongo } from '../js/stasera-parole.js';
import { assaggio, datiVeri, palato, persona, profilo, vino, voce } from './aiuti-gusto.mjs';

const NUOVO = vino('Vino nuovo');
const BIANCHI = ['uno', 'due'].map((n) => voce(`Bianco ${n}`, 'mi-piace', '14-33', { tipologia: 'bianco' }));
const PIENI = { 'vit:merlot': 'adoro', 'vit:montepulciano': 'mi-piace', 'vit:negroamaro': 'mi-piace', 'vit:nebbiolo': 'no', 'vit:fiano': 'mi-piace' };
const FRESCHI = { 'vit:ribolla-gialla': 'adoro', 'vit:muller-thurgau': 'adoro', 'vit:carricante': 'mi-piace', 'vit:chardonnay': 'no', 'vit:gewurztraminer': 'no' };
const veri = (tipologia) => candidati(datiVeri()).filter((c) => c.tipologia === tipologia);
/** Un vino senza scheda: se ne sa solo quello che si è risposto. */
const ignoto = (voto, risposte, tipologia = 'rosso') => vociDi('a', [assaggio('id-Ignoto', 'a', voto, { risposte })], [vino('Ignoto', { tipologia })], datiVeri());
const giudizi = (tipologia, voci) => veri(tipologia).map((c) => perTeNovita(c, voci));

test('punteggio: servono tre caratteristiche in comune, oltre alla dolcezza', () => {
  for (const cifre of ['---3-', '1--3-', '-3-3-', '13-3-', '1---5']) assert.equal(punteggio(palato('13333'), palato(cifre)), null, cifre);
  for (const cifre of ['-333-', '13-33', '1-333']) assert.equal(punteggio(palato('13333'), palato(cifre)), 1, cifre);
  assert.equal(punteggio(palato('13-33'), palato('13-3-')), null, 'anche nei bianchi, che ne hanno tre in tutto');
});

test('un vino bocciato di cui si sa poco non cambia nessun giudizio, e non si cita', () => {
  for (const [tipologia, assaggi] of [['rosso', PIENI], ['bianco', FRESCHI]]) {
    const senza = persona(assaggi);
    for (const risposte of ['---3-', '1--3-', '-3-3-', '---5-', '13--3']) for (const voto of ['no', 'cosi-cosi']) {
      assert.deepEqual(giudizi(tipologia, [...senza, ...ignoto(voto, risposte, tipologia)]), giudizi(tipologia, senza), `${tipologia} ${voto} ${risposte}`);
    }
  }
  // Con tre risposte, o con tutte, invece conta.
  for (const risposte of ['13355', '1335-', '-3355']) {
    assert.ok(giudizi('rosso', [...persona(PIENI), ...ignoto('no', risposte)]).some((g) => /^Somiglia a «Ignoto», che non ti è piaciuto/.test(g.perche)), risposte);
  }
});

test('un vino adorato di cui si sa poco entra nella media, ma non si cita e non rende vicino un vino dolce', () => {
  const senza = persona(PIENI);
  for (const risposte of ['---5-', '1--5-', '---55', '---1-']) {
    const voci = [...senza, ...ignoto('adoro', risposte)];
    for (const g of giudizi('rosso', voci)) assert.doesNotMatch(g.perche, /Ignoto/, risposte);
    assert.equal(perTeNovita(veri('rosso').find((c) => c.id === 'aleatico'), voci).livello, 'lontano', risposte);
  }
  const punti = (voci) => giudizi('rosso', voci).map((g) => g.punteggio);
  assert.notDeepEqual(punti([...senza, ...ignoto('adoro', '---1-')]), punti(senza), 'nella media c’è');
});

test('se dei vini piaciuti si sa troppo poco, non si dice né vicino né lontano', () => {
  const di = (cifre, ...rossi) => perTe(profilo(cifre), NUOVO, [...rossi.map(([voto, c], i) => voce(`v${i}`, voto, c)), ...BIANCHI]);
  // Uno solo, o due che insieme dicono tutto ma che da soli non bastano.
  for (const cifre of ['13355', '13311', '13344']) {
    assert.deepEqual(di(cifre, ['adoro', '---5-'], ['no', '15115'], ['no', '15115']), { livello: 'sconosciuto' }, cifre);
    assert.deepEqual(di(cifre, ['adoro', '13---'], ['adoro', '---55'], ['no', '15115']), { livello: 'sconosciuto' }, cifre);
  }
  // Se però somiglia a uno che non è piaciuto, si dice.
  const no = di('15115', ['adoro', '---5-'], ['adoro', '---5-'], ['no', '15115']);
  assert.deepEqual([no.livello, no.perche], ['lontano', 'Rosso leggero e poco tannico, come «v2», che non ti è piaciuto.']);
  assert.equal(di('15115', ['adoro', '---5-'], ['adoro', '---5-'], ['cosi-cosi', '15115']).livello, 'da-provare');
});

test('una frase su «i rossi che ti piacciono» vuole che se ne sappia abbastanza per due su tre', () => {
  const di = (cifre, ...rossi) => perTe(profilo(cifre), NUOVO, [...rossi.map(([voto, c], i) => voce(`v${i}`, voto, c)), ...BIANCHI]);
  const perche = (...x) => di(...x).perche;
  // «Più che ai rossi che ti piacciono»: di due su tre non si sa.
  assert.equal(perche('15115', ['adoro', '15555'], ['adoro', '15555'], ['no', '15115']), 'Somiglia a «v2», che non ti è piaciuto, più che ai rossi che ti piacciono.');
  assert.equal(perche('15115', ['adoro', '15555'], ['adoro', '-5---'], ['adoro', '-5---'], ['no', '15115']), 'Somiglia a «v3», che non ti è piaciuto.');
  // «Non somiglia molto ai rossi che ti piacciono»: lo stesso.
  assert.equal(perche('13555', ['adoro', '15155'], ['adoro', '13511'], ['no', '11111']), 'Non somiglia molto ai rossi che ti piacciono.');
  assert.equal(perche('13555', ['adoro', '15155'], ['adoro', '13---'], ['adoro', '13---'], ['no', '11111']), 'Non somiglia molto a «v0», che hai adorato.');
  // «Ma non a tutti»: un vino che si conosce poco può essere diverso di sicuro, se la differenza è grande.
  const meta = di('13355', ['mi-piace', '13355'], ['adoro', '---11'], ['no', '11111']);
  assert.deepEqual([meta.livello, meta.perche], ['da-provare', 'Somiglia a «v0», che ti è piaciuto, ma non a tutti i rossi che ti piacciono.']);
  assert.doesNotMatch(perche('13355', ['mi-piace', '13355'], ['adoro', '---3-'], ['no', '11111']), /non a tutti/, 'due punti in una cosa sola non bastano');
});

test('se nessuno di quelli piaciuti è diverso di sicuro, non è mai lontano', () => {
  // La media la spostano quelli di cui si sa poco: il solo che si conosce bene gli somiglia.
  const voci = [voce('Noto', 'mi-piace', '13355'), voce('A', 'adoro', '---4-'), voce('B', 'adoro', '-3---'), voce('C', 'adoro', '--1--'), voce('Barolo', 'cosi-cosi', '11111', { vit: 'nebbiolo' }), ...BIANCHI];
  const g = perTe(profilo('15355'), vino('Nuovo', { vit: 'nebbiolo' }), voci);
  assert.deepEqual([g.livello, g.perche], ['da-provare', 'Rosso corposo e alcolico, come «Noto», che ti è piaciuto. Ma «Barolo», della stessa uva, ti è sembrato così così.']);
});

test('a pari merito tra uno piaciuto e un "così così" non si dice mai lontano', () => {
  const con = (voto) => perTe(profilo('13233'), NUOVO, [voce('Buono', 'adoro', '13233'), voce('Altro', voto, '13233'), voce('P1', 'adoro', '15555'), voce('P2', 'adoro', '15555'), ...BIANCHI]);
  const cosi = con('cosi-cosi');
  assert.deepEqual([cosi.livello, cosi.perche], ['da-provare', 'Somiglia a «Buono», che hai adorato, ma anche a «Altro», che ti è sembrato così così.']);
  assert.ok(cosi.punteggio >= SOGLIE.daProvare && cosi.punteggio < SOGLIE.vicino);
  assert.equal(con('no').livello, 'lontano', 'con un "no" decide la media');
});

test('se non è piaciuto niente, «è un po’ diverso» vuole che si sappia abbastanza di tutti quelli bocciati', () => {
  const perche = (...rossi) => perTe(profilo('13333'), NUOVO, [...rossi.map((c, i) => voce(`v${i}`, 'no', c)), ...BIANCHI]).perche;
  assert.equal(perche('15155', '13511', '15111'), 'Finora nessun rosso ti è piaciuto: questo è un po’ diverso.');
  assert.equal(perche('15155', '13511', '---3-'), 'Finora nessun rosso ti è piaciuto.');
  assert.equal(perche('15155', '15115', '---5-'), 'Finora nessun rosso ti è piaciuto.', 'uno è più leggero');
});

// In queste frasi si parla di una caratteristica alla volta: chi non ha risposto non la dimostra, e non si cita.
test('nelle frasi sul gusto una risposta sola vale solo per quella caratteristica', () => {
  const con = (...voci) => frasiGusto(voci.map(([voto, cifre], i) => voce(`v${i}`, voto, cifre)));
  assert.deepEqual(con(['adoro', '13213'], ['adoro', '---1-'], ['no', '13553'], ['no', '---5-']).map((f) => f.testo), ['Ti piacciono i rossi leggeri.'], 'del tannino si sa di uno solo');
  const [f] = con(['adoro', '13213'], ['adoro', '13213'], ['adoro', '---1-'], ['no', '13533'], ['no', '13533'], ['no', '---3-']);
  assert.deepEqual([f.testo, f.piaciuti.length, f.nonPiaciuti.length], ['Ti piacciono i rossi leggeri con poco tannino.', 3, 3]);
  const [a, b] = [['13213', '---1-', '---1-'], ['13213', '13213', '13213']].map((l) => l.map((c, i) => voce(`v${i}`, 'adoro', c)));
  assert.deepEqual(somiglianze(a, b).map((x) => x.testo), ['A tutti e due piacciono i rossi leggeri.']);
});

test('insieme: un vino piaciuto a tutti e due si cita solo se lo sentono uguale in abbastanza cose', () => {
  const di = (mia, sua) => {
    const [io, altro] = [mia, sua].map((c) => ({ giudizio: { livello: 'vicino', punteggio: 1 }, voce: null, voci: [voce('Comune', 'adoro', c)] }));
    return perchePropongo({ cibo: 'niente', profilo: profilo('13233'), io, altro });
  };
  assert.equal(di('13233', '13233'), 'Rosso di corpo medio e poco tannico, come «Comune», che avete adorato.');
  assert.equal(di('13233', '1--3-'), 'È vicino ai gusti di tutti e due.');
  assert.equal(di('13233', '15535'), 'È vicino ai gusti di tutti e due.');
});
