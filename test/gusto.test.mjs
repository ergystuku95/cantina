import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  candidati, maiAssaggiati, perTe, perTeNovita, preferiti, profiloCerto, profiloPreferito, punteggio, scoperte, SOGLIE, ultimiAssaggi, valoriAssaggio, vociDi,
} from '../js/gusto.js';
import { modelloVino } from '../js/modello-scheda.js';
import { VOTI } from '../js/vocabolario.js';
import { datiProva } from './aiuti-dom.mjs';
import { assaggio, datiVeri, palato, persona, PERSONE, profilo, vino, voce } from './aiuti-gusto.mjs';

const nomi = (vini) => vini.map((v) => v.nome);
const NUOVO = vino('Vino nuovo');
// Il preferito dei rossi: dolcezza 1, acidità 3, tannino 2, corpo 3, alcol 3.
const ROSSI = [voce('Rosso Conero', 'adoro', '13233', { den: 'rosso-conero', vit: 'montepulciano' }), voce('Lacrima', 'mi-piace', '13233', { vit: 'lacrima' }),
  voce('Barolo', 'no', '14544', { den: 'barolo', vit: 'nebbiolo' })];
const BIANCHI = [voce('Verdicchio', 'adoro', '14-33', { tipologia: 'bianco' }), voce('Pecorino', 'mi-piace', '14-34', { tipologia: 'bianco' })];
const VOCI = [...ROSSI, ...BIANCHI];

// ── Le voci ──
test('conta l’ultimo voto di ogni vino: per data, e nello stesso giorno l’ultimo scritto', () => {
  assert.deepEqual(['adoro', 'mi-piace', 'cosi-cosi', 'no'].map((v) => VOTI[v]), [2, 1, -0.5, -2]);
  const vecchio = assaggio('v1', 'a', 'no', { data: '2026-01-01' });
  const nuovo = assaggio('v1', 'a', 'adoro', { data: '2026-02-01' });
  const dopo = assaggio('v1', 'a', 'mi-piace', { data: '2026-02-01', creato: 9 });
  assert.equal(ultimiAssaggi([vecchio, nuovo], 'a').get('v1').id, nuovo.id);
  assert.equal(ultimiAssaggi([dopo, vecchio, nuovo], 'a').get('v1').id, dopo.id);
  assert.equal(ultimiAssaggi([vecchio], 'b').size, 0);
});

test('voci: una per vino, i più recenti prima; i vini spariti e gli assaggi dell’altra persona non contano', () => {
  const dati = datiProva();
  const vini = [vino('Chianti', { den: 'chianti', id: 'v1' }), vino('Pecorino', { vit: 'pecorino', id: 'v2' }), vino('Altro', { id: 'v3' })];
  const assaggi = [assaggio('v1', 'a', 'no', { data: '2026-01-01' }), assaggio('v1', 'a', 'adoro', { data: '2026-02-01', risposte: '135--' }),
    assaggio('v2', 'a', 'mi-piace', { data: '2026-03-01' }), assaggio('v3', 'b', 'adoro'), assaggio('sparito', 'a', 'adoro')];
  const voci = vociDi('a', assaggi, vini, dati);
  assert.deepEqual(voci.map((v) => [v.vino.id, v.assaggio.voto, v.tipologia]), [['v2', 'mi-piace', 'bianco'], ['v1', 'adoro', 'rosso']]);
  assert.equal(voci[0].profilo.stato, 'completo');
  assert.deepEqual(voci[0].valori, voci[0].profilo.palato, 'tutto "non so": vale la scheda');
  assert.deepEqual([voci[1].profilo.stato, voci[1].valori], ['in-arrivo', palato('135--')], 'senza scheda: solo quello che ha sentito');
  assert.deepEqual([voci[1].den.nome, voci[1].vit, voci[0].den, voci[0].vit.nome], ['Chianti', null, null, 'Pecorino']);
  assert.deepEqual(vociDi('a', [], vini, dati), []);
});

test('voci: lo stesso vino della scheda, col collegamento del catalogo; "Non lo so" detto a mano resta', () => {
  const dati = datiProva();
  const id = '8000000000101';
  const vini = [vino('Il mio Pecorino', { id, codice: id, produttore: null })];
  assert.equal(vociDi('a', [assaggio(id, 'a', 'adoro')], vini, dati)[0].vit.id, 'pecorino');
  vini[0].den = { id: null, manuale: true };
  const [v] = vociDi('a', [assaggio(id, 'a', 'adoro')], vini, dati);
  assert.deepEqual([v.vino.nome, v.den, v.vit, v.tipologia, v.valori], ['Il mio Pecorino', null, null, null, palato('-----')]);
});

test('valori: la risposta, o la scheda se è "non so"; se dicono la stessa cosa vale il numero della scheda, che è più preciso', () => {
  const bianco = profilo('14334', 'bianco');
  assert.deepEqual(valoriAssaggio({ risposte: palato('-1-5-') }, bianco), palato('11-54'));
  assert.deepEqual(valoriAssaggio({ risposte: palato('15535') }, bianco), palato('14-34'), 'tannino solo per i rossi; 5 e 4 sono tutti e due "Molto fresco"');
  assert.deepEqual(valoriAssaggio({ risposte: palato('15111') }, profilo('14233')), palato('14211'));
  assert.deepEqual(valoriAssaggio({ risposte: palato('1-5--') }, { stato: 'in-arrivo', tipologia: 'rosso' }), palato('1-5--'));
  assert.deepEqual(valoriAssaggio({ risposte: palato('1-5--') }, { stato: 'sconosciuto' }), palato('1----'));
});

// ── I conti ──
test('profilo preferito: la media dei vini piaciuti, quelli adorati contano il doppio', () => {
  const p = profiloPreferito([voce('x', 'adoro', '13233'), voce('y', 'mi-piace', '15-33'), voce('z', 'no', '15555'), voce('w', 'adoro', '51-11', { tipologia: 'bianco' })], 'rosso');
  assert.equal(p.acidita.toFixed(2), '3.67');
  assert.deepEqual([p.dolcezza, p.tannino, p.corpo], [1, 2, 3], 'dove un valore manca contano gli altri');
  assert.equal(profiloPreferito(VOCI, 'bianco').tannino, null);
  assert.equal(profiloPreferito(VOCI, 'dolce'), null);
  assert.equal(profiloPreferito([voce('z', 'no', '15555')], 'rosso'), null);
});

test('punteggio: 1 meno un quarto della distanza media, sulle caratteristiche che si conoscono', () => {
  assert.equal(punteggio(palato('53333'), palato('53333')), 1);
  assert.equal(punteggio(palato('-5555'), palato('-1111')), 0);
  assert.equal(punteggio(palato('-4-35'), palato('33333')), 0.75);
  assert.equal(punteggio(palato('23333'), palato('13333')), 1, 'tra secchi la dolcezza non si sente');
  assert.equal(punteggio(palato('53333'), palato('13333')), punteggio(palato('53333'), palato('23333')), 'un dolce è lontano uguale da tutti i secchi');
  assert.equal(punteggio(palato('1----'), palato('2----')), null, 'sapere solo che sono secchi non dice niente');
  assert.equal(punteggio(palato('1-3--'), palato('-3---')), null);
});

test('punteggio: la dolcezza non fa salti', () => {
  const con = (dolcezza, cifre) => punteggio(palato(cifre), { ...palato('13333'), dolcezza });
  for (const cifre of ['14244', '24244', '34244', '54244']) {
    for (let d = 1; d < 5; d += 0.01) assert.ok(Math.abs(con(d, cifre) - con(d + 0.01, cifre)) < 0.001, `${cifre} ${d}`);
  }
});

// ── Una tipologia indovinata ──
const MONTE_PULCIANO = '8021230038016'; // «Monte pulciano d'Abruzzo»: si sa solo "Abruzzo", e la prima tipologia è il bianco
test('una tipologia indovinata non è una tipologia: né quella né la sua scheda', () => {
  const dati = datiVeri();
  const v = { ...dati.perCodice.get(MONTE_PULCIANO), id: 'v1', inCasa: 1 };
  assert.equal(modelloVino(v, dati).tipologia.indovinata, true);
  const certo = profiloCerto(modelloVino(v, dati));
  assert.deepEqual([certo.palato, certo.tipologia, certo.abbinamenti, certo.prezzo], [undefined, null, undefined, undefined]);
  const [sua] = vociDi('a', [assaggio('v1', 'a', 'adoro', { risposte: '13555' })], [v], dati);
  assert.deepEqual([sua.tipologia, sua.valori, sua.profilo], [null, palato('13-55'), certo]);
  assert.deepEqual(perTe(certo, { ...v, id: 'altra' }, persona(PERSONE.freschi)), { livello: 'sconosciuto' });
  // Se la tipologia è scritta, la scheda vale.
  assert.equal(profiloCerto(modelloVino({ ...v, tipologia: 'rosso' }, dati)).tipologia, 'rosso');
  assert.equal(profiloCerto(modelloVino(vino('X', { den: 'barbaresco', tipologia: 'rosso' }), dati)).tipologia, 'rosso', 'si sa anche senza la scheda');
});

// ── Per te ──
test('per te: con pochi assaggi dice quanti ne mancano, in tutto e di quella tipologia', () => {
  const p = profilo('13233');
  assert.deepEqual(perTe(p, NUOVO, VOCI.slice(0, 4)), { livello: 'pochi', mancano: 1, dellaTipologia: 0 });
  assert.deepEqual(perTe(p, NUOVO, [...VOCI.slice(1), voce('Fiano', 'no', '14-44', { tipologia: 'bianco' })]), { livello: 'pochi', mancano: 1, dellaTipologia: 1 });
  assert.deepEqual(perTe(p, NUOVO, []), { livello: 'pochi', mancano: 5, dellaTipologia: 3 });
  assert.deepEqual(perTe(profilo('13-33', 'rosato'), NUOVO, VOCI), { livello: 'pochi', mancano: 3, dellaTipologia: 3 });
});

test('per te: senza scheda, o senza niente da confrontare, non si sa', () => {
  assert.deepEqual(perTe({ stato: 'in-arrivo' }, NUOVO, VOCI), { livello: 'sconosciuto' });
  assert.deepEqual(perTe({ stato: 'sconosciuto' }, NUOVO, []), { livello: 'sconosciuto' });
  const muti = VOCI.map((v) => ({ ...v, valori: palato('-----') }));
  assert.deepEqual(perTe(profilo('13233'), NUOVO, muti), { livello: 'sconosciuto' });
});

test('per te: un vino già assaggiato vale il suo voto, anche con pochi assaggi e senza scheda', () => {
  const con = (voto) => perTe({ stato: 'in-arrivo' }, vino('Mio'), [voce('Mio', voto, '13333')]);
  const voti = ['adoro', 'mi-piace', 'cosi-cosi', 'no'];
  assert.deepEqual(voti.map((v) => con(v).livello), ['vicino', 'vicino', 'da-provare', 'lontano']);
  const punti = voti.map((v) => con(v).punteggio);
  assert.deepEqual(punti, [...new Set(punti)].sort((a, b) => b - a), 'il punteggio segue il voto');
  assert.ok(punti[1] > SOGLIE.vicino && punti[2] >= SOGLIE.daProvare && punti[3] < SOGLIE.daProvare);
  assert.deepEqual(voti.map((v) => [con(v).assaggiato, con(v).perche]), [[true, 'L’hai già assaggiato e lo hai adorato.'], [true, 'L’hai già assaggiato e ti è piaciuto.'],
    [true, 'L’hai già assaggiato: ti è sembrato così così.'], [true, 'L’hai già assaggiato e non ti è piaciuto.']]);
  assert.equal(perTe(profilo('13233'), NUOVO, VOCI).assaggiato, undefined);
  assert.equal(perTe(profilo('13233'), { nome: 'del catalogo' }, VOCI.map((v) => ({ ...v, vino: { ...v.vino, id: undefined } }))).assaggiato, undefined);
});

test('per te: vicino, da provare, lontano', () => {
  const di = (cifre) => perTe(profilo(cifre), NUOVO, VOCI);
  assert.equal(di('13233').livello, 'vicino');
  assert.equal(di('13333').livello, 'vicino');
  assert.equal(di('13344').livello, 'da-provare');
  assert.equal(di('14544').livello, 'lontano');
  assert.equal(di('51555').livello, 'lontano');
  for (const cifre of ['11111', '55555', '13233']) assert.ok(di(cifre).punteggio >= 0 && di(cifre).punteggio <= 1);
});

test('per te: a chi piacciono gli spumanti secchi, uno dolce è lontano', () => {
  const brut = ['uno', 'due', 'tre'].map((n) => voce(n, 'adoro', '24-22', { tipologia: 'spumante' }));
  const asti = perTe(profilo('54-21', 'spumante'), NUOVO, [...ROSSI, ...brut]);
  assert.deepEqual([asti.livello, asti.perche], ['lontano', 'Molto più dolce e meno alcolico degli spumanti che ti piacciono.']);
  assert.equal(perTe(profilo('15-22', 'spumante'), NUOVO, [...ROSSI, ...brut]).perche, 'Spumante secco e molto fresco, come «uno», che hai adorato.');
});

test('per te: la stessa uva o la stessa zona spostano un caso di confine, non uno netto', () => {
  const di = (cifre, altro) => perTe(profilo(cifre), vino('Vino nuovo', altro), VOCI);
  assert.ok(di('13233', { den: 'barolo' }).punteggio < di('13233').punteggio);
  assert.ok(di('13334', { vit: 'lacrima' }).punteggio > di('13334').punteggio);
  assert.equal(di('13233', { vit: 'lacrima' }).punteggio, 1, 'mai sopra 1');
  assert.deepEqual([di('13345').livello, di('13345', { vit: 'nebbiolo' }).livello], ['da-provare', 'lontano'], 'sul confine, in giù');
  const piena = VOCI.map((v) => (v.vino.nome === 'Lacrima' ? { ...v, valori: palato('13344') } : v));
  const su = (altro) => perTe(profilo('13444'), vino('Vino nuovo', altro), piena).livello;
  assert.deepEqual([su(), su({ vit: 'lacrima' })], ['da-provare', 'vicino'], 'sul confine, in su');
  assert.equal(di('13233', { vit: 'nebbiolo' }).livello, 'vicino');
  assert.equal(di('14544', { den: 'rosso-conero' }).livello, 'lontano');
  assert.equal(di('13233', { den: 'barolo', vit: 'lacrima' }).punteggio, 1, 'basta che una delle due sia piaciuta');
});

test('per te: un rosso bocciato non dice niente dei bianchi della stessa zona', () => {
  const voci = [...VOCI, voce('Terzo', 'adoro', '13-23', { tipologia: 'bianco' })];
  const di = (altro) => perTe(profilo('13-23', 'bianco'), vino('Nuovo', altro), voci).punteggio;
  assert.equal(di({ den: 'barolo' }), di());
});

test('per te: la stessa denominazione non conta se è larga: ci sta dentro di tutto', () => {
  const larga = { id: 'toscana', nome: 'Toscana', larga: true };
  const voci = [...VOCI, { ...voce('Bolgheri', 'no', '13544', { den: 'toscana' }), den: larga }];
  const di = (altro) => perTe(profilo('13333'), vino('Nuovo', altro), voci);
  assert.deepEqual(di({ den: 'toscana' }), di());
});

// ── Vicino a cosa? ──
const MISTI = { 'vit:pinot-nero': 'adoro', 'vit:schiava': 'mi-piace', 'vit:nebbiolo': 'adoro', 'vit:sagrantino': 'mi-piace', 'vit:merlot': 'no', 'den:rosso-piceno:rosso': 'no', 'vit:cesanese': 'no' };
const trova = (id, tipologia = 'rosso') => candidati(datiVeri()).find((c) => c.id === id && c.tipologia === tipologia);
test('per te: il gemello di un vino bocciato non è mai vicino, e la frase lo nomina', () => {
  const g = perTeNovita(trova('susumaniello'), persona(MISTI));
  assert.deepEqual([g.livello, g.perche], ['da-provare', 'Somiglia a «Merlot», che non ti è piaciuto, più che ai rossi che ti piacciono.']);
  assert.ok(g.punteggio < SOGLIE.vicino && g.punteggio >= SOGLIE.daProvare);
});

test('per te: il gemello di un vino piaciuto non è mai lontano, e la frase lo nomina', () => {
  const g = perTeNovita(trova('schiava'), persona(MISTI));
  assert.deepEqual([g.livello, g.perche], ['da-provare', 'Somiglia a «Schiava», che ti è piaciuto, ma non a tutti i rossi che ti piacciono.']);
  assert.ok(g.punteggio >= SOGLIE.daProvare && g.punteggio < SOGLIE.vicino);
  // Anche quando a "da provare" ci arriva da solo, o quando è l'uva a portarlo giù.
  const dora = persona({ 'vit:merlot': 'mi-piace', 'vit:montepulciano': 'mi-piace', 'vit:aleatico': 'adoro', 'vit:nebbiolo': 'no', 'vit:aglianico': 'no' });
  assert.equal(perTeNovita(trova('aleatico'), dora).perche, 'Somiglia a «Aleatico», che hai adorato, ma non a tutti i rossi che ti piacciono.');
  const voci = [voce('Leggero', 'adoro', '13111'), voce('Pieno', 'adoro', '14555'), voce('Barolo', 'no', '15555', { vit: 'nebbiolo' }), ...BIANCHI];
  const giu = perTe(profilo('13111'), vino('Nuovo', { vit: 'nebbiolo' }), voci);
  assert.deepEqual([giu.livello, giu.perche], ['da-provare', 'Somiglia a «Leggero», che hai adorato, ma non a tutti i rossi che ti piacciono. E «Barolo», della stessa uva, non ti è piaciuto.']);
  // Simile ma non gemello (due punti): decide la media.
  assert.equal(perTe(profilo('12211'), NUOVO, voci).livello, 'lontano');
});

test('per te: ugualmente vicino a uno piaciuto e a uno bocciato, conta quello bocciato', () => {
  const con = (cifre, voto, ...altri) => perTe(profilo(cifre), NUOVO, [voce('Buono', 'adoro', '13233'), voce('Cattivo', voto, '13233'), ...altri, ...BIANCHI]);
  const pari = con('13233', 'no', voce('Altro', 'mi-piace', '13233'));
  assert.deepEqual([pari.livello, pari.perche], ['da-provare', 'Somiglia a «Buono», che hai adorato, ma anche a «Cattivo», che non ti è piaciuto.']);
  assert.equal(con('13233', 'cosi-cosi', voce('Altro', 'mi-piace', '13233')).perche, 'Somiglia a «Buono», che hai adorato, ma anche a «Cattivo», che ti è sembrato così così.');
  assert.equal(con('13233', 'no', voce('Pieno', 'adoro', '15555'), voce('Pieno 2', 'adoro', '15555')).livello, 'lontano', 'pari non basta per salire');
  assert.equal(con('13133', 'no', voce('Più simile', 'mi-piace', '13133')).livello, 'vicino', 'uno piaciuto è più vicino ancora');
});

test('per te: vicino vuole un vino piaciuto che gli somiglia davvero, non solo la media', () => {
  const voci = [voce('Leggero', 'adoro', '14211'), voce('Pieno', 'adoro', '14455'), voce('Altro', 'cosi-cosi', '11155'), ...BIANCHI];
  const g = perTe(profilo('14333'), NUOVO, voci);
  assert.deepEqual([g.livello, g.perche], ['da-provare', 'Tra i rossi che ti piacciono il più simile è «Leggero»: questo è molto più corposo e più alcolico.']);
  for (const assaggi of [MISTI, ...Object.values(PERSONE)]) {
    const sue = persona(assaggi);
    for (const c of candidati(datiVeri()).filter((x) => x.tipologia === sue[0].tipologia)) {
      const x = perTeNovita(c, sue);
      if (x.livello !== 'vicino') continue;
      const simili = sue.filter((v) => VOTI[v.assaggio.voto] > 0 && punteggio(c.profilo.palato, v.valori) >= SOGLIE.simile);
      assert.ok(simili.some((v) => x.perche.includes(`«${v.vino.nome}»`)), `${c.nome}: ${x.perche}`);
    }
  }
});

// Chi comincia risponde «appena dolce» ai rossi fruttati, che sono secchi.
const APPENA_DOLCE = { 'vit:lacrima': ['adoro', { dolcezza: 3 }], 'vit:primitivo': ['mi-piace', { dolcezza: 3 }], 'vit:montepulciano': ['mi-piace', { dolcezza: 3 }],
  'vit:merlot': 'mi-piace', 'vit:nebbiolo': 'no', 'vit:sangiovese': 'cosi-cosi' };
test('per te: tre «appena dolce» non cambiano il gusto, e un vino dolce davvero resta lontano', () => {
  const voci = persona(APPENA_DOLCE);
  const g = candidati(datiVeri()).filter((c) => c.tipologia === 'rosso').map((c) => perTeNovita(c, voci));
  assert.ok(g.filter((x) => x.livello === 'vicino').length >= g.length / 5);
  assert.ok(g.filter((x) => /dolce/i.test(x.perche)).length < g.length / 3);
  for (const secchi of [PERSONE.leggeri, PERSONE.potenti]) assert.equal(perTeNovita(trova('aleatico'), persona(secchi)).livello, 'lontano');
});

test('per te: se di quella tipologia non è piaciuto niente, conta quanto somiglia a quelli bocciati', () => {
  const voci = [voce('Aglianico', 'cosi-cosi', '14544'), voce('Barolo', 'no', '14544'), voce('Cannonau', 'no', '13345'), ...BIANCHI];
  const simile = perTe(profilo('14444'), NUOVO, voci);
  assert.deepEqual([simile.livello, simile.perche], ['lontano', 'Rosso corposo e molto tannico, come «Barolo», che non ti è piaciuto.']);
  const diverso = perTe(profilo('14222'), NUOVO, voci);
  assert.deepEqual([diverso.livello, diverso.perche], ['da-provare', 'Finora nessun rosso ti è piaciuto: questo è diverso, molto più leggero e meno alcolico.']);
  assert.ok(diverso.punteggio >= SOGLIE.daProvare && diverso.punteggio < SOGLIE.vicino && simile.punteggio < SOGLIE.daProvare);
  // Somigliare a un "così così" non basta per dire lontano: quel vino, riassaggiato, sarebbe "da provare".
  const cosi = perTe(profilo('14233'), NUOVO, [voce('Bardolino', 'cosi-cosi', '14233'), voce('Barolo', 'no', '14544'), voce('Cannonau', 'no', '13345'), ...BIANCHI]);
  assert.deepEqual([cosi.livello, cosi.perche], ['da-provare', 'Rosso molto fresco e poco tannico, come «Bardolino», che ti è sembrato così così.']);
  assert.equal(perTe(profilo('13233'), NUOVO, VOCI.map((v) => ({ ...v, assaggio: { voto: 'no' }, valori: palato('-----') }))).livello, 'sconosciuto');
});

// ── Il perché ──
test('il perché di un vino vicino: due tratti e il vino piaciuto che gli somiglia', () => {
  const di = (cifre, voci = VOCI) => perTe(profilo(cifre), NUOVO, voci).perche;
  assert.equal(di('13233'), 'Rosso di corpo medio e poco tannico, come «Rosso Conero», che hai adorato.');
  const altre = [voce('Vino dell’Oste', 'mi-piace', '14233'), ...VOCI];
  assert.equal(di('14233', altre), 'Rosso molto fresco e poco tannico, come «Vino dell’Oste», che ti è piaciuto.');
  const dolci = ['uno', 'due', 'tre'].map((n) => voce(n, 'adoro', '43-44', { tipologia: 'dolce' }));
  assert.equal(perTe(profilo('43-44', 'dolce'), NUOVO, [...VOCI, ...dolci]).perche, 'Vino dolce fresco e corposo, come «uno», che hai adorato.');
});

test('il perché di un vino diverso: cosa cambia, e quanto', () => {
  const di = (cifre) => perTe(profilo(cifre), NUOVO, VOCI).perche;
  assert.equal(di('13344'), 'Più tannico e più corposo dei rossi che ti piacciono.');
  assert.equal(di('13511'), 'Molto più tannico e più leggero dei rossi che ti piacciono.');
  assert.equal(di('51233'), 'Molto più dolce e meno fresco dei rossi che ti piacciono.');
  assert.equal(di('53511'), 'Molto più dolce e più tannico dei rossi che ti piacciono.', 'il dolce si sente per primo');
  // Un Barolo le piace: «più tannico dei rossi che ti piacciono» sarebbe falso.
  const misti = [voce('Barolo', 'mi-piace', '14544'), voce('Schiava', 'adoro', '14112'), voce('Pinot', 'adoro', '14223'), ...BIANCHI];
  assert.equal(perTe(profilo('14454'), NUOVO, misti).perche, 'Molto più corposo e più tannico dei rossi che ti piacciono di solito.');
});

test('il perché di un vino diverso: solo quello che vale per due terzi dei vini piaciuti', () => {
  const dora = persona({ 'vit:merlot': 'mi-piace', 'vit:montepulciano': 'mi-piace', 'vit:aleatico': 'adoro', 'vit:nebbiolo': 'no', 'vit:aglianico': 'no' });
  for (const id of ['merlot', 'cesanese', 'susumaniello', 'nero-d-avola']) assert.doesNotMatch(perTeNovita(trova(id), dora).perche, /dolce/, id);
  assert.equal(perTeNovita(trova('merlot'), dora).perche, 'Rosso fresco e un po’ tannico, come «Merlot», che ti è piaciuto.');
  const di = (cifre, ...piaciuti) => perTe(profilo(cifre), NUOVO, [...piaciuti.map((p, i) => voce(`v${i}`, 'mi-piace', p)), ...BIANCHI]).perche;
  assert.equal(di('13355', '13311', '13311', '15155'), 'Molto più corposo e più alcolico dei rossi che ti piacciono di solito.', 'due su tre');
  assert.equal(di('13355', '13311', '13311', '13311'), 'Molto più corposo e più alcolico dei rossi che ti piacciono.', 'tutti');
  assert.equal(di('15344', '11333', '14333', '14333'), 'Più corposo e più fresco dei rossi che ti piacciono.', '«molto» solo se sono due punti per due su tre');
  // Ognuno è diverso in una cosa sola: nessun confronto è vero per due su tre.
  assert.equal(di('13555', '15155', '13515', '11551'), 'Non somiglia molto ai rossi che ti piacciono.');
  assert.equal(di('13555', '13555', '15155', '13515', '11551'), 'Somiglia a «v0», che ti è piaciuto, ma non a tutti i rossi che ti piacciono.');
});

test('il perché: se una bottiglia della stessa uva non è piaciuta, si dice', () => {
  const di = (cifre, altro) => perTe(profilo(cifre), vino('Vino nuovo', altro), VOCI).perche;
  assert.match(di('13233', { vit: 'nebbiolo' }), /, che hai adorato\. Ma «Barolo», della stessa uva, non ti è piaciuto\.$/);
  assert.match(di('13233', { den: 'barolo' }), / Ma «Barolo», della stessa denominazione, non ti è piaciuto\.$/);
  assert.match(di('13444', { vit: 'nebbiolo' }), /^Molto più tannico .* dei rossi che ti piacciono\. E «Barolo», della stessa uva, non ti è piaciuto\.$/);
  assert.equal(di('14544', { vit: 'nebbiolo' }), 'Somiglia a «Barolo», che non ti è piaciuto, più che ai rossi che ti piacciono.', 'una volta sola');
  // Somiglia a tutti quelli piaciuti, ma l'uva lo porta sotto la soglia: «ma non a tutti» sarebbe falso.
  const voci = [...['13313', '13331', '13133'].map((p, i) => voce(`v${i}`, 'mi-piace', p)), voce('Barolo', 'no', '15555', { vit: 'nebbiolo' }), ...BIANCHI];
  const g = perTe(profilo('13333'), vino('Nuovo', { vit: 'nebbiolo' }), voci);
  assert.deepEqual([g.livello, g.perche], ['da-provare', 'Rosso fresco e un po’ tannico, come «v0», che ti è piaciuto. Ma «Barolo», della stessa uva, non ti è piaciuto.']);
});

// ── Il mio gusto ──
const scritta = (id) => id && { id, nome: id.toUpperCase() };
const con = (nome, voto, vit, den = null) => ({ ...voce(nome, voto, '13333'), sicuri: { vit: scritta(vit), den: scritta(den) } });
test('preferiti: almeno due vini piaciuti, al massimo tre, solo con una media positiva; prima la media, poi quanti vini', () => {
  const due = (id, primo, secondo) => [con(`${id}1`, primo, id), con(`${id}2`, secondo, id)];
  const { vitigni, denominazioni } = preferiti([...due('a', 'mi-piace', 'mi-piace'), con('a3', 'mi-piace', 'a'), ...due('b', 'mi-piace', 'mi-piace'), ...due('c', 'adoro', 'mi-piace'),
    ...due('d', 'mi-piace', 'mi-piace'), ...due('e', 'no', 'adoro'), con('f', 'adoro', 'f'), con('8', 'mi-piace', null, 'z'), con('9', 'adoro', null, 'z')]);
  assert.deepEqual(vitigni.map((x) => [x.id, x.nome, nomi(x.vini)]), [['c', 'C', ['c1', 'c2']], ['a', 'A', ['a1', 'a2', 'a3']], ['b', 'B', ['b1', 'b2']]]);
  assert.deepEqual(denominazioni.map((x) => x.id), ['z']);
  // Uno adorato e due così così: ne è piaciuto uno solo.
  assert.deepEqual(preferiti([con('1', 'adoro', 'a'), con('2', 'cosi-cosi', 'a'), con('3', 'cosi-cosi', 'a')]), { denominazioni: [], vitigni: [] });
  assert.deepEqual(preferiti([]), { denominazioni: [], vitigni: [] });
});

test('preferiti e scoperte: un collegamento solo probabile non conta', () => {
  const dati = datiProva();
  const forse = (v) => ({ ...v, den: v.den && { ...v.den, sicurezza: 'probabile' }, vit: v.vit && { ...v.vit, sicurezza: 'probabile' } });
  const vini = [vino('1', { den: 'chianti', vit: 'sangiovese' }), vino('2', { den: 'chianti', vit: 'sangiovese' })];
  const voci = (elenco) => vociDi('a', elenco.map((v) => assaggio(v.id, 'a', 'adoro')), elenco, dati);
  assert.deepEqual([preferiti(voci(vini)).denominazioni.length, preferiti(voci(vini)).vitigni.length], [1, 1]);
  for (const incerti of [vini.map(forse), [vini[0], forse(vini[1])]]) assert.deepEqual(preferiti(voci(incerti)), { denominazioni: [], vitigni: [] });
  assert.deepEqual(scoperte(voci(vini.map(forse))), { denominazioni: 0, regioni: 0, vitigni: 0 });
  assert.deepEqual(scoperte(voci([vini[0], forse(vini[1])])), { denominazioni: 1, regioni: 1, vitigni: 1 });
  // Scelto a mano è certo.
  const amano = { ...vino('3'), den: { id: 'chianti', sicurezza: 'certo', manuale: true } };
  assert.equal(scoperte(voci([amano])).denominazioni, 1);
});

test('scoperte: denominazioni, regioni e vitigni diversi; quello che non si sa non conta', () => {
  const dati = datiProva();
  const vini = [vino('1', { den: 'chianti', vit: 'sangiovese' }), vino('2', { den: 'chianti' }), vino('3', { den: 'terre-di-chieti', vit: 'pecorino' }), vino('4', { vit: 'pecorino' }),
    vino('5', { den: 'non-esiste' }), { ...vino('6'), den: { id: null, manuale: true } }];
  assert.deepEqual(scoperte(vociDi('a', vini.map((v) => assaggio(v.id, 'a', 'no')), vini, dati)), { denominazioni: 2, regioni: 2, vitigni: 2 });
  assert.deepEqual(scoperte([]), { denominazioni: 0, regioni: 0, vitigni: 0 });
});

// ── I candidati ──
test('candidati: denominazioni con la loro scheda, una per tipologia, e vitigni con la riga senza zona', () => {
  const dati = datiProva((g) => { g.denominazioni.push({ ...g.denominazioni.find((d) => d.id === 'terre-di-chieti'), id: 'due-colori', nome: 'Due Colori', larga: false }); });
  const c = candidati(dati);
  assert.equal(candidati(dati), c, 'si calcola una volta sola');
  assert.deepEqual(c.filter((x) => x.tipo === 'den').map((x) => `${x.id} ${x.tipologia}`).sort(),
    ['due-colori bianco', 'due-colori rosso', 'prosecco spumante', 'verdicchio-dei-castelli-di-jesi bianco'], 'senza le zone larghe e le schede in arrivo');
  assert.deepEqual(c.filter((x) => x.tipo === 'vit').map((x) => x.id).sort(), ['glera', 'montepulciano', 'pecorino', 'sangiovese']);
  for (const x of c) assert.ok(x.profilo.stato === 'completo' && x.profilo.tipologia === x.tipologia && x.nome && x.quanti >= 0, x.id);
  const quanti = Object.fromEntries(c.map((x) => [`${x.id} ${x.tipologia}`, x.quanti]));
  assert.deepEqual([quanti['verdicchio-dei-castelli-di-jesi bianco'], quanti['pecorino bianco'], quanti['montepulciano rosso']], [1, 1, 0]);
});

test('candidati veri: tutti diversi, e mai una zona larga', () => {
  const c = candidati(datiVeri());
  assert.ok(c.length > 100);
  assert.equal(new Set(c.map((x) => `${x.tipo} ${x.id} ${x.tipologia}`)).size, c.length);
  assert.ok(c.some((x) => x.quanti > 50));
  assert.ok(c.every((x) => x.tipo === 'vit' || !datiVeri().mappaDen.get(x.id).larga));
});

test('mai assaggiati: l’uva principale conta solo se è del colore della bottiglia', () => {
  const nerello = { tipo: 'vit', id: 'nerello-mascalese', tipologia: 'rosso' };
  const etna = (tipologia) => ({ ...voce('Etna', 'adoro', '14333', { tipologia, den: 'etna' }), den: { id: 'etna', vitignoPrincipale: 'nerello-mascalese' } });
  assert.deepEqual(['bianco', 'rosso', 'rosato'].map((t) => maiAssaggiati([nerello], [etna(t)]).length), [1, 0, 0]);
});

// ── I casi ovvi, sui dati veri ──
const bottiglia = (nome, den, vit, tipologia) => vino(nome, { den, vit, tipologia });
function livello(voci, v) {
  const [mia] = vociDi('b', [assaggio(v.id, 'b', 'adoro')], [v], datiVeri()); // per il profilo della sua scheda
  return perTe(mia.profilo, v, voci).livello;
}
const BAROLO = bottiglia('Barolo', 'barolo', 'nebbiolo', 'rosso');
const SAGRANTINO = bottiglia('Montefalco Sagrantino', 'montefalco-sagrantino', 'sagrantino', 'rosso');
const TAURASI = bottiglia('Taurasi', 'taurasi', 'aglianico', 'rosso');
const BARDOLINO = bottiglia('Bardolino', 'bardolino', 'corvina', 'rosso');
const VERDICCHIO = bottiglia('Verdicchio', 'verdicchio-dei-castelli-di-jesi', 'verdicchio', 'bianco');

test('casi ovvi: rossi leggeri e rossi potenti', () => {
  const [leggeri, potenti] = [persona(PERSONE.leggeri), persona(PERSONE.potenti)];
  for (const v of [BAROLO, SAGRANTINO, TAURASI]) assert.equal(livello(leggeri, v), 'lontano', v.nome);
  assert.equal(livello(leggeri, BARDOLINO), 'vicino');
  assert.deepEqual([BAROLO, TAURASI, BARDOLINO].map((v) => livello(potenti, v)), ['vicino', 'vicino', 'lontano']);
  assert.notEqual(livello(potenti, SAGRANTINO), 'lontano');
});

test('casi ovvi: bianchi freschi e bianchi morbidi', () => {
  const [freschi, morbidi] = [persona(PERSONE.freschi), persona(PERSONE.morbidi)];
  const di = (id, voci) => perTeNovita(candidati(datiVeri()).find((c) => c.tipo === 'vit' && c.id === id), voci).livello;
  assert.equal(livello(freschi, VERDICCHIO), 'vicino');
  assert.notEqual(livello(morbidi, VERDICCHIO), 'vicino');
  assert.deepEqual([di('garganega', freschi), di('timorasso', freschi)], ['vicino', 'lontano']);
  assert.deepEqual([di('zibibbo', morbidi), di('catarratto', morbidi)], ['vicino', 'lontano']);
});

test('per chi ha un gusto netto «vicino» non è quasi tutto né quasi niente, e «lontano» c’è sempre', () => {
  for (const [chi, assaggi] of Object.entries(PERSONE)) {
    const voci = persona(assaggi);
    const livelli = candidati(datiVeri()).filter((c) => c.tipologia === voci[0].tipologia).map((c) => perTeNovita(c, voci).livello);
    const parte = (l) => livelli.filter((x) => x === l).length / livelli.length;
    // Fino a 0,55: quasi tutti i bianchi italiani sono freschi e secchi, e chi li ama ne trova molti. Una soglia più stretta toglie troppo agli altri.
    assert.ok(parte('vicino') >= 0.25 && parte('vicino') <= 0.55, `${chi}: vicino ${parte('vicino')}`);
    assert.ok(parte('lontano') > 0.05 && parte('da-provare') > 0.05, chi);
  }
});

const ALTRI = {
  spumanti: { 'den:verdicchio-dei-castelli-di-jesi:spumante': 'adoro', 'den:tullum:spumante': 'mi-piace', 'den:vernaccia-di-serrapetrona:spumante': 'no', 'den:controguerra:spumante': 'mi-piace', 'vit:glera': 'mi-piace' },
  rosati: { 'den:cerasuolo-d-abruzzo:rosato': 'adoro', 'den:conero:rosato': 'mi-piace', 'den:pergola:rosato': 'no', 'den:controguerra:rosato': 'mi-piace', 'vit:nebbiolo': 'no' },
  dolci: { 'den:verdicchio-di-matelica:dolce': 'adoro', 'den:lacrima-di-morro-d-alba:dolce': 'mi-piace', 'den:controguerra:dolce': 'cosi-cosi', 'den:terre-di-offida:dolce': 'mi-piace', 'vit:lambrusco': 'adoro' },
};
test('ogni perché, su tutti i vini veri, è una frase intera', () => {
  const tutti = candidati(datiVeri());
  for (const assaggi of [...Object.values(PERSONE), ALTRI.spumanti, ALTRI.rosati, ALTRI.dolci, MISTI, APPENA_DOLCE]) {
    for (const nonSo of [false, true]) {
      const voci = persona(assaggi, { nonSo });
      for (const c of tutti.filter((x) => x.tipologia === voci[0].tipologia)) {
        const senzaNomi = perTeNovita(c, voci).perche.replace(/«[^»]+»/g, 'X');
        assert.match(senzaNomi, /^\p{Lu}.*\p{Ll}\.$/u, senzaNomi);
        assert.doesNotMatch(senzaNomi, /undefined|null|NaN| {2}| [,.]|\.\.|'/, senzaNomi);
      }
    }
  }
});
