// Le frasi su quanti assaggi mancano, contro la soglia vera: si legge quello che dicono e si provano tutti gli assaggi che lo rispettano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOGLIE } from '../js/gusto.js';
import { mancanoATe, mancanoAVoi } from '../js/mancano.js';
import { TIPOLOGIE } from '../js/vocabolario.js';

/** Le voci di chi ha assaggiato tanti vini per tipologia; il sesto numero sono quelli di cui non si sa il tipo. [2, 1] → due rossi e un bianco. */
const voci = (conti) => conti.flatMap((n, i) => Array(n).fill({ tipologia: TIPOLOGIE[i] ?? null }));
const somma = (n) => n.reduce((a, b) => a + b, 0);

// ── La soglia vera ── Cinque assaggi e tre della stessa tipologia: per ognuno, le tipologie di cui si può parlare, in un numero (un bit l'una).
const pronte = (conti) => (somma(conti) < SOGLIE.minimoTotale ? 0 : TIPOLOGIE.reduce((m, _, i) => (conti[i] >= SOGLIE.minimoTipologia ? m | (1 << i) : m), 0));
const piu = (conti, altri) => conti.map((n, i) => n + altri[i]);
const MODI = [[[0, 0, 0, 0, 0, 0]]]; // MODI[k]: tutti i modi di fare altri k assaggi
for (let k = 1; k <= 5; k++) MODI.push([...new Set(MODI[k - 1].flatMap((m) => m.map((_, i) => String(m.map((n, j) => n + (i === j))))))].map((m) => m.split(',').map(Number)));
/** Per una persona, `dopo[k]`: cosa diventa pronto coi modi di fare altri k assaggi: { tutti: un numero per modo, puo: almeno in un modo, conTutti: [se sono tutti di quella tipologia] }. */
const dopo = (conti) => MODI.map((modi, k) => {
  const tutti = modi.map((m) => pronte(piu(conti, m)));
  return { tutti: [...new Set(tutti)], puo: tutti.reduce((a, b) => a | b, 0), conTutti: TIPOLOGIE.map((_, i) => pronte(conti.map((n, j) => n + (i === j ? k : 0)))) };
});

const PLURALE = { rosso: 'rossi', bianco: 'bianchi', rosato: 'rosati', spumante: 'spumanti', dolce: 'vini dolci' };
const tipoDi = (parola) => TIPOLOGIE.findIndex((t) => parola.includes(PLURALE[t]) || parola.endsWith(t));

const NUMERI = [0, 1, 2, 3, 4, 5, 6];
const TUTTI = NUMERI.flatMap((a) => NUMERI.flatMap((b) => NUMERI.flatMap((c) => NUMERI.flatMap((d) => NUMERI.flatMap((e) => [0, 1, 4].map((boh) => [a, b, c, d, e, boh]))))));

test('a te: da 0 a 6 assaggi per tipo la frase è vera, e con uno in meno non basta', () => {
  const viste = new Set();
  for (const conti of TUTTI) {
    const frase = mancanoATe(voci(conti));
    const caso = `${conti}: ${frase}`;
    if (pronte(conti)) { assert.equal(frase, null, caso); continue; }
    const [, n, resto] = frase.match(/^Serv(?:e|ono) ancora (\d) assaggi?o?(.*)\.$/);
    const k = Number(n);
    const poi = dopo(conti);
    assert.equal(poi[k - 1].puo, 0, `con uno in meno no: ${caso}`);
    assert.notEqual(poi[k].puo, 0, `con quelli sì: ${caso}`);
    if (!resto) assert.ok(poi[k].tutti.every(Boolean), `vanno bene tutti: ${caso}`);
    else {
      assert.ok(poi[k].tutti.includes(0), `qualcuno non andrebbe bene: ${caso}`);
      const tipo = resto.match(/^(?:, almeno (\d))? di (.+)$/);
      if (tipo) {
        const [t, almeno] = [tipoDi(tipo[2]), Number(tipo[1] ?? k)];
        assert.equal(poi[k].puo, 1 << t, `è l'unico tipo che basta: ${caso}`);
        for (const m of MODI[k]) assert.equal(pronte(piu(conti, m)) !== 0, m[t] >= almeno, `${m} dopo ${caso}`);
      } else {
        assert.equal(resto, ', e in tutto almeno 3 dello stesso tipo', caso);
        assert.notEqual(poi[k].puo & (poi[k].puo - 1), 0, `i tipi possibili sono più di uno: ${caso}`);
      }
    }
    viste.add(frase.replace(/ di (vini )?\S+( dolci)?\.$/, ' di X.'));
  }
  assert.ok(viste.size > 5, [...viste].join(' | '));
});

test('a voi: da 0 a 6 assaggi a testa per tipo la frase è vera, e con uno in meno non basta', () => {
  // Contano solo le soglie: due persone con gli stessi conti fino a 3 per tipo e a 5 in tutto leggono la stessa cosa. E i tipi valgono uguale,
  // quindi per la prima bastano i conti in ordine.
  const diversi = new Map();
  for (const conti of TUTTI) diversi.set(`${conti.slice(0, 5).map((n) => Math.min(n, 3))} ${Math.min(somma(conti), 5)}`, conti);
  const persone = [...diversi.values()].map((conti) => ({ conti, voci: voci(conti), poi: dopo(conti) }));
  const prime = persone.filter(({ conti }) => conti.slice(1, 5).every((n, i) => Math.min(conti[i], 3) >= Math.min(n, 3)));
  const quali = { tutti: 0, qualcuno: 0, tipo: 0, stesso: 0 };
  for (const io of prime) for (const lei of persone) {
    const x = mancanoAVoi(io.voci, lei.voci, 'Dora');
    const caso = `${io.conti} | ${lei.conti}: ${x?.testo} ${x?.nota}`;
    const basta = (a, b) => (io.poi[a].puo & lei.poi[b].puo) !== 0;
    if (basta(0, 0)) { assert.equal(x, null, caso); continue; }
    const m = x.testo.match(/^Vi manca(?:no)? ancora (\d+) assaggi?o?(?:: (\d) tuoi? e (\d) di Dora|, (?:tutti )?(tuoi?|di Dora))?\.$/);
    assert.ok(m, caso);
    const n = Number(m[1]);
    const divisi = (k) => NUMERI.filter((a) => a <= 5 && k - a >= 0 && k - a <= 5).map((a) => [a, k - a]);
    assert.ok(!divisi(n - 1).some(([a, b]) => basta(a, b)), `con uno in meno no: ${caso}`);
    const vie = divisi(n).filter(([a, b]) => basta(a, b));
    const detta = m[2] ? [Number(m[2]), Number(m[3])] : m[4] ? (m[4] === 'di Dora' ? [0, n] : [n, 0]) : null;
    if (detta) { assert.equal(somma(detta), n, caso); assert.deepEqual(vie, [detta], `divisi così e solo così: ${caso}`); } else assert.ok(vie.length > 1, `si possono dividere in più modi: ${caso}`);
    quali[detta ? 'tutti' : 'qualcuno']++;
    const [a, b] = vie[0];
    const tipi = vie.reduce((s, [p, q]) => s | (io.poi[p].puo & lei.poi[q].puo), 0);
    const tuttiBuoni = io.poi[a].tutti.every((p) => lei.poi[b].tutti.every((q) => p & q));
    if (!x.nota) { assert.ok(detta && tuttiBuoni, `va bene qualsiasi vino: ${caso}`); continue; }
    assert.ok(!tuttiBuoni, `il tipo conta: ${caso}`);
    const tipo = x.nota.match(/^Se (?:è uno? (.+), basta quello|sono (.+), bastano questi)\.$/);
    if (tipo) {
      const t = tipoDi(tipo[1] ?? tipo[2]);
      assert.equal(tipi, 1 << t, `è l'unico tipo che basta: ${caso}`);
      assert.ok(io.poi[a].conTutti[t] & lei.poi[b].conTutti[t], `se sono tutti così bastano: ${caso}`);
      quali.tipo++;
    } else {
      assert.equal(x.nota, 'In tutto ne servono 5 a testa, e almeno 3 dello stesso tipo per tutti e due.', caso); // è la soglia, parola per parola
      assert.notEqual(tipi & (tipi - 1), 0, `i tipi possibili sono più di uno: ${caso}`);
      quali.stesso++;
    }
  }
  assert.ok(Object.values(quali).every((n) => n > 50), JSON.stringify(quali));
});

test('gli esempi che si incontrano davvero', () => {
  assert.equal(mancanoATe(voci([0, 0, 0, 0, 0, 1])), 'Servono ancora 4 assaggi, e in tutto almeno 3 dello stesso tipo.', 'tre bianchi andrebbero bene');
  assert.equal(mancanoATe(voci([2, 2])), 'Serve ancora 1 assaggio, e in tutto almeno 3 dello stesso tipo.');
  assert.equal(mancanoATe(voci([2, 1, 1])), 'Serve ancora 1 assaggio di un rosso.');
  assert.equal(mancanoATe(voci([3])), 'Servono ancora 2 assaggi.');
  const a = (...x) => { const r = mancanoAVoi(...x); return `${r.testo} ${r.nota ?? ''}`.trim(); };
  assert.equal(a(voci([4]), voci([4]), 'Dora'), 'Vi mancano ancora 2 assaggi: 1 tuo e 1 di Dora.', 'due bianchi bastano');
  assert.equal(a(voci([5]), voci([0, 5]), 'Dora'), 'Vi mancano ancora 3 assaggi. In tutto ne servono 5 a testa, e almeno 3 dello stesso tipo per tutti e due.', 'o tre bianchi tuoi, o tre rossi suoi');
  assert.equal(a(voci([5]), voci([1, 0, 0, 0, 0, 1]), 'Dora'), 'Vi mancano ancora 3 assaggi, tutti di Dora. Se sono rossi, bastano questi.');
  assert.equal(a(voci([0, 0, 0, 5]), voci([1, 1, 0, 2]), null), 'Vi manca ancora 1 assaggio, dell’altra persona. Se è uno spumante, basta quello.');
  assert.equal(mancanoAVoi(voci([3, 2]), voci([5]), 'Dora'), null);
});
