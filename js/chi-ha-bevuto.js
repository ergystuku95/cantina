// "Chi l'ha bevuto": la media dei voti di X-Wines per una bottiglia, solo quando si sa di che vino si parla. Pura: browser e Node.
// Il file dati/xwines-it.json lo prepara strumenti/prepara-xwines.mjs con le stesse funzioni di qui:
// { denominazione: { cantina: [[parole, tipologia, voto, voti]] } }, dove `parole` è quello che il nome dice in più.
import { normalizza } from './testo.js';
import { iVini, maiuscola } from './italiano.js';

const insieme = (testo) => new Set(testo.split(' '));
const LEGAMI = insieme('di del dei degli dell della delle dello de d da dal e ed and et');
const ARTICOLI = insieme('il lo la le i gli l un a ai al all alla alle in con su');

// ── La cantina ──
const GENERICHE = insieme('cantina cantine azienda aziende agricola agricole agricolo az agr soc societa coop cooperativa vitivinicola vinicola vinicole vini winery '
  + 'wines estate tenuta tenute fattoria podere poderi castello famiglia familae casa spa srl');
const SANTI = insieme('san santo santa sant');
// La stessa cantina con due nomi diversi nelle due fonti.
const ALTRI_NOMI = { sartori: 'sartori verona', pasqua: 'pasqua vigneti', verga: 'natale verga', 'terre cortesi moncaro': 'moncaro', 'feudi s marzano': 's marzano',
  'giuseppe campagnola': 'campagnola', tasca: 'tasca almerita' };

/** Il nome intero, senza "di" e "S.p.A.", e quello corto, senza le parole generiche e l'anno di fondazione. */
function nomiCantina(nome) {
  const parole = normalizza(nome).replace(/ s (p a|r l|s|n c)(?= |$)/g, '').split(' ').filter((p) => p && !LEGAMI.has(p)).map((p) => (SANTI.has(p) ? 's' : p));
  const corto = parole.filter((p) => !GENERICHE.has(p) && !/^1[89]\d\d$/.test(p)).join(' ');
  return { intero: parole.join(' '), corto: ALTRI_NOMI[corto] ?? corto };
}

/** Le cantine di X-Wines che sono quella della bottiglia. Il nome di una zona o di un'uva da solo non è una cantina ("Bolgheri"). */
function stessaCantina(nostra, loro, { indiceDen, indiceVit }) {
  const { intero, corto } = nomiCantina(nostra);
  const tutte = loro.map((nome) => ({ nome, ...nomiCantina(nome) }));
  const uguali = tutte.filter((c) => c.intero === intero);
  if (uguali.length) return uguali.map((c) => c.nome);
  const simili = corto ? tutte.filter((c) => c.corto === corto) : [];
  if (simili.length !== 1) return []; // due cantine diverse: non si sa quale
  return [...indiceDen, ...indiceVit].some((e) => nomiCantina(e.frase).corto === corto) ? [] : [simili[0].nome];
}

// ── Le parole del nome ──
const RUMORE = insieme('vino vini wine wein vin doc docg igt igp dop aoc italia italy italiano italiana italian bottiglia denominazione origine controllata garantita protetta '
  + 'indicazione geografica tipica vendemmia annata vol alc');
const UNITE = { 'extra dry': 'extradry', 'extra brut': 'extrabrut', 'brut nature': 'brutnature', 'demi sec': 'demisec', 'pas dose': 'pasdose', 'gran selezione': 'granselezione' };
const UGUALI = { rose: 'rosato', rosata: 'rosato', frizzantino: 'frizzante' };
// La tipologia si confronta a parte: qui la sua parola non dice niente di nuovo. Un Lambrusco "rosso" spumante è quello di sempre.
const DELLA_TIPOLOGIA = { rosso: ['rosso', 'rossa', 'red'], bianco: ['bianco', 'bianca', 'white'], rosato: ['rosato'], spumante: ['spumante', 'sparkling', 'rosso'], dolce: ['dolce'] };
// Sull'etichetta si scrivono sempre: se il nome non li dice è un altro vino. Con `null` la frase non sa dirli.
const ALTRO_VINO = { riserva: 'Riserva', superiore: 'Superiore', classico: 'Classico', granselezione: 'Gran Selezione', cartizze: 'Cartizze', amabile: 'amabili', rosato: 'rosé',
  bianco: null, moscato: null, passito: null, recioto: null, tardiva: null, vergine: null, chinato: null, novello: null, ripasso: null, liquoroso: null };
const MISURE = /(?<![\p{L}\d])\d+([.,]\d+)?\s*(%|°|(cl|ml|lt?|litri|gradi|vol)(?!\p{L}))/giu;
const ANNATA = /(?<!\d)(19|20)\d\d(?!\d)/g;

const pezzi = (testo) => normalizza(testo).split(' ').map((p) => UGUALI[p] ?? p);

/**
 * Le parole che il nome dice oltre a denominazione, cantina, tipologia e uva di sempre: "Granaio Chianti Riserva 2019" → granaio, riserva.
 * `cantine`: i nomi della cantina; `bottiglia`: il nome può avere annata e misure (in X-Wines un numero è parte del nome).
 */
export function paroleInPiu(nome, { den, tipologia, cantine, bottiglia = false }, { mappaVit }) {
  const uva = pezzi(mappaVit.get(den.vitignoPrincipale)?.nome).filter((p) => p !== 'moscato'); // un Asti e un Moscato d'Asti no, non sono lo stesso
  const note = new Set([...pezzi(den.nome), ...uva, ...(DELLA_TIPOLOGIA[tipologia] ?? []),
    ...cantine.flatMap((c) => [...pezzi(c), normalizza(c).replaceAll(' ', '')]).filter((p) => !(p in ALTRO_VINO))]);
  if (/ Prosecco$/.test(den.nome)) note.add('superiore'); // Asolo e Conegliano Valdobbiadene lo sono tutti
  let testo = ` ${pezzi(bottiglia ? nome.replace(MISURE, ' ').replace(ANNATA, ' ') : nome).join(' ')} `;
  for (const [due, una] of Object.entries(UNITE)) testo = testo.replaceAll(` ${due} `, ` ${una} `);
  return [...new Set(testo.trim().split(' ').filter((p) => p.length > 1 && !note.has(p) && !RUMORE.has(p) && !LEGAMI.has(p) && !ARTICOLI.has(p)))];
}

// "EXTRA DRY" → "Extra Dry"; "Poggio ai Pini" resta così.
const bella = (parola) => (parola === parola.toLowerCase() || parola === parola.toUpperCase() ? maiuscola(parola.toLowerCase()) : parola);

/** Quelle parole come sono scritte sulla bottiglia, con gli articoli in mezzo: "Poggio ai Pini". */
function comeScritte(nome, parole) {
  const cercate = new Set(parole.flatMap((p) => (Object.entries(UNITE).find(([, una]) => una === p)?.[0] ?? p).split(' ')));
  const tutte = nome.split(/\s+/).map((testo) => ({ testo: testo.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), pezzi: pezzi(testo) }));
  const e = (t) => t?.pezzi.some((p) => cercate.has(p));
  const lega = (t) => t.pezzi.every((p) => LEGAMI.has(p) || ARTICOLI.has(p));
  return tutte.filter((t, i) => e(t) || (lega(t) && e(tutte[i - 1]) && e(tutte[i + 1]))).map((t) => (e(t) ? bella(t.testo) : t.testo.toLowerCase())).join(' ');
}

/** La denominazione come la dice il nome ("Amarone", "Chianti Colli Senesi"), o null. */
const detta = (nome, den) => [den.nome, ...den.varianti].filter((f) => ` ${normalizza(nome)} `.includes(` ${normalizza(f)} `)).sort((a, b) => b.length - a.length)[0] ?? null;

// ── La frase ──
const AGGETTIVI = { rosso: ['rossi', 'rosse'], bianco: ['bianchi', 'bianche'], rosato: ['rosati', 'rosate'], spumante: ['spumanti', 'spumanti'], dolce: ['dolci', 'dolci'] };
const SENZA_COLORE = ['dolce', 'spumante']; // uno spumante può anche essere bianco: lì "i bianchi" non basta
const numero = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 1, useGrouping: 'always' });
const frase = (chi, voto, voti) => `${chi}: ${numero(voto)} su 5, ${numero(voti)} voti (dati fino al 2021)`;

/** "i Chianti non Riserva di Melini": i vini di cui si fa la media, detti in modo che sia vero. `altriTipi`, `esclusi`: quelli lasciati fuori. */
function quali({ nome, produttore, den, tipologia }, parole, { altriTipi = [], esclusi = [] } = {}) {
  const base = detta(nome, den.voce) ?? den.voce.nome;
  const inPiu = comeScritte(nome, parole.filter((p) => !pezzi(base).includes(p)));
  const zona = base.replace(/^De[li]\w*/, (p) => p.toLowerCase());
  // Nelle zone larghe il nome del vino è l'uva: "i Primitivo Salento"; da solo è un posto: "i vini Toscana".
  const { larga } = den.voce;
  const vini = larga && !inPiu ? `i vini ${zona}` : iVini(larga ? `${inPiu} ${zona}` : base);
  const propria = SENZA_COLORE.includes(tipologia.id);
  const aggettivo = altriTipi.some((t) => propria || !SENZA_COLORE.includes(t)) && AGGETTIVI[tipologia.id][Number(vini.startsWith('le '))];
  const non = [...esclusi.map((p) => ALTRO_VINO[p]), ...(propria ? [] : altriTipi.filter((t) => SENZA_COLORE.includes(t)).map((t) => AGGETTIVI[t][0]))];
  return [vini, !larga && inPiu, aggettivo, non.length > 0 && `non ${non.join(' né ')}`, `di ${produttore}`].filter(Boolean).join(' ');
}

/** Le altre denominazioni che nel nome hanno anche questa: Prosecco → Conegliano Valdobbiadene Prosecco. */
const parenti = (den, { denominazioni }) => denominazioni.filter((d) => d.id !== den.id && ` ${normalizza(d.nome)} `.includes(` ${normalizza(den.nome)} `)).map((d) => d.id);

const puoAverla = ({ nome, produttore, den }) => Boolean(produttore && den && (den.sicura || detta(nome, den.voce)));
const paroleSue = (m, cantine, dati) => paroleInPiu(m.nome,
  { den: m.den.voce, tipologia: m.tipologia.indovinata ? null : m.tipologia.id, cantine: [m.produttore, ...cantine], bottiglia: true }, dati);

/** Una frase lunga quanto quella che può arrivare, per tenerle il posto; null se questa bottiglia non può averla. `m`: da modelloScheda. */
export function fraseLunga(m, dati) {
  if (!puoAverla(m)) return null;
  const parole = paroleSue(m, [], dati);
  return frase(`Chi ha bevuto ${quali(m, parole, { esclusi: ['riserva', 'superiore'].filter((p) => !parole.includes(p)) })}`, 3.8, 12000);
}

/**
 * La frase per una bottiglia, o null. Stessa denominazione, stessa cantina, stessa tipologia se si sa; poi contano le parole del nome.
 * Un vino solo con le stesse parole: "Chi l'ha bevuto". Più vini, o uno che ne dice di più: la media, dicendo di quali.
 */
export function chiHaBevuto(m, xwines, dati) {
  if (!puoAverla(m)) return null;
  const den = m.den.voce;
  const cantine = stessaCantina(m.produttore, Object.keys(xwines[den.id] ?? {}), dati);
  const tutti = cantine.flatMap((c) => xwines[den.id][c]).map(([parole, tipologia, voto, voti]) => ({ parole: parole.split(' ').filter(Boolean), tipologia, voto, voti }));
  const delTipo = m.tipologia.indovinata ? tutti : tutti.filter((x) => x.tipologia === m.tipologia.id);
  const mie = paroleSue(m, cantine, dati);
  const leMie = (x) => mie.every((p) => x.parole.includes(p));
  // Nelle zone larghe il vino lo fa l'uva: un Primitivo Puglia non è un "Rosso Puglia".
  const uve = new Set(den.larga ? dati.indiceVit.flatMap((e) => e.frase.split(' ')) : []);
  const diAltri = (x) => x.parole.filter((p) => !mie.includes(p) && (p in ALTRO_VINO || uve.has(p)));
  const simili = delTipo.filter(leMie);
  const possibili = simili.filter((x) => !diAltri(x).length);
  if (!possibili.length) return null;
  const uguale = possibili.some((x) => x.parole.length === mie.length);
  const voti = possibili.reduce((s, x) => s + x.voti, 0);
  const voto = possibili.reduce((s, x) => s + x.voto * x.voti, 0) / voti;
  if (possibili.length === 1 && uguale && !m.tipologia.indovinata) return frase('Chi l’ha bevuto', voto, voti);
  // "Marca Oro Prosecco": se non c'è proprio quello, e la cantina ha un Marca Oro di Valdobbiadene, può essere l'altro.
  const etichetta = mie.filter((p) => !(p in ALTRO_VINO));
  const altrove = () => parenti(den, dati).some((id) => cantine.some((c) => xwines[id]?.[c]?.some(([parole]) => etichetta.every((p) => insieme(parole).has(p)))));
  if (etichetta.length && !uguale && altrove()) return null;
  // Se ci sono anche una Riserva o un Superiore, e manca quello senza altre parole, la bottiglia può essere una di quelle. Un rosé no: si vede.
  const esclusi = [...new Set(simili.flatMap(diAltri))];
  if (esclusi.some((p) => !ALTRO_VINO[p] || (!uguale && p !== 'rosato'))) return null;
  const altriTipi = [...new Set(tutti.filter((x) => !delTipo.includes(x) && leMie(x)).map((x) => x.tipologia))];
  return frase(`Chi ha bevuto ${quali(m, mie, { altriTipi, esclusi })}`, voto, voti);
}
