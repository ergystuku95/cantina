// Prepara dati/xwines-it.json, le medie di chi ha già bevuto un vino, dai due file di X-Wines (github.com/rogerioxavier/X-Wines, CC0):
//   node strumenti/prepara-xwines.mjs <XWines_Full_100K_wines.csv> <XWines_Full_21M_ratings.csv>
// Si lancia a mano: i voti si fermano al 2021. I due file non stanno qui (i voti sono più di 1 GB), e dei singoli voti resta solo la somma.
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizza } from '../js/testo.js';
import { creaContesto } from '../js/catalogo.js';
import { collegaDenominazione, collegaVitigno, tipologiaDa } from '../js/collega.js';
import { paroleInPiu } from '../js/chi-ha-bevuto.js';

const MINIMO = 20; // con meno voti la media dice poco
// I supermercati e i rivenditori che X-Wines segna come cantine: sotto lo stesso nome ci sono vini di cantine diverse.
const NON_CANTINE = new RegExp(`^(${['lidl', 'allini', 'aldi', 'the exquisite collection', 'castellore', 'coop', 'co op', 'tesco', 'sainsbury', 'marks spencer', 'waitrose', 'asda',
  'wm morrison', 'albert heijn', 'kirkland', 'trader joe', 'kafer', 'club des sommeliers', 'expert club'].join('|')})( |$)`);

/** Le righe di un CSV, coi campi tra virgolette. */
function leggiCsv(testo) {
  const righe = [];
  let riga = [];
  for (const [, tra, nudo, fine] of testo.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    riga.push(tra?.replaceAll('""', '"') ?? nudo);
    if (fine === ',') continue;
    if (riga.length > 1 || riga[0]) righe.push(riga);
    riga = [];
  }
  return righe;
}

/** @returns {{id: number, nome: string, cantina: string, cantinaId: number, tipo: string, zona: string}[]} solo i vini italiani, solo i campi che servono */
export function leggiViniItaliani(csvTesto) {
  const [titoli, ...righe] = leggiCsv(csvTesto);
  const campo = (nome) => {
    const i = titoli.indexOf(nome);
    if (i < 0) throw new Error(`Nel file dei vini manca la colonna ${nome}`);
    return (r) => r[i].trim();
  };
  const [id, nome, cantina, cantinaId, tipo, zona, paese] = ['WineID', 'WineName', 'WineryName', 'WineryID', 'Type', 'RegionName', 'Country'].map(campo);
  return righe.filter((r) => paese(r) === 'Italy')
    .map((r) => ({ id: Number(id(r)), nome: nome(r), cantina: cantina(r), cantinaId: Number(cantinaId(r)), tipo: tipo(r), zona: zona(r) }));
}

/** I voti uno alla volta, da un file letto a pezzi: intero in memoria non ci sta. Nessun campo è tra virgolette. */
export async function* righeVoti(pezzi) {
  let resto = '';
  let posti = null;
  const leggi = (riga) => { const r = riga.trimEnd().split(','); return { WineID: Number(r[posti[0]]), Rating: Number(r[posti[1]]) }; };
  for await (const pezzo of pezzi) {
    const righe = (resto + pezzo).split('\n');
    resto = righe.pop();
    if (!posti && righe.length) {
      const titoli = righe.shift().trimEnd().split(',');
      posti = ['WineID', 'Rating'].map((t) => titoli.indexOf(t));
      if (posti.includes(-1)) throw new Error('Nel file dei voti mancano le colonne WineID e Rating');
    }
    for (const r of righe) yield leggi(r);
  }
  if (posti && resto.trim()) yield leggi(resto);
}

/** @returns {Promise<Map<number, {voto: number, voti: number}>>} per ogni vino la media e quanti voti sono */
export async function mediaVoti(righe) {
  const somme = new Map();
  for await (const { WineID, Rating } of righe) {
    if (!(Rating >= 1 && Rating <= 5)) throw new Error(`Vino ${WineID}: voto ${Rating} fuori da 1–5`);
    const s = somme.get(WineID);
    if (s) { s.voto += Rating; s.voti++; } else somme.set(WineID, { voto: Rating, voti: 1 });
  }
  for (const s of somme.values()) s.voto /= s.voti;
  return somme;
}

const CATEGORIA = { Red: 'en:red-wines', White: 'en:white-wines', 'Rosé': 'en:rose-wines', Sparkling: 'en:sparkling-wines', Dessert: 'en:dessert-wines', 'Dessert/Port': 'en:dessert-wines' };
// Lì lo spumante ha il nome della zona, e spesso nel nome del vino non c'è.
const SPUMANTI_DI = ['Franciacorta', 'Trento', 'Alta Langa'];
// Il catalogo conosce questi vini con le parole in un altro ordine: "Prosecco di Valdobbiadene", "Valpolicella Superiore Ripasso".
const PIU_PRECISE = [['prosecco', /\b(Valdobbiadene|Conegliano|Cartizze)\b/i, 'conegliano-valdobbiadene-prosecco'], ['valpolicella', /\bRipasso\b/i, 'valpolicella-ripasso'],
  ['valpolicella', /\bAmarone\b/i, 'amarone-della-valpolicella'], ['montefalco', /\bSagrantino\b/i, 'montefalco-sagrantino']];

/**
 * Denominazione, vitigno e tipologia con le regole del catalogo, o null. Conta solo il nome: la zona di X-Wines è spesso la più vicina
 * che avevano ("Chianti" per un Nero d'Avola). Se la denominazione quel vino non lo fa, il legame è sbagliato.
 */
export function collegaXwine(x, ctx) {
  let d = collegaDenominazione(x.nome, [], ctx.indiceDen, ctx.indiceVit, ctx.mappaDen);
  if (!d && x.tipo === 'Sparkling' && SPUMANTI_DI.includes(x.zona)) d = collegaDenominazione(x.zona, [], ctx.indiceDen);
  if (!d) return null;
  const precisa = PIU_PRECISE.find(([id, parola]) => id === d.id && parola.test(x.nome));
  if (precisa) d = { ...d, id: precisa[2] };
  const den = ctx.mappaDen.get(d.id);
  const tipologia = tipologiaDa([CATEGORIA[x.tipo]], x.nome, den);
  if (!den.tipologie.includes(tipologia)) return null;
  return { den: d.id, vit: collegaVitigno(x.nome, den, d, ctx.indiceVit)?.id ?? null, tipologia };
}

const perNome = ([a], [b]) => (a < b ? -1 : 1);

/** Il file dell'app, in ordine: { denominazione: { cantina: [[parole, tipologia, somma, voti]] } }, vedi js/chi-ha-bevuto.js. */
export function prepara(vini, voti, ctx) {
  const out = {};
  const cantine = {}; // le WineryID di ogni nome, per denominazione
  for (const x of vini) {
    const v = voti.get(x.id);
    const l = v?.voti >= MINIMO && x.cantina && !NON_CANTINE.test(normalizza(x.cantina)) ? collegaXwine(x, ctx) : null;
    if (!l) continue;
    const parole = paroleInPiu(x.nome, { den: ctx.mappaDen.get(l.den), cantine: [x.cantina] }, ctx).filter((p) => p !== l.tipologia).join(' ');
    // La somma, che va di mezzo in mezzo: la media si arrotonda una volta sola, quando si mostra.
    ((out[l.den] ??= {})[x.cantina] ??= []).push([parole, l.tipologia, Math.round(v.voto * v.voti * 2) / 2, v.voti]);
    (cantine[`${l.den}/${x.cantina}`] ??= new Set()).add(x.cantinaId);
  }
  // Due cantine con lo stesso nome nella stessa denominazione: non si sa quale è, e si lasciano perdere.
  const unaSola = (den, c) => cantine[`${den}/${c}`].size === 1;
  return Object.fromEntries(Object.entries(out).sort(perNome).map(([den, sue]) => [den, Object.fromEntries(Object.entries(sue).filter(([c]) => unaSola(den, c))
    .sort(perNome).map(([c, righe]) => [c, righe.sort((a, b) => a[0].localeCompare(b[0], 'it') || b[3] - a[3])]))]));
}

// Una denominazione per riga: se si rifà, si vede cosa è cambiato.
const serializza = (f) => `{\n${Object.entries(f).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`;

export async function main([fileVini, fileVoti], cartella = resolve(dirname(fileURLToPath(import.meta.url)), '../dati')) {
  if (!fileVini || !fileVoti) throw new Error('Servono i due file di X-Wines: i vini e i voti');
  const leggi = (n) => JSON.parse(readFileSync(resolve(cartella, n), 'utf8'));
  const vini = leggiViniItaliani(readFileSync(fileVini, 'utf8'));
  const voti = await mediaVoti(righeVoti(createReadStream(fileVoti, { encoding: 'utf8', highWaterMark: 1 << 20 })));
  const pronto = prepara(vini, voti, creaContesto(leggi('denominazioni.json'), leggi('vitigni.json')));
  const testo = serializza(pronto);
  writeFileSync(resolve(cartella, 'xwines-it.json'), testo);
  const tenuti = Object.values(pronto).flatMap((c) => Object.values(c)).flat().length;
  console.log(`Vini italiani: ${vini.length}. Tenuti: ${tenuti}, in ${Object.keys(pronto).length} denominazioni. File: ${Math.round(Buffer.byteLength(testo) / 1000)} kB.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => { console.error(`Errore: ${err.message}`); process.exitCode = 1; });
}
