// Un vino solo, una scheda sola: quello della casa unito a quello del catalogo, e le correzioni fatte a mano. Pura.
import { forme, trovaPerCodice } from './codici.js';
import { categoriaDi, collegaDenominazione, collegaVitigno, fuoriZona, impossibile, tipologiaDa, uvaDelVino, uvaNelNome } from './collega.js';
import { peggiora } from './dati-casa.js';

/** "Non lo so", detto a mano: il collegamento è tolto, e nessun automatismo lo rimette. */
const NESSUNA = { id: null, manuale: true };
const amano = (id) => ({ id, sicurezza: 'certo', manuale: true });
const migliore = (casa, voce) => (voce && !peggiora(casa, voce) ? voce : casa);

/**
 * Il vino da mostrare. Nome, produttore, stato e bottiglie sono quelli della casa; misura, gradi e foto quelli di Open Food Facts.
 * Denominazione e vitigno: se uno dei due è stato scelto a mano vale la casa, se no il collegamento più sicuro.
 * `casa` o `voce` può mancare.
 */
export function unione(casa, voce) {
  if (!casa) return { ...voce, produttore: voce.marca };
  if (!voce) return casa;
  const scelto = casa.den?.manuale || casa.vit?.manuale;
  return {
    ...voce, ...casa, produttore: casa.produttore ?? voce.marca, marca: null,
    ...(!scelto && { den: migliore(casa.den, voce.den), vit: migliore(casa.vit, voce.vit), tipologia: casa.tipologia ?? voce.tipologia }),
  };
}

const nelCatalogo = (codice, dati) => (codice && trovaPerCodice(codice, dati.perCodice)) || null;
/** Un vino della casa con quello che ne sa il catalogo. */
export const intero = (casa, { dati, trovato = () => undefined }) => unione(casa, nelCatalogo(casa.codice, dati) ?? (casa.codice && trovato(casa.codice)) ?? null);

/** Il vino della casa con quell'id o codice a barre, o null. */
export function nellaCasa(id, vini) {
  const stessi = forme(id);
  return vini.find((v) => v.id === id || stessi.includes(v.codice)) ?? null;
}

/**
 * La bottiglia con quell'id o codice a barre: { vino, casa, voce, inDiretta }, o null. `trovato(codice)`: i vini trovati in diretta;
 * `inDiretta`: la voce viene da lì, il catalogo non ce l'ha ancora.
 */
export function cercaBottiglia(id, { dati, vini, trovato = () => undefined }) {
  const casa = nellaCasa(id, vini);
  const codice = casa ? casa.codice : id;
  const delCatalogo = nelCatalogo(codice, dati);
  const voce = delCatalogo ?? ((codice && trovato(codice)) || null);
  return casa || voce ? { vino: unione(casa, voce), casa, voce, inDiretta: !delCatalogo && !!voce } : null;
}

/** Il vino da dare a salvaVino, da una voce del catalogo o da un vino già unito. `campi`: quello che si sa in più. */
export const daSalvare = ({ codice, nome, produttore, marca, den, vit, tipologia }, uid, campi = {}) => ({
  codice, nome, produttore: produttore ?? marca, den, vit, tipologia, stato: 'visto', aggiuntoDa: uid, ...campi,
});

/**
 * L'uva, dal nome e dalla zona scelta a mano (o null: non si sa). Il nome di una zona non dice l'uva, nemmeno se la zona non si sa: un Rosso di
 * Montepulciano non è di Montepulciano.
 */
function vitignoDaNome(nome, den, dati) {
  const nelNome = collegaDenominazione(nome, [], dati.indiceDen, dati.indiceVit, dati.mappaDen);
  const zona = den ?? nelNome;
  return collegaVitigno(nome, den, zona && { id: zona.id, sicurezza: 'certo', da: nelNome?.da ?? null, a: nelNome?.a ?? null }, dati.indiceVit);
}

/**
 * Tipologia e vitigno di un vino di cui si è scelta la zona, con le regole del catalogo: il nome chiaro vince, e l'uva della zona non si mette
 * se è dell'altro colore. `nota`: la tipologia che si sapeva, e vale come una categoria di Open Food Facts.
 */
function conZona(nome, d, vit, nota, dati) {
  const uva = vit?.manuale ? dati.mappaVit.get(vit.id) : uvaNelNome(nome, vit, dati);
  const possibile = d.tipologie.includes(nota) && !impossibile(nota, uva) ? nota : null;
  const tipologia = tipologiaDa(possibile ? [categoriaDi(possibile)] : [], nome, d, uva) ?? possibile;
  return { vit: vit?.manuale ? vit : uvaDelVino(nome, vit, tipologia, dati), tipologia };
}

/** den, vit e tipologia di un vino nuovo di cui si è scelta la denominazione o il vitigno. */
export function scelta(nome, { den = null, vit = null, tipologia = null }, dati) {
  if (vit) return { den: null, vit: amano(vit), tipologia };
  const d = dati.mappaDen.get(den);
  const unica = d.tipologie.length === 1 ? d.tipologie[0] : null;
  return { den: amano(den), ...conZona(nome, d, vitignoDaNome(nome, d, dati), tipologia ?? unica, dati) };
}

/**
 * Zona, uva e tipo di un vino a cui si cambia il nome. Quelli scelti a mano restano; gli altri si rifanno dal nome nuovo, come per un vino
 * del catalogo. Il tipo che si sapeva vale come una categoria di Open Food Facts: resta, se il nome non dice un altro colore.
 */
export function rinomina({ den, vit, tipologia }, nome, dati) {
  const trovata = den?.manuale ? null : collegaDenominazione(nome, [], dati.indiceDen, dati.indiceVit, dati.mappaDen);
  const d = dati.mappaDen.get((den?.manuale ? den : trovata)?.id) ?? null;
  const zona = den?.manuale ? den : trovata && { id: trovata.id, sicurezza: fuoriZona(nome, d) ? 'probabile' : trovata.sicurezza };
  if (d) {
    const uva = vit?.manuale ? vit : den?.manuale ? vitignoDaNome(nome, d, dati) : collegaVitigno(nome, d, trovata, dati.indiceVit);
    return { den: zona, ...conZona(nome, d, uva, tipologia, dati) };
  }
  const uva = vit?.manuale ? vit : vitignoDaNome(nome, null, dati);
  const tipo = tipologiaDa(tipologia ? [categoriaDi(tipologia)] : [], nome, null, vit?.manuale ? dati.mappaVit.get(vit.id) : uvaNelNome(nome, uva, dati));
  return { den: zona ?? null, vit: vit?.manuale ? vit : uvaDelVino(nome, uva, tipo, dati), tipologia: tipo };
}

/**
 * I campi da cambiare dopo "Non è questo". `rifiutato`: 'den', 'vit' o null se non c'era niente; `nuova`: { den } o { vit }, null per
 * "Non lo so". Quello che si è rifiutato non torna mai; l'altro, se non è stato scelto a mano, si ricalcola.
 */
export function correzione(vino, rifiutato, nuova, dati) {
  const d = nuova?.den ? dati.mappaDen.get(nuova.den) : null;
  if (nuova?.vit) {
    // Da un'uva bianca non si fa un rosso: lì era sbagliata anche la tipologia.
    const sbagliata = dati.mappaVit.get(nuova.vit).colore === 'bianco' && ['rosso', 'rosato'].includes(vino.tipologia);
    return { ...(rifiutato === 'den' && { den: NESSUNA }), vit: amano(nuova.vit), ...(sbagliata && { tipologia: null }) };
  }
  if (!d && rifiutato === 'vit') return { vit: NESSUNA };
  let vit = vino.vit?.manuale ? vino.vit : vitignoDaNome(vino.nome, d, dati);
  if (rifiutato === 'vit' && vit && !vit.manuale && vit.id === vino.vit?.id) vit = NESSUNA;
  if (!d) return { den: NESSUNA, vit };
  return { den: amano(d.id), ...conZona(vino.nome, d, vit, vino.tipologia, dati) };
}
