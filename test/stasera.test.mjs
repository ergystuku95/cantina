import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidati, profiloCerto, vociDi } from '../js/gusto.js';
import { modelloVino } from '../js/modello-scheda.js';
import { proposteStasera } from '../js/stasera.js';
import { CIBI, SPESE, TIPOLOGIE } from '../js/vocabolario.js';
import { assaggio, datiVeri, persona, PERSONE, profilo, vino, voce } from './aiuti-gusto.mjs';

// Ad Anna (io) e a Dora piacciono i rossi 13233: cinque assaggi a testa, tre rossi.
const altri = (chi) => [voce(`Bianco 1 ${chi}`, 'mi-piace', '14-33', { tipologia: 'bianco' }), voce(`Bianco 2 ${chi}`, 'no', '13-44', { tipologia: 'bianco' })];
const ANNA = [voce('Rosso Conero', 'adoro', '13233', { prezzo: 8.9 }), voce('Solo Anna', 'adoro', '13233', { prezzo: 7 }), voce('Forte', 'no', '14544'), ...altri('a')];
const DORA = [voce('Rosso Conero', 'mi-piace', '13233'), voce('Solo Dora', 'adoro', '13233'), voce('Forte', 'no', '14544'), ...altri('b')];
const candidato = (id, cifre, { tipologia = 'rosso', quanti = 0, tipo = 'den', ...altro } = {}) => (
  { tipo, id, nome: id, tipologia, profilo: profilo(cifre, tipologia, altro), quanti, den: tipo === 'den' ? { id } : null, vit: tipo === 'vit' ? { id } : null });

/** Il contesto della vista. `inCasa`: { nome: [cifre, altro] }. */
function contesto({ inCasa = {}, vociIo = ANNA, vociAltro = DORA, candidati: c = [], ...altro } = {}) {
  const profili = new Map([...vociIo, ...vociAltro].map((v) => [v.vino.id, v.profilo]));
  const vini = Object.entries(inCasa).map(([nome, [p, campi]]) => {
    const v = vino(nome, { inCasa: 1, ...campi });
    profili.set(v.id, typeof p === 'string' ? profilo(p) : p);
    return v;
  });
  return { vini, vociIo, vociAltro, candidati: c, profiloDi: (v) => profili.get(v.id), ...altro };
}
const IO = { perChi: 'io', tipologia: 'rosso', cibo: 'pizza', spesa: 'fino-10' };
const INSIEME = { ...IO, perChi: 'insieme' };
const nome = (p) => p?.voce.nome ?? null;
const tre = (p) => [nome(p.inCasa), nome(p.sicuro), nome(p.esplora)];
const VUOTO = { inCasa: null, sicuro: null, esplora: null };

// ── In casa ──
test('in casa: c’è, è della tipologia giusta e va bene col cibo; vince il più vicino ai gusti', () => {
  const ctx = contesto({ inCasa: {
    'Meno vicino': ['13344'], 'Va bene': ['13233'], Finito: ['13233', { inCasa: 0 }],
    'Con la carne': [profilo('13233', 'rosso', { abbinamenti: ['carne-rossa'] })], Bianco: [profilo('13-33', 'bianco')],
  } });
  assert.equal(nome(proposteStasera(IO, ctx).inCasa), 'Va bene');
  assert.equal(nome(proposteStasera({ ...IO, cibo: 'carne-rossa' }, ctx).inCasa), 'Con la carne');
  assert.equal(nome(proposteStasera({ ...IO, tipologia: 'bianco' }, ctx).inCasa), 'Bianco');
  assert.equal(proposteStasera({ ...IO, cibo: 'pesce' }, ctx).inCasa, null);
  assert.equal(nome(proposteStasera({ ...IO, tipologia: null, cibo: 'niente', spesa: 'oltre-20' }, ctx).inCasa), 'Con la carne', 'la spesa non conta: è già pagato; alla pari, per nome');
});

test('in casa: senza abbinamenti conosciuti solo se non si mangia niente', () => {
  const ctx = contesto({ inCasa: { Mistero: [{ stato: 'in-arrivo' }, { tipologia: 'rosso' }] } });
  assert.equal(proposteStasera(IO, ctx).inCasa, null);
  const { inCasa } = proposteStasera({ ...IO, cibo: 'niente' }, ctx);
  assert.deepEqual([nome(inCasa), inCasa.perche, inCasa.giudizi.io.livello], ['Mistero', 'La scheda di questo vino non c’è ancora: non so dire se ti piacerà.', 'sconosciuto']);
  assert.equal(proposteStasera({ ...IO, cibo: 'niente', tipologia: 'bianco' }, ctx).inCasa, null);
});

test('in casa: una tipologia indovinata non passa nessun filtro', () => {
  const dati = datiVeri();
  const monte = { ...dati.perCodice.get('8021230038016'), id: 'v1', inCasa: 1, prezzo: null };
  const con = (scelte, vociIo = []) => proposteStasera({ ...IO, ...scelte }, { vini: [monte], vociIo, vociAltro: [], candidati: [], profiloDi: (v) => profiloCerto(modelloVino(v, dati)) }).inCasa;
  for (const tipologia of TIPOLOGIE) for (const { id: cibo } of CIBI) assert.equal(con({ tipologia, cibo }), null, `${tipologia} ${cibo}`);
  for (const { id: cibo } of CIBI.filter((c) => c.id !== 'niente')) assert.equal(con({ tipologia: null, cibo }), null, cibo);
  const libera = con({ tipologia: null, cibo: 'niente' }, persona(PERSONE.freschi));
  assert.deepEqual([nome(libera), libera.perche, libera.prezzo], ["Monte pulciano d'Abruzzo", 'Non so se è un rosso, un bianco o altro, quindi non so dire se ti piacerà.', null]);
});

test('mai un vino lontano o bocciato; un "così così" solo se non c’è altro', () => {
  const vociIo = [...ANNA, voce('Boh', 'cosi-cosi', '13233'), voce('Brutto', 'no', '13233')];
  const inCasa = { Lontano: ['15555'], Brutto: ['13233'], Boh: ['13233'] };
  assert.equal(nome(proposteStasera(IO, contesto({ vociIo, inCasa })).inCasa), 'Boh');
  assert.equal(proposteStasera(IO, contesto({ vociIo, inCasa: { Lontano: ['15555'], Brutto: ['13233'] } })).inCasa, null);
  assert.equal(nome(proposteStasera({ ...IO, cibo: 'niente' }, contesto({ vociIo, inCasa: { ...inCasa, Mistero: [{ stato: 'in-arrivo' }, { tipologia: 'rosso' }] } })).inCasa), 'Mistero');
  const { inCasa: p } = proposteStasera(IO, contesto({ vociIo, inCasa }));
  assert.equal(p.perche, 'Va bene con la pizza. L’hai già assaggiato: ti è sembrato così così.');
});

test('insieme: conta il giudizio peggiore dei due, e il "no" di uno vale per tutti e due', () => {
  const inCasa = { 'Solo Anna': ['13233'], Forte: ['14544'], 'Per tutti': ['13333'] };
  const dora = [...DORA, voce('Solo Anna', 'no', '13233')];
  assert.equal(nome(proposteStasera(IO, contesto({ inCasa })).inCasa), 'Solo Anna');
  assert.equal(nome(proposteStasera(INSIEME, contesto({ inCasa, vociAltro: dora })).inCasa), 'Per tutti');
});

// ── Un vino sicuro ──
test('sicuro: l’ultimo voto buono mio, o di tutti e due; mai lo stesso di "in casa"', () => {
  assert.equal(nome(proposteStasera(IO, contesto()).sicuro), 'Rosso Conero');
  const anna = ANNA.map((v) => (v.vino.nome === 'Rosso Conero' ? { ...v, assaggio: { voto: 'mi-piace' } } : v));
  assert.equal(nome(proposteStasera(IO, contesto({ vociIo: anna })).sicuro), 'Solo Anna', 'prima quello che adora');
  assert.equal(nome(proposteStasera(INSIEME, contesto({ vociIo: anna })).sicuro), 'Rosso Conero');
  assert.deepEqual(tre(proposteStasera(IO, contesto({ inCasa: { 'Rosso Conero': ['13233'] } }))), ['Rosso Conero', 'Solo Anna', null]);
  assert.deepEqual(tre(proposteStasera(INSIEME, contesto({ inCasa: { 'Rosso Conero': ['13233'] } }))), ['Rosso Conero', null, null]);
});

test('sicuro: gli stessi filtri, più la spesa', () => {
  const con = (scelte) => nome(proposteStasera({ ...IO, ...scelte }, contesto()).sicuro);
  assert.equal(con({ cibo: 'pesce' }), null);
  assert.equal(con({ tipologia: 'bianco' }), 'Bianco 1 a');
  assert.equal(con({ tipologia: 'rosato' }), null);
  assert.equal(con({ spesa: '10-20' }), null, 'li ha pagati 8,90 e 7 €: la fascia della scheda non conta più');
});

// ── La spesa ──
test('spesa: il prezzo pagato con gli estremi; la fascia se si sovrappone davvero', () => {
  const con = (prezzo, fasce, spesa) => {
    const p = profilo('13233', 'rosso', { prezzo: fasce });
    const voci = [{ ...voce('X', 'adoro', '13233', { prezzo }), profilo: p }, ...ANNA.slice(2)];
    const s = proposteStasera({ ...IO, spesa }, contesto({ vociIo: voci })).sicuro;
    return s && [s.prezzo, s.dove];
  };
  const fasce = { supermercato: [8, 12], enoteca: [12, 25] };
  assert.deepEqual([con(10, fasce, 'fino-10'), con(10, fasce, '10-20'), con(20, null, 'oltre-20')], [[10, null], [10, null], [20, null]]);
  assert.equal(con(0, fasce, '10-20'), null, 'un regalo è costato zero, non "non si sa"');
  assert.deepEqual([con(null, fasce, 'fino-10'), con(null, fasce, '10-20'), con(null, fasce, 'oltre-20')], [[[8, 12], 'supermercato'], [[8, 12], 'supermercato'], [[12, 25], 'enoteca']]);
  assert.equal(con(null, { supermercato: [10, 15], enoteca: [12, 25] }, 'fino-10'), null, 'si toccano solo in un punto');
  assert.deepEqual(con(null, { supermercato: [10, 10], enoteca: null }, 'fino-10'), [[10, 10], 'supermercato']);
  assert.equal(con(null, undefined, 'fino-10'), null, 'senza prezzo non si promette niente');
});

// ── Uno da esplorare ──
test('esplora: mai assaggiato, vicino ai gusti, nella spesa; quasi pari vince quello che si trova', () => {
  const c = [candidato('Lontano', '15555', { quanti: 99 }), candidato('Meno vicino', '13344', { quanti: 50 }), candidato('Raro', '13233'), candidato('Comune', '13233', { quanti: 9 }),
    candidato('Caro', '13233', { quanti: 30, prezzo: { supermercato: [12, 25], enoteca: [20, 40] } }), candidato('Bianco', '14-33', { tipologia: 'bianco' })];
  const con = (scelte, elenco = c) => proposteStasera({ ...IO, ...scelte }, contesto({ candidati: elenco })).esplora;
  assert.equal(nome(con({})), 'Comune');
  assert.deepEqual([con({}).prezzo, con({}).dove, con({}).giudizi.altro], [[4, 8], 'supermercato', null]);
  assert.deepEqual([nome(con({ spesa: '10-20' })), con({ spesa: 'oltre-20' }).dove], ['Caro', 'supermercato'], 'a 12 € al supermercato ci sta, e si trova di più');
  assert.equal(con({}, [c[4]]), null, 'costa da 12 a 25');
  assert.equal(con({}, [c[0]]), null);
  assert.equal(nome(con({ tipologia: 'bianco' })), 'Bianco', 'due bianchi assaggiati: non si sa ancora, ma si può provare');
});

test('esplora: niente di già assaggiato, da me o da uno dei due, né la stessa cosa proposta in casa', () => {
  const c = [candidato('conero', '13233', { quanti: 9 }), candidato('dorica', '13233', { quanti: 5 }), candidato('nuova', '13233')];
  const vociIo = [voce('Mio', 'mi-piace', '13233', { den: 'conero' }), ...ANNA];
  const vociAltro = [voce('Suo', 'mi-piace', '13233', { den: 'dorica' }), ...DORA];
  assert.equal(nome(proposteStasera(IO, contesto({ vociIo, vociAltro, candidati: c })).esplora), 'dorica');
  assert.equal(nome(proposteStasera(INSIEME, contesto({ vociIo, vociAltro, candidati: c })).esplora), 'nuova');
  assert.equal(nome(proposteStasera(IO, contesto({ candidati: c, inCasa: { 'Un Conero': ['13233', { den: 'conero' }] } })).esplora), 'dorica');
});

// ── Dal primo giorno ──
test('dal primo giorno: senza voti risponde per cibo e spesa, e lo dice; il sicuro no', () => {
  const c = [candidato('Raro', '13233'), candidato('Comune', '14544', { quanti: 50 })];
  const ctx = contesto({ vociIo: [], vociAltro: [], candidati: c, inCasa: { 'Una bottiglia': ['13233'] } });
  const p = proposteStasera(IO, ctx);
  assert.deepEqual(tre(p), ['Una bottiglia', null, 'Comune']);
  assert.equal(p.inCasa.perche, 'Va bene con la pizza. Ancora pochi assaggi per dire se ti piacerà.');
  assert.equal(p.esplora.perche, p.inCasa.perche);
  assert.equal(proposteStasera(INSIEME, ctx).esplora.perche, 'Va bene con la pizza. Ancora pochi assaggi per dire se vi piacerà.');
  assert.deepEqual(proposteStasera(IO, { vini: [], vociIo: [], vociAltro: [], candidati: [], profiloDi: () => ({ stato: 'sconosciuto' }) }), VUOTO);
});

test('esplora: nemmeno una denominazione fatta con l’uva della bottiglia già proposta', () => {
  const c = [{ ...candidato('abruzzo', '13233', { quanti: 80 }), vit: { id: 'montepulciano' } }, { ...candidato('cerasuolo', '14233', { tipologia: 'rosato', quanti: 50 }), vit: { id: 'montepulciano' } }, candidato('altra', '13233')];
  const con = (altro, scelte = IO) => nome(proposteStasera(scelte, contesto({ candidati: c, inCasa: { Bottiglia: ['13233', altro] } })).esplora);
  assert.equal(con({ vit: 'montepulciano' }), 'altra');
  assert.equal(con({ den: 'abruzzo' }), 'altra');
  assert.equal(con({}), 'abruzzo');
  assert.equal(con({ vit: 'montepulciano' }, { ...IO, tipologia: 'rosato' }), 'cerasuolo', 'di quell’uva, ma un altro vino: in casa non c’è niente di rosato');
});

test('insieme, se di uno solo si sa il gusto, si sceglie col suo', () => {
  const c = [candidato('Comune', '13344', { quanti: 50 }), candidato('Vicino', '13233', { quanti: 1 })];
  const inCasa = { 'A da provare': ['13344'], 'B vicino': ['13233'] };
  for (const ctx of [contesto({ candidati: c, inCasa, vociAltro: [] }), contesto({ candidati: c, inCasa, vociIo: [] })]) {
    assert.deepEqual(tre(proposteStasera(INSIEME, ctx)), ['B vicino', null, 'Vicino']);
  }
});

// ── Il perché ──
test('il perché per me: il cibo, poi il gusto', () => {
  const p = proposteStasera(IO, contesto({ inCasa: { Nuovo: ['13233'] }, candidati: [candidato('Diverso', '13344')] }));
  assert.equal(p.inCasa.perche, 'Va bene con la pizza. Rosso di corpo medio e poco tannico, come «Rosso Conero», che hai adorato.');
  assert.equal(p.sicuro.perche, 'Va bene con la pizza. L’hai già assaggiato e lo hai adorato.');
  assert.equal(p.esplora.perche, 'Va bene con la pizza. Più tannico e più corposo dei rossi che ti piacciono.');
  assert.equal(proposteStasera({ ...IO, cibo: 'niente' }, contesto()).sicuro.perche, 'L’hai già assaggiato e lo hai adorato.');
  const aperitivo = contesto({ inCasa: { Nuovo: [profilo('13233', 'rosso', { abbinamenti: ['aperitivo'] })] } });
  assert.match(proposteStasera({ ...IO, cibo: 'aperitivo' }, aperitivo).inCasa.perche, /^Va bene per l’aperitivo\. /);
});

test('il perché insieme: al plurale, e cita solo quello che è piaciuto a tutti e due', () => {
  const { inCasa, sicuro, esplora } = proposteStasera(INSIEME, contesto({ inCasa: { Nuovo: ['13233'] }, candidati: [candidato('Z', '13233')], nomeAltro: 'Dora' }));
  assert.equal(inCasa.perche, 'Va bene con la pizza. Rosso di corpo medio e poco tannico, come «Rosso Conero», che vi è piaciuto.');
  assert.equal(esplora.perche, inCasa.perche);
  assert.equal(sicuro.perche, 'Va bene con la pizza. Piace a tutti e due.');
  assert.deepEqual([inCasa.giudizi.io.livello, inCasa.giudizi.altro.livello], ['vicino', 'vicino']);
});

test('il perché insieme quando i due non sono d’accordo, col nome o senza', () => {
  const con = (inCasa, { vociIo = ANNA, vociAltro = DORA, nomeAltro = 'Dora' } = {}) => proposteStasera({ ...INSIEME, cibo: 'niente' }, contesto({ inCasa, vociIo, vociAltro, nomeAltro })).inCasa?.perche;
  const senzaComuni = DORA.map((v) => (v.vino.nome === 'Rosso Conero' ? { ...v, vino: vino('Altro Conero') } : v));
  const pieni = [voce('P1', 'adoro', '13344'), voce('P2', 'adoro', '13344'), voce('P3', 'mi-piace', '13344'), ...altri('b')];
  assert.equal(con({ Nuovo: ['13233'] }, { vociAltro: senzaComuni }), 'È vicino ai gusti di tutti e due.');
  assert.equal(con({ Nuovo: ['13344'] }, { vociAltro: pieni }), 'Per te è da provare, ed è vicino ai gusti di Dora.');
  assert.equal(con({ Nuovo: ['13233'] }, { vociAltro: pieni }), 'È vicino ai tuoi gusti, e per Dora è da provare.');
  assert.equal(con({ Nuovo: ['13233'] }, { vociAltro: pieni, nomeAltro: null }), 'È vicino ai tuoi gusti, e per l’altra persona è da provare.');
  assert.equal(con({ 'Solo Anna': ['13233'] }), 'Tu lo adori, ed è vicino ai gusti di Dora.');
  assert.equal(con({ 'Solo Dora': ['13233'] }, { nomeAltro: null }), 'È vicino ai tuoi gusti, e l’altra persona lo adora.');
  assert.equal(con({ Nuovo: ['13233'] }, { vociAltro: [] }), 'È vicino ai tuoi gusti. Ancora pochi assaggi per dire se piacerà a Dora.');
  assert.equal(con({ Nuovo: ['13233'] }, { vociIo: [], nomeAltro: 'Anna' }), 'È vicino ai gusti di Anna. Ancora pochi assaggi per dire se ti piacerà.');
  assert.equal(con({ Nuovo: ['13233'] }, { vociAltro: [], nomeAltro: 'Anna' }), 'È vicino ai tuoi gusti. Ancora pochi assaggi per dire se piacerà ad Anna.');
  assert.equal(con({ X: ['13233'] }, { vociIo: [...ANNA, voce('X', 'mi-piace', '13233')], vociAltro: [...DORA, voce('X', 'cosi-cosi', '13233')] }), 'A te piace, ma a Dora è sembrato così così.');
  assert.equal(con({ X: ['13233'] }, { vociIo: [...ANNA, voce('X', 'adoro', '13233')], vociAltro: [...DORA, voce('X', 'adoro', '13233')] }), 'Lo adorate tutti e due.');
  assert.equal(con({ X: ['13233'] }, { vociIo: [...ANNA, voce('X', 'cosi-cosi', '13233')], vociAltro: [...DORA, voce('X', 'cosi-cosi', '13233')] }), 'A tutti e due è sembrato così così.');
});

test('una denominazione tolta a mano e un nome con l’apostrofo non cambiano niente', () => {
  const tolta = { id: null, manuale: true };
  const inCasa = { "L'Aura d'Offida": ['13233'] };
  const c = [candidato('Zona', '13233'), candidato('uva', '13233', { tipo: 'vit' })];
  const vociIo = ANNA.map((v) => ({ ...v, vino: { ...v.vino, den: tolta, vit: tolta } }));
  const ctx = contesto({ vociIo, inCasa, candidati: c, nomeAltro: "Dell'Anna" });
  ctx.vini[0].den = tolta;
  assert.deepEqual(tre(proposteStasera(IO, ctx)), ["L'Aura d'Offida", 'Rosso Conero', 'uva']);
  assert.match(proposteStasera(INSIEME, { ...ctx, vociAltro: [] }).inCasa.perche, /se piacerà a Dell'Anna\.$/);
});

// ── Sui dati veri ──
test('con i vini veri: tre proposte diverse, sempre le stesse, mai una lontana, e ogni perché è una frase intera', () => {
  const dati = datiVeri();
  const vini = [['Pecorino', 'offida', 'pecorino', 'bianco'], ['Rosso Piceno Superiore', 'rosso-piceno', 'montepulciano', 'rosso'], ['Barolo', 'barolo', 'nebbiolo', 'rosso']]
    .map(([n, den, vit, tipologia]) => vino(n, { den, vit, tipologia, inCasa: 1 }));
  const [vociIo, vociAltro] = [persona({ ...PERSONE.leggeri, ...PERSONE.freschi }), persona({ ...PERSONE.potenti, ...PERSONE.morbidi, 'vit:barbera': 'mi-piace' }, { uid: 'b' })];
  const ctx = { vini, vociIo, vociAltro, candidati: candidati(dati), profiloDi: (v) => profiloCerto(modelloVino(v, dati)), nomeAltro: 'Dora' };
  let quante = 0;
  for (const perChi of ['io', 'insieme']) for (const tipologia of [null, ...TIPOLOGIE]) for (const { id: cibo } of CIBI) for (const spesa of Object.keys(SPESE)) {
    const p = proposteStasera({ perChi, tipologia, cibo, spesa }, ctx);
    assert.deepEqual(proposteStasera({ perChi, tipologia, cibo, spesa }, { ...ctx, vini: [...vini].reverse(), candidati: [...ctx.candidati].reverse() }), p);
    for (const x of Object.values(p).filter(Boolean)) {
      quante++;
      assert.ok([x.giudizi.io, x.giudizi.altro].every((g) => g?.livello !== 'lontano'));
      assert.match(x.perche.replace(/«[^»]+»/g, 'X'), /^\p{Lu}[^«]*\p{Ll}\.$/u);
      assert.doesNotMatch(x.perche, /undefined|null|NaN| {2}| [,.]|\.\./);
    }
    assert.equal(new Set(Object.values(p).filter(Boolean).map((x) => `${x.voce.tipo} ${x.voce.id}`)).size, Object.values(p).filter(Boolean).length);
  }
  assert.ok(quante > 100);
});

test('le voci di una casa vera bastano: un assaggio appena fatto cambia la risposta', () => {
  const dati = datiVeri();
  const vini = [vino('Bottiglia', { vit: 'sangiovese', tipologia: 'rosso', inCasa: 2, id: 'v1' })];
  const con = (assaggi) => proposteStasera({ ...IO, cibo: 'niente' }, { vini, vociIo: vociDi('a', assaggi, vini, dati), vociAltro: [], candidati: [], profiloDi: (v) => profiloCerto(modelloVino(v, dati)) });
  assert.equal(con([]).inCasa.giudizi.io.livello, 'pochi');
  assert.equal(con([assaggio('v1', 'a', 'adoro')]).inCasa.perche, 'L’hai già assaggiato e lo hai adorato.');
  assert.deepEqual(con([assaggio('v1', 'a', 'adoro'), assaggio('v1', 'a', 'no', { data: '2026-12-10' })]), VUOTO);
});
