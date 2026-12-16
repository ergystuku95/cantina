// Controllo della forma dei dati. Funzioni pure (usabili anche nel browser) + riga di comando.
import { TIPOLOGIE, PROFUMI, ABBINAMENTI, REGIONI } from '../js/vocabolario.js';

const RE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RE_TEMP = /^\d{1,2}–\d{1,2} °C$/;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const TIPI = ['DOCG', 'DOC', 'IGT'];
const ID_PROFUMI = new Set(PROFUMI.map((p) => p.id));
const ID_ABBINAMENTI = new Set(ABBINAMENTI.map((a) => a.id));
const PALATO = ['dolcezza', 'acidita', 'corpo', 'alcol'];

const ver = (v) => (typeof v === 'string' ? `'${v}'` : JSON.stringify(v));
const stringa = (v) => typeof v === 'string' && v.trim() !== '';
const intero = (v) => Number.isInteger(v);
const voto = (v) => intero(v) && v >= 1 && v <= 5;
const oggetto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const unici = (a) => new Set(a).size === a.length;

function controllaId(voce, visti, errori, prefisso) {
  const id = voce?.id;
  if (typeof id !== 'string' || !RE_ID.test(id)) {
    errori.push(`${prefisso}: id ${ver(id)} non valido (minuscole e trattini)`);
    return prefisso;
  }
  if (visti.has(id)) errori.push(`${id}: id duplicato`);
  visti.add(id);
  return id;
}

// `tannino`: 'rosso' → intero obbligatorio, 'bianco' → null, altro → null o intero.
function controllaScheda(s, quando, id, idDen, errori, nomeCampo = '') {
  const p = (campo) => `${id}${nomeCampo}: ${campo}`;
  if (!oggetto(s)) { errori.push(p('scheda mancante o non valida')); return; }
  const pal = s.palato;
  if (!oggetto(pal)) errori.push(p('palato mancante'));
  else {
    for (const c of PALATO) if (!voto(pal[c])) errori.push(p(`palato.${c} ${ver(pal[c])} non è un intero da 1 a 5`));
    const t = pal.tannino;
    if (quando === 'bianco') { if (t !== null) errori.push(p(`palato.tannino ${ver(t)} deve essere null per un bianco`)); }
    else if (quando === 'rosso') { if (!voto(t)) errori.push(p(`palato.tannino ${ver(t)} deve essere un intero da 1 a 5 per un rosso`)); }
    else if (t !== null && !voto(t)) errori.push(p(`palato.tannino ${ver(t)} deve essere null o un intero da 1 a 5`));
  }
  const pr = s.profumi;
  if (!Array.isArray(pr) || pr.length < 3 || pr.length > 6) errori.push(p('profumi deve avere da 3 a 6 voci'));
  else {
    if (!unici(pr)) errori.push(p('profumi ha voci ripetute'));
    for (const x of pr) if (!ID_PROFUMI.has(x)) errori.push(p(`profumi: ${ver(x)} non esiste`));
  }
  if (!stringa(s.parole)) errori.push(p('parole deve essere un testo non vuoto'));
  const ab = s.abbinamenti;
  if (!Array.isArray(ab) || ab.length === 0) errori.push(p('abbinamenti non può essere vuoto'));
  else {
    if (!unici(ab)) errori.push(p('abbinamenti ha voci ripetute'));
    for (const x of ab) if (!ID_ABBINAMENTI.has(x)) errori.push(p(`abbinamenti: ${ver(x)} non esiste`));
  }
  if (typeof s.temperatura !== 'string' || !RE_TEMP.test(s.temperatura)) {
    errori.push(p(`temperatura ${ver(s.temperatura)} non valida (esempio: "16–18 °C")`));
  }
  for (const k of ['supermercato', 'enoteca']) {
    const r = s.prezzo?.[k];
    const ok = Array.isArray(r) && r.length === 2 && r.every((n) => intero(n) && n > 0) && r[0] <= r[1];
    if (!ok) errori.push(p(`prezzo.${k} ${JSON.stringify(r)} deve essere [min, max] interi positivi con min ≤ max`));
  }
  const pa = s.provaAnche;
  if (!Array.isArray(pa) || pa.length < 2 || pa.length > 4) errori.push(p('provaAnche deve avere da 2 a 4 voci'));
  else {
    if (!unici(pa)) errori.push(p('provaAnche ha voci ripetute'));
    if (idDen) for (const x of pa) if (!idDen.has(x)) errori.push(p(`provaAnche: ${ver(x)} non esiste tra le denominazioni`));
  }
  const f = s.fonti;
  if (!Array.isArray(f) || f.length < 1 || f.length > 3) errori.push(p('fonti deve avere da 1 a 3 voci'));
  else {
    f.forEach((x, i) => {
      if (!oggetto(x) || !stringa(x.titolo) || typeof x.url !== 'string' || !x.url.startsWith('https://')) {
        errori.push(p(`fonti[${i}] deve avere titolo e url https://`));
      }
    });
  }
}

export function controllaDenominazioni(arr, idVitigni) {
  const errori = [];
  if (!Array.isArray(arr)) return ['denominazioni: il file deve contenere una lista'];
  const visti = new Set();
  const idDen = new Set(arr.map((d) => d?.id).filter((x) => typeof x === 'string'));
  arr.forEach((d, i) => {
    const id = controllaId(d, visti, errori, `denominazioni[${i}]`);
    const e = (m) => errori.push(`${id}: ${m}`);
    if (!stringa(d.nome)) e('nome mancante');
    if (!Array.isArray(d.varianti) || !d.varianti.every(stringa)) e('varianti deve essere una lista di testi non vuoti');
    if (!TIPI.includes(d.tipo)) e(`tipo ${ver(d.tipo)} non valido`);
    if (!REGIONI.includes(d.regione)) e(`regione ${ver(d.regione)} non valida`);
    const tip = d.tipologie;
    if (!Array.isArray(tip) || tip.length === 0) e('tipologie non può essere vuoto');
    else {
      for (const t of tip) if (!TIPOLOGIE.includes(t)) e(`tipologie: ${ver(t)} non valida`);
      if (!unici(tip)) e('tipologie ha voci ripetute');
    }
    if (!Array.isArray(d.vitigni)) e('vitigni deve essere una lista');
    else if (idVitigni) for (const v of d.vitigni) if (!idVitigni.has(v)) e(`vitigni: ${ver(v)} non esiste`);
    if (d.vitignoPrincipale !== null && !(Array.isArray(d.vitigni) && d.vitigni.includes(d.vitignoPrincipale))) {
      e(`vitignoPrincipale ${ver(d.vitignoPrincipale)} deve essere null o uno dei vitigni della denominazione`);
    }
    if (typeof d.larga !== 'boolean') e('larga deve essere vero o falso');
    if (d.schede !== undefined) {
      if (!oggetto(d.schede)) e('schede deve essere un oggetto');
      else {
        for (const [t, s] of Object.entries(d.schede)) {
          if (!Array.isArray(tip) || !tip.includes(t)) { e(`schede: la tipologia ${ver(t)} non è tra le tipologie`); continue; }
          controllaScheda(s, t, id, idDen, errori, `.schede.${t}`);
        }
      }
    }
  });
  return errori;
}

export function controllaVitigni(arr, idDen) {
  const errori = [];
  if (!Array.isArray(arr)) return ['vitigni: il file deve contenere una lista'];
  const visti = new Set();
  arr.forEach((v, i) => {
    const id = controllaId(v, visti, errori, `vitigni[${i}]`);
    const e = (m) => errori.push(`${id}: ${m}`);
    if (!stringa(v.nome)) e('nome mancante');
    if (!Array.isArray(v.varianti) || !v.varianti.every(stringa)) e('varianti deve essere una lista di testi non vuoti');
    if (v.colore !== 'rosso' && v.colore !== 'bianco') e(`colore ${ver(v.colore)} non valido`);
    if (!Array.isArray(v.righe)) { e('righe deve essere una lista'); return; }
    // righe vuote ammesse: vitigno minore con la scheda ancora da scrivere
    if (v.righe.length > 0 && v.righe.filter((r) => r?.zona === null).length !== 1) {
      e('righe deve avere esattamente una riga con zona null');
    }
    v.righe.forEach((r, j) => {
      const nome = `.righe[${j}]`;
      if (!oggetto(r)) { e(`${nome} non valida`); return; }
      if (r.zona !== null && !stringa(r.zona)) e(`${nome}.zona deve essere null o un testo`);
      if (!stringa(r.etichetta)) e(`${nome}.etichetta mancante`);
      if (!Array.isArray(r.regioni)) e(`${nome}.regioni deve essere una lista`);
      else if (r.zona === null) { if (r.regioni.length) e(`${nome}.regioni deve essere vuoto per la riga generica`); }
      else for (const x of r.regioni) if (!REGIONI.includes(x)) e(`${nome}.regioni: ${ver(x)} non valida`);
      controllaScheda(r, v.colore === 'rosso' ? 'rosso' : v.colore === 'bianco' ? 'bianco' : null, id, idDen, errori, nome);
    });
  });
  return errori;
}

export function controllaCatalogo(arr, idDen, idVit) {
  const errori = [];
  if (!Array.isArray(arr)) return ['catalogo: il file deve contenere una lista'];
  const visti = new Set();
  arr.forEach((v, i) => {
    const codice = v?.codice;
    const id = typeof codice === 'string' && codice ? codice : `catalogo[${i}]`;
    const e = (m) => errori.push(`${id}: ${m}`);
    if (typeof codice !== 'string' || !/^(\d{8}|\d{12}|\d{13})$/.test(codice)) e(`codice ${ver(codice)} non valido (8, 12 o 13 cifre)`);
    else if (visti.has(codice)) e('codice duplicato');
    else visti.add(codice);
    if (!stringa(v.nome)) e('nome mancante');
    for (const k of ['marca', 'formato']) if (v[k] !== null && typeof v[k] !== 'string') e(`${k} deve essere un testo o null`);
    if (v.gradi !== null && !(typeof v.gradi === 'number' && Number.isFinite(v.gradi))) e('gradi deve essere un numero o null');
    if (v.tipologia !== null && !TIPOLOGIE.includes(v.tipologia)) e(`tipologia ${ver(v.tipologia)} non valida`);
    for (const [k, set] of [['den', idDen], ['vit', idVit]]) {
      const x = v[k];
      if (x === null) continue;
      if (!oggetto(x)) { e(`${k} deve essere null o { id, sicurezza }`); continue; }
      if (set && !set.has(x.id)) e(`${k}: id ${ver(x.id)} non esiste`);
      else if (!set && !stringa(x.id)) e(`${k}: id mancante`);
      if (x.sicurezza !== 'certo' && x.sicurezza !== 'probabile') e(`${k}: sicurezza ${ver(x.sicurezza)} non valida`);
    }
    if (v.foto !== null && !(typeof v.foto === 'string' && v.foto.startsWith('https://'))) e('foto deve essere null o un indirizzo https://');
  });
  return errori;
}

export function controllaMeta(m) {
  const errori = [];
  if (!oggetto(m)) return ['meta: deve essere un oggetto'];
  for (const k of ['aggiornato', 'controllato']) {
    if (typeof m[k] !== 'string' || !RE_DATA.test(m[k]) || Number.isNaN(Date.parse(m[k]))) {
      errori.push(`meta: ${k} ${ver(m[k])} non è una data AAAA-MM-GG`);
    }
  }
  for (const k of ['vini', 'nuovi', 'tolti']) {
    if (!intero(m[k]) || m[k] < 0) errori.push(`meta: ${k} ${ver(m[k])} deve essere un intero non negativo`);
  }
  return errori;
}

/** Le medie di X-Wines: { denominazione: { cantina: [[parole, tipologia, somma dei voti, quanti]] } }. */
export function controllaXwines(x, idDen) {
  if (!oggetto(x)) return ['xwines-it: deve essere un oggetto'];
  const errori = [];
  for (const [den, cantine] of Object.entries(x)) {
    const e = (m) => errori.push(`xwines-it: ${den}: ${m}`);
    if (idDen && !idDen.has(den)) e('la denominazione non esiste');
    if (!oggetto(cantine)) { e('le cantine devono essere un oggetto'); continue; }
    for (const [cantina, vini] of Object.entries(cantine)) {
      if (!stringa(cantina)) e('cantina senza nome');
      if (!Array.isArray(vini) || vini.length === 0) { e(`${cantina}: nessun vino`); continue; }
      vini.forEach((v, i) => {
        const q = (m) => e(`${cantina}[${i}]: ${m}`);
        if (!Array.isArray(v) || v.length !== 4) { q('servono quattro valori: parole, tipologia, somma, voti'); return; }
        const [parole, tipologia, somma, quanti] = v;
        if (typeof parole !== 'string') q(`parole ${ver(parole)} deve essere un testo`);
        if (!TIPOLOGIE.includes(tipologia)) q(`tipologia ${ver(tipologia)} non valida`);
        if (!intero(quanti) || quanti < 20) q(`voti ${ver(quanti)} deve essere un intero da 20 in su`);
        else if (typeof somma !== 'number' || !intero(somma * 2) || somma < quanti || somma > quanti * 5) q(`somma ${ver(somma)} impossibile con ${quanti} voti`); // ogni voto va da 1 a 5, di mezzo in mezzo
      });
    }
  }
  return errori;
}

// ---- riga di comando ----
async function principale(cartella) {
  const { existsSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const leggi = (nome) => {
    const p = join(cartella, nome);
    if (!existsSync(p)) return { assente: true };
    try { return { dati: JSON.parse(readFileSync(p, 'utf8')) }; }
    catch (err) { return { errore: `${nome}: JSON illeggibile (${err.message})` }; }
  };
  const file = Object.fromEntries(['denominazioni', 'vitigni', 'catalogo', 'meta'].map((n) => [n, leggi(`${n}.json`)]));
  if (Object.values(file).every((f) => f.assente)) {
    console.log(`Niente da controllare: in ${cartella} non c'è nessun file di dati.`);
    return 0;
  }
  // Si carica a parte, e l'app funziona anche senza: se non c'è non si dice niente.
  const xwines = leggi('xwines-it.json');
  const errori = [];
  const avvisi = [];
  const righe = [];
  const ok = (f) => f.dati !== undefined;
  for (const f of [...Object.values(file), xwines]) if (f.errore) errori.push(f.errore);
  const idDi = (f) => (ok(f) && Array.isArray(f.dati) ? new Set(f.dati.map((x) => x?.id)) : null);
  const idDen = idDi(file.denominazioni);
  const idVit = idDi(file.vitigni);
  const manca = (cosa, per) => { if (!(cosa === 'denominazioni' ? idDen : idVit)) avvisi.push(`${cosa}.json non c'è o non si legge: non controllo i rimandi a ${cosa} in ${per}.`); };
  if (ok(file.denominazioni)) {
    manca('vitigni', 'denominazioni');
    errori.push(...controllaDenominazioni(file.denominazioni.dati, idVit));
    righe.push(`denominazioni: ${file.denominazioni.dati.length ?? '?'} voci`);
  }
  if (ok(file.vitigni)) {
    manca('denominazioni', 'vitigni');
    errori.push(...controllaVitigni(file.vitigni.dati, idDen));
    righe.push(`vitigni: ${file.vitigni.dati.length ?? '?'} voci`);
  }
  if (ok(file.catalogo)) {
    manca('denominazioni', 'catalogo');
    manca('vitigni', 'catalogo');
    errori.push(...controllaCatalogo(file.catalogo.dati, idDen, idVit));
    righe.push(`catalogo: ${file.catalogo.dati.length ?? '?'} voci`);
  }
  if (ok(file.meta)) { errori.push(...controllaMeta(file.meta.dati)); righe.push('meta: 1 file'); }
  if (ok(xwines)) {
    manca('denominazioni', 'xwines-it');
    errori.push(...controllaXwines(xwines.dati, idDen));
    righe.push(`xwines-it: ${Object.keys(xwines.dati ?? {}).length} denominazioni`);
  }
  for (const r of righe) console.log(r);
  for (const a of avvisi) console.log(`Attenzione: ${a}`);
  if (errori.length === 0) { console.log('Nessun errore.'); return 0; }
  console.log(`Errori: ${errori.length}`);
  for (const e of errori.slice(0, 50)) console.log(`  - ${e}`);
  if (errori.length > 50) console.log(`  ... e altri ${errori.length - 50}`);
  return 1;
}

const { pathToFileURL, fileURLToPath } = await import('node:url');
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { resolve, dirname } = await import('node:path');
  const cartella = process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), '../dati');
  process.exitCode = await principale(cartella);
}
