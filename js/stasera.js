// "Cosa beviamo stasera?": un vino che c'è in casa, uno sicuro da comprare, uno mai assaggiato. Pura.
import { maiAssaggiati, perGusto, perTe, perTeNovita } from './gusto.js';
import { piaciuta } from './gusto-voci.js';
import { sicuriComuni } from './insieme.js';
import { perchePropongo } from './stasera-parole.js';
import { SPESE } from './vocabolario.js';

// ── La spesa ──
// Un prezzo è giusto con gli estremi compresi; una fascia se ha in comune con la spesa più di un punto.
const nellaSpesa = ([da, a], [minimo, massimo]) => (da === a ? da >= minimo && a <= massimo : Math.min(a, massimo) > Math.max(da, minimo));
/** Quanto costa e dove: { prezzo, dove }. Il prezzo pagato vale da solo; se non c'è, la fascia della scheda. null se è fuori dalla `spesa`. */
function costo(vino, profilo, spesa = [0, Infinity]) {
  if (typeof vino.prezzo === 'number') return nellaSpesa([vino.prezzo, vino.prezzo], spesa) ? { prezzo: vino.prezzo, dove: null } : null;
  const dove = ['supermercato', 'enoteca'].find((d) => profilo.prezzo?.[d] && nellaSpesa(profilo.prezzo[d], spesa));
  return dove ? { prezzo: profilo.prezzo[dove], dove } : null;
}

// ── L'ordine ──
// Prima chi ha un giudizio di tutti quelli che bevono, poi chi non ce l'ha ancora, in fondo i "così così".
const gruppo = ({ persone }) => (persone.some((p) => p.voce?.assaggio.voto === 'cosi-cosi') ? 9 : persone.filter((p) => !('punteggio' in p.giudizio)).length);
// Solo quelli che si sanno: se di uno non si sa ancora il gusto, si sceglie con quello dell'altro.
const punti = ({ persone }) => { const noti = persone.map((p) => p.giudizio.punteggio).filter((n) => n !== undefined); return noti.length ? noti : [0]; };
const chiave = ({ voce }) => `${voce.tipo} ${voce.id} ${voce.tipologia}`;
const sempreUguale = (a, b) => a.voce.nome.localeCompare(b.voce.nome, 'it') || chiave(a).localeCompare(chiave(b)); // due vini possono avere lo stesso nome
const somma = (numeri) => numeri.reduce((s, n) => s + n, 0);
const perGiudizio = (a, b) => gruppo(a) - gruppo(b) || Math.min(...punti(b)) - Math.min(...punti(a)) || somma(punti(b)) - somma(punti(a)) || sempreUguale(a, b);
const comeNovita = (x) => ({ ...x.voce, punteggio: Math.min(...punti(x)) });
const perNovita = (a, b) => gruppo(a) - gruppo(b) || perGusto(comeNovita(a), comeNovita(b)) || sempreUguale(a, b);

/**
 * Le proposte per stasera: { inCasa, sicuro, esplora }, sempre tre vini diversi. Ognuna è null o { voce, perche, prezzo, dove, giudizi }:
 * `voce` è il vino, o il candidato per `esplora`; `prezzo` quello pagato o la fascia [da, a], null se non si sa; `dove` 'supermercato' o
 * 'enoteca' per una fascia; `giudizi` { io, altro } come li dà `perTe`, `altro` null se `perChi` è 'io'.
 * scelte: { perChi: 'io' | 'insieme', tipologia (null: tutte), cibo, spesa }. ctx: { vini, vociIo, vociAltro, candidati, profiloDi(vino) } e,
 * se servono, `tipologiaDi(vino)` per i vini senza scheda e `nomeAltro`.
 */
export function proposteStasera({ perChi, tipologia, cibo, spesa }, { vini, vociIo, vociAltro, candidati, profiloDi, tipologiaDi = null, nomeAltro = null }) {
  const insieme = perChi === 'insieme';
  const chi = insieme ? [vociIo, vociAltro] : [vociIo];
  const limiti = SPESE[spesa];

  // Ogni vino col giudizio di chi beve; `voce`, il suo assaggio di quel vino, se c'è.
  const vino = (v) => {
    const profilo = profiloDi(v) ?? {};
    return { voce: v, profilo, persone: chi.map((voci) => ({ voci, giudizio: perTe(profilo, v, voci), voce: voci.find((x) => x.vino.id === v.id) ?? null })) };
  };
  const novita = (c) => ({ voce: c, profilo: c.profilo, persone: chi.map((voci) => ({ voci, giudizio: perTeNovita(c, voci), voce: null })) });

  const tipologiaVino = (v, profilo) => profilo.tipologia ?? tipologiaDi?.(v) ?? v.tipologia ?? null;
  const adatto = ({ voce, profilo, persone }) => (!tipologia || tipologiaVino(voce, profilo) === tipologia)
    && (cibo === 'niente' || !!profilo.abbinamenti?.includes(cibo)) && persone.every((p) => p.giudizio.livello !== 'lontano');
  const nelPrezzo = ({ voce, profilo }) => costo(voce, profilo, limiti) !== null;

  const proposta = (x, conSpesa) => {
    if (!x) return null;
    const [io, altro = null] = x.persone;
    return {
      voce: x.voce, perche: perchePropongo({ cibo, profilo: x.profilo, io, altro, nomeAltro }),
      ...(costo(x.voce, x.profilo, conSpesa ? limiti : undefined) ?? { prezzo: null, dove: null }), giudizi: { io: io.giudizio, altro: altro?.giudizio ?? null },
    };
  };

  const inCasa = vini.filter((v) => v.inCasa > 0).map(vino).filter(adatto).sort(perGiudizio)[0];
  const piaciuti = insieme ? sicuriComuni(vociIo, vociAltro) : vociIo.filter(piaciuta).map((v) => v.vino);
  const sicuro = piaciuti.filter((v) => v.id !== inCasa?.voce.id).map(vino).filter((x) => adatto(x) && nelPrezzo(x)).sort(perGiudizio)[0];
  // Né i vini già proposti né l'uva di cui sono fatti: sarebbe due volte la stessa cosa.
  const proposti = [inCasa, sicuro].filter(Boolean).map(({ voce }) => {
    const zona = candidati.find((c) => c.tipo === 'den' && c.id === voce.den?.id);
    return { vino: voce, den: zona?.vit ? { vitignoPrincipale: zona.vit.id } : null };
  });
  const esplora = maiAssaggiati(candidati, [...chi.flat(), ...proposti]).map(novita).filter((x) => adatto(x) && nelPrezzo(x)).sort(perNovita)[0];
  return { inCasa: proposta(inCasa, false), sicuro: proposta(sicuro, true), esplora: proposta(esplora, true) };
}
