// Il voto degli altri: la media dei voti di X-Wines per una bottiglia, solo quando si sa di che vini si parla. Pura: browser e Node.
// Il file dati/xwines-it.json lo prepara strumenti/prepara-xwines.mjs con le stesse funzioni di qui:
// { denominazione: { cantina: [[parole, tipologia, somma dei voti, quanti]] } }, dove `parole` è quello che il nome dice in più.
import { normalizza } from './testo.js';
import { deiVini, maiuscola } from './italiano.js';
import { uvaNelNome } from './collega.js';

const insieme = (testo) => new Set(testo.split(' '));
const LEGAMI = insieme('di del dei degli dell della delle dello de d da dal dalle e ed and et');
const ARTICOLI = insieme('il lo la le i gli l un a ai al all alla alle in con su');

// ── La cantina ──
const GENERICHE = insieme('cantina cantine azienda aziende agricola agricole agricolo az agr soc societa coop cooperativa vitivinicola vinicola vinicole vini winery '
  + 'wines estate tenuta tenute fattoria podere poderi castello famiglia casa spa srl');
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
// Il tipo al maschile, al femminile e al plurale. Le altre parole che lo dicono diventano queste.
const TIPI = { rosso: ['rosso', 'rossa', 'rossi', 'rosse'], bianco: ['bianco', 'bianca', 'bianchi', 'bianche'], rosato: ['rosato', 'rosata', 'rosati', 'rosate'],
  spumante: ['spumante', 'spumante', 'spumanti', 'spumanti'], dolce: ['dolce', 'dolce', 'dolci', 'dolci'] };
const UGUALI = { rossa: 'rosso', red: 'rosso', bianca: 'bianco', white: 'bianco', rose: 'rosato', rosata: 'rosato', chiaretto: 'rosato', sparkling: 'spumante', passito: 'dolce',
  frizzantino: 'frizzante' };
// Dicono com'è il vino, non quale: una cantina può farne tanti.
const COM_E = insieme('riserva superiore classico granselezione cartizze amabile abboccato secco dry sec extradry extrabrut brut brutnature demisec pasdose millesimato frizzante '
  + 'novello ripasso biologico bio organic');
const MISURE = /(?<![\p{L}\d])\d+([.,]\d+)?\s*(%|°|(cl|ml|lt?|litri|gradi|vol)(?!\p{L}))/giu;
const ANNATA = /(?<!\d)(19|20)\d\d(?!\d)/g;

const pezzi = (testo) => normalizza(testo).split(' ').map((p) => UGUALI[p] ?? p);

/**
 * Le parole che il nome dice oltre a denominazione, cantina e uva di sempre: "Granaio Chianti Riserva 2019" → granaio, riserva. Il tipo
 * c'è, se lo dice. `bottiglia`: il nome può avere annata e misure (in X-Wines un numero è parte del nome).
 */
export function paroleInPiu(nome, { den, cantine, bottiglia = false }, { mappaVit }) {
  const uva = pezzi(mappaVit.get(den.vitignoPrincipale)?.nome).filter((p) => p !== 'moscato'); // un Asti e un Moscato d'Asti non sono lo stesso
  const note = new Set([...pezzi(den.nome), ...uva, ...cantine.flatMap((c) => [...pezzi(c), normalizza(c).replaceAll(' ', '')]).filter((p) => !COM_E.has(p))]);
  if (/ Prosecco$/.test(den.nome)) note.add('superiore'); // Asolo e Conegliano Valdobbiadene lo sono tutti
  let testo = ` ${pezzi(bottiglia ? nome.replace(MISURE, ' ').replace(ANNATA, ' ') : nome).join(' ')} `;
  for (const [due, una] of Object.entries(UNITE)) testo = testo.replaceAll(` ${due} `, ` ${una} `);
  return [...new Set(testo.trim().split(' ').filter((p) => p.length > 1 && !note.has(p) && !RUMORE.has(p) && !LEGAMI.has(p) && !ARTICOLI.has(p)))];
}

// ── La frase ──
// "EXTRA DRY" → "Extra Dry"; "Poggio ai Pini" resta così.
const scritta = (t) => /\p{Ll}/u.test(t) && /\p{Lu}/u.test(t);
const bella = (parola) => (scritta(parola) ? parola : maiuscola(parola.toLowerCase()));

/** Quelle parole come sono scritte sulla bottiglia, con gli articoli in mezzo: "Poggio ai Pini". */
function comeScritte(nome, parole) {
  const cercate = new Set(parole.flatMap((p) => (Object.entries(UNITE).find(([, una]) => una === p)?.[0] ?? p).split(' ')));
  const tutte = nome.split(/\s+/).map((testo) => ({ testo: testo.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), pezzi: pezzi(testo) }));
  const e = (t) => t?.pezzi.some((p) => cercate.has(p));
  const lega = (t) => t.pezzi.every((p) => LEGAMI.has(p) || ARTICOLI.has(p));
  return tutte.filter((t, i) => e(t) || (lega(t) && (!i || e(tutte[i - 1])) && e(tutte[i + 1]))).map((t) => (e(t) ? bella(t.testo) : t.testo.toLowerCase())).join(' ');
}

/** La denominazione come la dice il nome ("Amarone", "Chianti Colli Senesi"), o null. */
const detta = (nome, den) => [den.nome, ...den.varianti].filter((f) => ` ${normalizza(nome)} `.includes(` ${normalizza(f)} `)).sort((a, b) => b.length - a.length)[0] ?? null;

const numero = (n, decimali = 0) => n.toLocaleString('it-IT', { minimumFractionDigits: decimali, useGrouping: 'always' });

/** "Chianti Riserva di Melini"; se sono tanti, "Media dei Chianti Riserva di Melini". In una zona larga il nome viene prima: "Primitivo Salento"; se non c'è,
 * da sola sarebbe un posto: "Toscana rosso", o "Vino Toscana" se il vino trovato è di un altro tipo. */
function quali({ nome, den: { voce: den }, vit, tipologia }, { parole, tipi, vini, cantina }, dati) {
  const tanti = vini.length > 1;
  const zona = detta(nome, den) ?? den.nome;
  const uva = uvaNelNome(nome, vit?.voce, dati);
  const davanti = uva && (den.larga || uva.id !== den.vitignoPrincipale) && !pezzi(zona).includes(pezzi(uva.nome)[0]) ? uva.nome
    : den.larga && comeScritte(nome, parole.filter((p) => !pezzi(zona).includes(p)));
  const sola = den.larga && !davanti && !tanti && !tipi.length;
  const stesso = vini[0].tipologia === tipologia.id;
  const prima = davanti || (den.larga && tanti && 'vini') || (sola && !stesso && 'vino');
  const base = prima ? `${prima} ${zona.replace(/^De(l|lle) /, 'de$1 ')}` : zona;
  const dei = deiVini(base);
  const nuove = (p) => !pezzi(base).includes(p);
  const forma = Number(dei.startsWith('delle ')) + (tanti ? 2 : 0);
  return [tanti ? `Media ${dei}` : maiuscola(base), comeScritte(nome, parole.filter(nuove)), ...(sola && stesso ? [tipologia.id] : tipi).filter(nuove).map((t) => TIPI[t][forma]),
    /^il /i.test(cantina) ? 'de' : 'di', cantina].filter(Boolean).join(' ');
}

/** La denominazione è sicura, o la dice il nome; e la cantina si sa. */
export const puoAverlo = ({ nome, produttore, den }) => Boolean(produttore && den && (den.sicura || detta(nome, den.voce)));

// X-Wines segna a caso i Lambrusco tra i rossi o tra gli spumanti: lì conta il colore che dice il nome.
const ROSSO_O_SPUMANTE = ['rosso', 'spumante'];
const diTipo = (x, tipo, lambrusco) => x.tipologia === tipo || x.parole.includes(tipo)
  || (lambrusco && ROSSO_O_SPUMANTE.includes(tipo) && ROSSO_O_SPUMANTE.includes(x.tipologia) && !x.parole.some((p) => p === 'bianco' || p === 'rosato'));

const possibile = ({ somma, voti }) => Number.isInteger(voti) && voti > 0 && Number.isFinite(somma) && somma >= voti && somma <= voti * 5;

/**
 * La riga per una bottiglia, { cosa, voto, sotto }, o null. `m`: da modelloScheda.
 * "Chi l'ha bevuto" solo se il nome dice quale vino è, e in X-Wines ce n'è uno solo con le stesse parole. Se no "Voto degli altri": la
 * media di tutti i vini di quella cantina con quella denominazione e quelle parole, dicendo quali. Se ce n'è uno solo, e il suo nome dice
 * di più (un'etichetta, un'uva, "Riserva", "Brut"), può essere un altro vino: niente.
 */
export function chiHaBevuto(m, xwines, dati) {
  if (!puoAverlo(m)) return null;
  const den = m.den.voce;
  const cantine = stessaCantina(m.produttore, Object.keys(xwines[den.id] ?? {}), dati);
  const dette = paroleInPiu(m.nome, { den, cantine: [m.produttore, ...cantine], bottiglia: true }, dati);
  const tipi = dette.filter((p) => p in TIPI);
  const parole = dette.filter((p) => !(p in TIPI));
  const lambrusco = /lambrusco/i.test(`${m.nome} ${den.nome}`);
  const uve = new Set(dati.indiceVit.flatMap((e) => e.frase.split(' ')));
  const uvaDetta = uvaNelNome(m.nome, m.vit?.voce, dati) || parole.some((p) => uve.has(p));
  const altraUva = (p) => uvaDetta && uve.has(p) && !(p in TIPI) && !parole.includes(p); // un Cabernet Sauvignon non è un Sauvignon
  const vini = cantine.flatMap((c) => xwines[den.id][c]).map(([p, tipologia, somma, voti]) => ({ parole: p.split(' ').filter(Boolean), tipologia, somma, voti }))
    .filter((x) => parole.every((p) => x.parole.includes(p)) && tipi.every((t) => diTipo(x, t, lambrusco)) && !x.parole.some(altraUva)
      && (den.id !== 'asti' || x.parole.includes('moscato') === parole.includes('moscato')));
  if (!vini.length || !vini.every(possibile)) return null;
  const riga = (cosa, quelli, sotto) => {
    const voti = quelli.reduce((s, x) => s + x.voti, 0);
    const voto = Math.round((quelli.reduce((s, x) => s + x.somma, 0) * 10) / voti) / 10;
    return { cosa, voto: `${numero(voto, 1)} su 5`, sotto: `${sotto}${numero(voti)} voti (dati fino al 2021)` };
  };
  const comuni = new Set([...COM_E, ...den.varianti.flatMap(pezzi), ...uve]);
  const uguali = vini.filter((x) => x.parole.every((p) => dette.includes(p)));
  if (parole.some((p) => !comuni.has(p)) && uguali.length === 1 && (m.tipologia.indovinata || diTipo(uguali[0], m.tipologia.id, lambrusco))) {
    return riga('Chi l’ha bevuto', uguali, '');
  }
  if (vini.length === 1 && !uguali.length) return null;
  const cantina = scritta(m.produttore) ? m.produttore : cantine[0];
  return riga('Voto degli altri', vini, `${quali(m, { parole, tipi, vini, cantina }, dati)}, `);
}
