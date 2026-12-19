// Ricerca a mano tra i vini della casa, le denominazioni, i vitigni e i vini del catalogo. Pura.
import { codiceScritto, trovaPerCodice } from './codici.js';
import { normalizza } from './testo.js';
import { nellaCasa } from './vini-casa.js';

const MAX = 20;
const GRUPPI = ['nostri', 'denominazioni', 'vitigni', 'vini'];
const indici = new WeakMap();

// Ogni voce col nome e con tutto il testo cercabile, già normalizzati e con uno spazio davanti:
// così " ros" trova solo gli inizi di parola.
function riga(voce, altro) {
  const nome = ` ${normalizza(voce.nome)}`;
  return { voce, nome, tutto: `${nome} ${altro.map(normalizza).join(' ')}` };
}
// Quelli della casa si trovano anche col nome che hanno nel catalogo: è quello scritto sulla bottiglia.
function rigaNostra(v, dati) {
  const voce = dati.perCodice.get(v.codice);
  return riga(v, [v.produttore, voce?.nome, voce?.marca]);
}
function indiceDi(dati) {
  if (!indici.has(dati)) {
    indici.set(dati, {
      denominazioni: dati.denominazioni.map((d) => riga(d, d.varianti ?? [])),
      vitigni: dati.vitigni.map((v) => riga(v, v.varianti ?? [])),
      vini: dati.catalogo.map((v) => riga(v, [v.marca])),
    });
  }
  return indici.get(dati);
}

/**
 * { nostri, denominazioni, vitigni, vini }, al massimo 20 per gruppo, più `altri` con quanti ne restano fuori.
 * `nostri`: i vini della casa; la stessa bottiglia non si ripete tra quelli del catalogo.
 * Un codice a barre trova solo la sua bottiglia. Se no ogni parola scritta deve essere l'inizio di una parola della voce; prima i nomi che iniziano col testo.
 */
export function trova(dati, testo, nostri = []) {
  const t = normalizza(testo);
  const esito = { nostri: [], denominazioni: [], vitigni: [], vini: [], altri: { nostri: 0, denominazioni: 0, vitigni: 0, vini: 0 } };
  if (t.length < 2) return esito;
  const codice = codiceScritto(testo);
  if (codice) {
    const nostro = nellaCasa(codice, nostri);
    const voce = trovaPerCodice(codice, dati.perCodice);
    return { ...esito, ...(nostro ? { nostri: [nostro] } : voce && { vini: [voce] }) };
  }
  const parole = t.split(' ').map((p) => ` ${p}`);
  const posto = (r) => (r.nome.startsWith(` ${t}`) ? 0 : r.nome.includes(` ${t}`) ? 1 : 2);
  const codici = new Set(nostri.map((v) => v.codice));
  const indice = { ...indiceDi(dati), nostri: nostri.map((v) => rigaNostra(v, dati)) };
  for (const g of GRUPPI) {
    const trovate = indice[g].filter((r) => parole.every((p) => r.tutto.includes(p)) && !(g === 'vini' && codici.has(r.voce.codice)))
      .map((r) => ({ voce: r.voce, nome: r.nome, posto: posto(r) }))
      .sort((a, b) => a.posto - b.posto || (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0));
    esito[g] = trovate.slice(0, MAX).map((r) => r.voce);
    esito.altri[g] = Math.max(0, trovate.length - MAX);
  }
  return esito;
}
