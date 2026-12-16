// Collega un nome di prodotto a denominazione, vitigno e tipologia. Pura: browser e Node.
import { normalizza } from './testo.js';

/**
 * Indice di frasi normalizzate: nome (esatta) e varianti, dalla più lunga;
 * a parità di lunghezza prima le esatte.
 */
export function creaIndice(voci) {
  const out = [];
  for (const v of voci) {
    const nome = normalizza(v.nome);
    if (nome) out.push({ id: v.id, frase: nome, esatta: true });
    for (const x of v.varianti ?? []) {
      const f = normalizza(x);
      if (f) out.push({ id: v.id, frase: f, esatta: false });
    }
  }
  return out.sort((a, b) => b.frase.length - a.frase.length || (b.esatta - a.esatta));
}

// Prima occorrenza della frase come parole intere; `escludi` = [da, a) da ignorare.
function trovaFrase(testo, frase, escludi, dentro = null) {
  let da = testo.indexOf(frase);
  while (da !== -1) {
    const a = da + frase.length;
    const bordoSx = da === 0 || testo[da - 1] === ' ';
    const bordoDx = a === testo.length || testo[a] === ' ';
    const fuori = !escludi || a <= escludi[0] || da >= escludi[1];
    const interno = !dentro || (da >= dentro[0] && a <= dentro[1]);
    if (bordoSx && bordoDx && fuori && interno) return { da, a };
    da = testo.indexOf(frase, da + 1);
  }
  return null;
}

function cercaNelTesto(testo, indice, escludi, dentro = null) {
  for (const e of indice) {
    const p = trovaFrase(testo, e.frase, escludi, dentro);
    if (p) return { id: e.id, sicurezza: e.esatta ? 'certo' : 'probabile', ...p };
  }
  return null;
}

// Tutte le occorrenze della frase come parole intere.
function occorrenze(testo, frase) {
  const out = [];
  let da = testo.indexOf(frase);
  while (da !== -1) {
    const a = da + frase.length;
    if ((da === 0 || testo[da - 1] === ' ') && (a === testo.length || testo[a] === ' ')) out.push({ da, a });
    da = testo.indexOf(frase, da + 1);
  }
  return out;
}

/**
 * Una denominazione dentro il nome di un'uva più lunga non conta ("Nero d'Avola" non è Avola),
 * a meno che quell'uva sia tra i vitigni della denominazione ("Prosecco bianco" resta Prosecco).
 * `indiceVit` e `mappaDen` sono facoltativi: senza, vale la regola semplice.
 */
export function collegaDenominazione(testo, categorie, indice, indiceVit = null, mappaDen = null) {
  const t = normalizza(testo);
  const uve = [];
  if (indiceVit) for (const e of indiceVit) for (const o of occorrenze(t, e.frase)) uve.push({ id: e.id, ...o });
  const valida = (id, o) => {
    const propri = mappaDen?.get(id)?.vitigni ?? [];
    return !uve.some((u) => u.da <= o.da && u.a >= o.a && u.a - u.da > o.a - o.da && !propri.includes(u.id));
  };
  const occValide = (e) => occorrenze(t, e.frase).filter((o) => valida(e.id, o));
  for (const e of indice) {
    const [o] = occValide(e);
    if (!o) continue;
    // certo se il nome esatto della stessa denominazione compare nel testo
    const esatto = indice.some((x) => x.esatta && x.id === e.id && occValide(x).length > 0);
    return { id: e.id, sicurezza: esatto ? 'certo' : 'probabile', ...o };
  }
  for (const tag of categorie ?? []) {
    const i = String(tag).indexOf(':');
    if (i < 0) continue;
    const parte = normalizza(tag.slice(i + 1)).replace(/ /g, '-');
    if (!parte) continue;
    const e = indice.find((x) => x.esatta && (x.id === parte || x.frase.replace(/ /g, '-') === parte));
    if (e && !(occorrenze(t, e.frase).length > 0 && occValide(e).length === 0)) {
      return { id: e.id, sicurezza: 'probabile', da: null, a: null };
    }
  }
  return null;
}

export function collegaVitigno(testo, den, trovataDen, indiceVit) {
  const t = normalizza(testo);
  const escludi = trovataDen && trovataDen.da != null ? [trovataDen.da, trovataDen.a] : null;
  const r = cercaNelTesto(t, indiceVit, escludi);
  if (r) return { id: r.id, sicurezza: r.sicurezza };
  if (escludi) {
    const i = cercaNelTesto(t, indiceVit, null, escludi);
    if (i && den?.vitigni?.includes(i.id)) {
      const certo = i.sicurezza === 'certo' && trovataDen.sicurezza === 'certo';
      return { id: i.id, sicurezza: certo ? 'certo' : 'probabile' };
    }
  }
  if (den?.vitignoPrincipale && trovataDen) {
    return { id: den.vitignoPrincipale, sicurezza: trovataDen.sicurezza };
  }
  return null;
}

// Dal più specifico al più generico.
const CATEGORIE = [
  ['dolce', ['en:sweet-wines', 'en:dessert-wines']],
  ['spumante', ['en:sparkling-wines']],
  ['rosato', ['en:rose-wines']],
  ['bianco', ['en:white-wines']],
  ['rosso', ['en:red-wines']],
];
const PAROLE = [
  ['dolce', ['passito', 'dolce', 'vendemmia tardiva', 'vin santo']],
  ['spumante', ['spumante', 'brut', 'frizzante', 'prosecco', 'metodo classico', 'extra dry']],
  ['rosato', ['rosato', 'rose', 'cerasuolo', 'chiaretto']],
  ['bianco', ['bianco', 'bianca']],
  ['rosso', ['rosso', 'rossa']],
];

export function tipologiaDa(categorie, testo) {
  const tag = (categorie ?? []).map((c) => String(c).toLowerCase());
  for (const [tip, lista] of CATEGORIE) if (lista.some((c) => tag.includes(c))) return tip;
  const t = normalizza(testo);
  for (const [tip, lista] of PAROLE) if (lista.some((p) => trovaFrase(t, p, null))) return tip;
  return null;
}
