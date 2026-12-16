// Ricerca a mano tra denominazioni, vitigni e vini del catalogo. Pura.
import { normalizza } from './testo.js';

const MAX = 20;
const GRUPPI = ['denominazioni', 'vitigni', 'vini'];
const indici = new WeakMap();

// Ogni voce col nome e con tutto il testo cercabile, già normalizzati e con uno spazio davanti:
// così " ros" trova solo gli inizi di parola.
function indiceDi(dati) {
  if (!indici.has(dati)) {
    const riga = (voce, altro) => {
      const nome = ` ${normalizza(voce.nome)}`;
      return { voce, nome, tutto: `${nome} ${altro.map(normalizza).join(' ')}` };
    };
    indici.set(dati, {
      denominazioni: dati.denominazioni.map((d) => riga(d, d.varianti ?? [])),
      vitigni: dati.vitigni.map((v) => riga(v, v.varianti ?? [])),
      vini: dati.catalogo.map((v) => riga(v, [v.marca])),
    });
  }
  return indici.get(dati);
}

/**
 * { denominazioni, vitigni, vini }, al massimo 20 per gruppo, più `altri` con quanti ne restano fuori.
 * Ogni parola scritta deve essere l'inizio di una parola della voce; prima i nomi che iniziano col testo.
 */
export function trova(dati, testo) {
  const t = normalizza(testo);
  const esito = { denominazioni: [], vitigni: [], vini: [], altri: { denominazioni: 0, vitigni: 0, vini: 0 } };
  if (t.length < 2) return esito;
  const parole = t.split(' ').map((p) => ` ${p}`);
  const posto = (r) => (r.nome.startsWith(` ${t}`) ? 0 : r.nome.includes(` ${t}`) ? 1 : 2);
  for (const g of GRUPPI) {
    const trovate = indiceDi(dati)[g].filter((r) => parole.every((p) => r.tutto.includes(p)))
      .map((r) => ({ voce: r.voce, nome: r.nome, posto: posto(r) }))
      .sort((a, b) => a.posto - b.posto || (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0));
    esito[g] = trovate.slice(0, MAX).map((r) => r.voce);
    esito.altri[g] = Math.max(0, trovate.length - MAX);
  }
  return esito;
}
