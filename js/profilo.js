// Profilo al palato di una bottiglia: sceglie la scheda da mostrare e dice da dove viene.
// Funzione pura, usabile nel browser e in Node.
import { biancoDiUvaRossa, tipologiaDa, zonaMossa } from './collega.js';

const CAMPI = ['palato', 'profumi', 'parole', 'abbinamenti', 'temperatura', 'prezzo', 'provaAnche', 'fonti'];

function completo(tip, scheda, origine, avviso) {
  const p = { stato: 'completo', tipologia: tip };
  for (const k of CAMPI) p[k] = scheda[k];
  return { ...p, origine, avviso };
}

// Questi sull'etichetta si scrivono sempre: se il nome non li dice, il vino è fermo.
const SI_SCRIVONO = ['rosato', 'spumante', 'dolce'];
/**
 * La tipologia di un vino e da dove si sa: { id, da } o null. `da`: 'dati', 'unica' (la zona ne fa una sola), 'nome', 'uva', 'comune' (la
 * più comune della zona, e il resto di solito è scritto), 'caso' (nessun indizio, è la prima possibile). `den` e `vit`: le voci dei dati, o null.
 */
export function tipologiaDedotta({ tipologia, nome }, den, vit) {
  if (tipologia) return { id: tipologia, da: 'dati' };
  // Il nome vale anche se la zona quel vino non lo fa: la bottiglia c'è, è la zona a essere dubbia.
  const detta = tipologiaDa([], nome ?? '', den, vit);
  if (den?.tipologie.length === 1 && (detta ?? den.tipologie[0]) === den.tipologie[0]) return { id: den.tipologie[0], da: 'unica' };
  if (detta) return { id: detta, da: 'nome' };
  const colore = vit && !biancoDiUvaRossa(nome ?? '', vit) ? vit.colore : null;
  if (!den) return colore ? { id: colore, da: 'uva' } : null;
  // "Secco" su un Pantelleria: il dolce non è.
  const secco = /\bsecc[oa]\b/i.test(nome ?? '');
  const tipologie = secco && den.tipologie.length > 1 ? den.tipologie.filter((t) => t !== 'dolce') : den.tipologie;
  const mossa = zonaMossa({ tipologie });
  // Dove si fanno soprattutto spumanti o dolci la prima uva è la loro, e non dice che il vino è fermo (Glera, Zibibbo); le altre sì (Noto Nero d'Avola).
  const diceIlColore = colore && (!mossa || den.vitigni?.indexOf(vit.id) > 0);
  if (diceIlColore && tipologie.includes(colore)) return { id: colore, da: 'uva' };
  const ferme = tipologie.filter((t) => !SI_SCRIVONO.includes(t));
  // Tra spumante e dolce non si sceglie: un Asti o un Brachetto possono essere l'uno o l'altro, se il nome non lo dice.
  const comune = mossa ? ferme.length > 0 : ferme.length === 1 && ferme[0] === tipologie[0];
  return { id: tipologie[0], da: comune ? 'comune' : 'caso' };
}

export function profiloBottiglia(v, mappaDen, mappaVit) {
  const den = (v.den && mappaDen.get(v.den.id)) || null;
  const vit = (v.vit && mappaVit.get(v.vit.id)) || null;
  const tip = tipologiaDedotta(v, den, vit)?.id ?? null;

  // Il vitigno vale solo con righe e solo se il suo colore è la tipologia della bottiglia.
  const righe = vit && vit.righe?.length > 0 && tip === vit.colore ? vit.righe : null;
  const riga = (regione) => (righe
    ? (regione && righe.find((r) => r.regioni?.includes(regione))) || righe.find((r) => r.zona === null) || null
    : null);
  const daVitigno = (r, avviso) => completo(tip, r, { tipo: 'vitigno', nome: r.etichetta }, avviso);
  const daDen = (avviso) => completo(tip, den.schede[tip], { tipo: 'denominazione', nome: den.nome }, avviso);
  const schedaDen = den?.schede?.[tip];

  if (den) {
    if (!den.larga && schedaDen) return daDen(null);
    const r = riga(den.regione);
    if (den.larga && r) return daVitigno(r, null);
    if (schedaDen) return daDen('Profilo generico: dipende dal vitigno');
    if (!den.larga && r) {
      return daVitigno(r, `La scheda di ${den.nome} è in arrivo: questo è il profilo tipico del vitigno`);
    }
    return {
      stato: 'in-arrivo',
      base: {
        nome: den.nome, tipo: den.tipo, regione: den.regione,
        vitigni: (den.vitigni ?? []).map((id) => mappaVit.get(id)?.nome).filter(Boolean),
      },
    };
  }
  const r = riga(null);
  if (r) return daVitigno(r, null);
  return { stato: 'sconosciuto' };
}
