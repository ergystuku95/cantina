// Il gusto di una persona: quanto le somiglia un vino e perché, cosa preferisce, cosa può ancora scoprire. Pura.
import {
  maBocciata, percheAssaggiato, percheBocciati, percheDiverso, percheGemello, percheMeta, percheSoloInMedia, percheVicino, piuSimile,
} from './gusto-parole.js';
import { iPiu, media, piaciuta, profiloPreferito, punteggio, punteggioMassimo } from './gusto-voci.js';
import { modelloScheda, tipologiaDi } from './modello-scheda.js';
import { VOTI } from './vocabolario.js';

export { frasiGusto } from './gusto-frasi.js';
export { profiloCerto, profiloPreferito, punteggio, ultimiAssaggi, valoriAssaggio, vociDi } from './gusto-voci.js';

/**
 * Tarate sui vini veri di dati/ con persone inventate. Un punto di differenza in media (0,75) è già lontano; vicino è circa mezzo punto.
 * `bonus` e `malus` sono meno di metà della fascia di mezzo: spostano un caso di confine, non uno netto. `simile`: due vini che si
 * somigliano davvero, al massimo due punti in tutto; `identico`: al massimo uno.
 */
export const SOGLIE = { vicino: 0.865, daProvare: 0.76, bonus: 0.03, malus: 0.05, simile: 0.865, identico: 0.93, minimoTotale: 5, minimoTipologia: 3 };

const livelloDi = (punti) => (punti >= SOGLIE.vicino ? 'vicino' : punti >= SOGLIE.daProvare ? 'da-provare' : 'lontano');
// Di un vino già assaggiato si sa il voto, che vale più di un calcolo.
const PUNTI_VOTO = { adoro: 1, 'mi-piace': 0.95, 'cosi-cosi': SOGLIE.daProvare, no: 0 };

/** Quanti assaggi mancano per dire qualcosa di una tipologia: { mancano, dellaTipologia }, zero se bastano. */
export function quantiMancano(voci, tipologia) {
  const dellaTipologia = Math.max(0, SOGLIE.minimoTipologia - voci.filter((v) => v.tipologia === tipologia).length);
  return { mancano: Math.max(SOGLIE.minimoTotale - voci.length, dellaTipologia, 0), dellaTipologia };
}

// Le voci con la stessa denominazione o la stessa uva del vino. In una denominazione larga come "Toscana" ci sta dentro di tutto: non conta.
const stessa = (vino, campo) => (v) => !!vino?.[campo]?.id && v.vino[campo]?.id === vino[campo].id && !v[campo]?.larga;
function parenti(vino, voci) {
  const tutte = voci.filter((v) => stessa(vino, 'den')(v) || stessa(vino, 'vit')(v));
  if (tutte.some(piaciuta)) return { spinta: SOGLIE.bonus, bocciata: null };
  const [bocciata = null] = [...tutte].sort((a, b) => VOTI[a.assaggio.voto] - VOTI[b.assaggio.voto]);
  return { spinta: bocciata ? -SOGLIE.malus : 0, bocciata };
}

// Di questa tipologia non è piaciuto niente, o di quelli piaciuti si sa troppo poco: lontano se somiglia a uno bocciato, da provare se
// somiglia a un "così così". Se è diverso è da provare, ma solo se non è piaciuto niente davvero.
function senzaPreferiti(profilo, vino, voci) {
  const spinta = parenti(vino, voci).bocciata ? SOGLIE.malus : 0;
  const simile = (elenco) => piuSimile(elenco, profilo.palato, SOGLIE.simile - spinta);
  const bocciato = simile(voci.filter((v) => v.assaggio.voto === 'no'));
  if (bocciato) return { livello: 'lontano', punteggio: 1 - bocciato.quanto, perche: percheBocciati(profilo, voci, bocciato.voce) };
  const cosiCosi = simile(voci);
  if (cosiCosi) return { livello: 'da-provare', punteggio: SOGLIE.daProvare, perche: percheBocciati(profilo, voci, cosiCosi.voce) };
  const vicinanza = piuSimile(voci, profilo.palato)?.quanto;
  if (vicinanza === undefined || voci.some(piaciuta)) return { livello: 'sconosciuto' };
  // Più è diverso meglio è, ma senza un vino piaciuto non si può dire "vicino".
  return { livello: 'da-provare', punteggio: SOGLIE.daProvare + (SOGLIE.vicino - SOGLIE.daProvare) * (1 - vicinanza), perche: percheBocciati(profilo, voci, null) };
}

/**
 * Quanto un vino è nei gusti di chi ha dato `voci` (vociDi). `profilo` viene da profiloCerto, se no una tipologia indovinata passa per vera;
 * `vino` ha `id`, `den` e `vit`, se ci sono.
 * { livello: 'vicino' | 'da-provare' | 'lontano', punteggio, perche }, con `assaggiato: true` se è il suo voto;
 * { livello: 'pochi', mancano, dellaTipologia } con pochi assaggi; { livello: 'sconosciuto' } se la scheda non c'è, se non si sa la
 * tipologia, o se di com'erano i vini piaciuti si sa troppo poco.
 */
export function perTe(profilo, vino, voci) {
  const sua = vino?.id != null && voci.find((v) => v.vino.id === vino.id);
  if (sua) {
    const punti = PUNTI_VOTO[sua.assaggio.voto];
    return { livello: livelloDi(punti), punteggio: punti, perche: percheAssaggiato(sua), assaggiato: true };
  }
  if (!profilo.palato) return { livello: 'sconosciuto' };
  const { palato, tipologia } = profilo;
  const mancano = quantiMancano(voci, tipologia);
  if (mancano.mancano) return { livello: 'pochi', ...mancano };
  const sue = voci.filter((v) => v.tipologia === tipologia);
  const piaciute = sue.filter(piaciuta);
  const piuVicino = piuSimile(piaciute, palato);
  if (!piuVicino) return senzaPreferiti(profilo, vino, sue);
  // Nella media entrano tutti i vini piaciuti; da prova fanno solo quelli di cui si sa abbastanza (piuSimile).
  const preferito = profiloPreferito(sue, tipologia);
  const { spinta, bocciata } = parenti(vino, sue);
  const simile = piuVicino.quanto >= SOGLIE.simile ? piuVicino.voce : null;
  const peggio = piuSimile(sue.filter((v) => !piaciuta(v)), palato, SOGLIE.identico);
  const bocciato = peggio?.quanto >= piuVicino.quanto ? peggio.voce : null; // alla pari conta quello bocciato
  const pari = bocciato && peggio.quanto === piuVicino.quanto;
  const daPiaciuto = piuVicino.quanto >= SOGLIE.identico && (!bocciato || (pari && bocciato.assaggio.voto !== 'no'));
  const diversi = piaciute.filter((v) => (punteggio(palato, v.valori) ?? punteggioMassimo(palato, v.valori)) < SOGLIE.simile);
  // Decide la media, ma non contro i vini: "vicino" ne vuole uno piaciuto che somigli davvero, e il gemello di uno bocciato non lo è mai. Il
  // gemello di uno piaciuto non è mai lontano, nemmeno se lo è altrettanto di un "così così"; e nemmeno quello che somiglia a tutti.
  const inMedia = Math.min(1, Math.max(daPiaciuto || (!bocciato && !diversi.length) ? SOGLIE.daProvare : 0, punteggio(palato, preferito) + spinta));
  const punti = simile && !bocciato ? inMedia : Math.min(inMedia, SOGLIE.vicino - 0.01);
  const livello = livelloDi(punti);
  if (bocciato) {
    const siSa = iPiu(piaciute, (v) => punteggio(palato, v.valori) !== null);
    return { livello, punteggio: punti, perche: percheGemello(bocciato, tipologia, { pari: pari ? piuVicino.voce : null, siSa }) };
  }
  const quasiTutti = iPiu(piaciute, (v) => diversi.includes(v));
  // Se somiglia a tutti quelli piaciuti si dice, anche quando l'uva bocciata lo ferma a "da provare".
  const buono = livello === 'vicino' || !diversi.length;
  const perche = buono ? percheVicino(profilo, simile, preferito)
    : daPiaciuto ? percheMeta(simile, tipologia)
      : !simile && quasiTutti && inMedia >= SOGLIE.vicino ? percheSoloInMedia(profilo, piuVicino.voce)
        : percheDiverso(profilo, piaciute, { simile, quasiTutti, piuVicino: piuVicino.voce });
  const ma = bocciata ? maBocciata(bocciata, stessa(vino, 'den')(bocciata) ? 'denominazione' : 'uva', buono) : '';
  return { livello, punteggio: punti, perche: perche + ma };
}

// ── Il mio gusto ──
const MINIMO_PREFERITI = 2; // con un vino solo è piaciuto quel vino, non la zona o l'uva
/** Le denominazioni e i vitigni certi che piacciono di più, al massimo tre per elenco: { id, nome, vini }. */
export function preferiti(voci) {
  const migliori = (campo) => {
    const gruppi = new Map();
    for (const v of voci) {
      const voce = v.sicuri[campo];
      if (voce) gruppi.set(voce.id, { voce, g: [...(gruppi.get(voce.id)?.g ?? []), v] });
    }
    return [...gruppi.values()].map(({ voce, g }) => ({ voce, voto: media(g.map((v) => VOTI[v.assaggio.voto])), g }))
      .filter((x) => x.voto > 0 && x.g.filter(piaciuta).length >= MINIMO_PREFERITI)
      .sort((a, b) => b.voto - a.voto || b.g.length - a.g.length || a.voce.nome.localeCompare(b.voce.nome, 'it')).slice(0, 3)
      .map(({ voce: { id, nome }, g }) => ({ id, nome, vini: g.map((v) => v.vino) }));
  };
  return { denominazioni: migliori('den'), vitigni: migliori('vit') };
}

/** Quante denominazioni, regioni e vitigni diversi ha provato di sicuro. */
export function scoperte(voci) {
  const diversi = (valore) => new Set(voci.map((v) => valore(v.sicuri)).filter(Boolean)).size;
  return { denominazioni: diversi((s) => s.den?.id), regioni: diversi((s) => s.den?.regione), vitigni: diversi((s) => s.vit?.id) };
}

// ── Cosa si può proporre ──
function quantiNelCatalogo(dati) {
  const conti = new Map();
  for (const v of dati.catalogo) {
    const t = tipologiaDi(v, dati);
    for (const campo of ['den', 'vit']) if (v[campo]) { const k = `${campo} ${v[campo].id} ${t && !t.indovinata ? t.id : '?'}`; conti.set(k, (conti.get(k) ?? 0) + 1); }
  }
  return (tipo, id, tipologia) => (conti.get(`${tipo} ${id} ${tipologia}`) ?? 0) + (conti.get(`${tipo} ${id} ?`) ?? 0);
}

const COLORI = { bianco: 'bianco', rosso: 'rosso', rosato: 'rosso' };
function calcolaCandidati(dati) {
  const quanti = quantiNelCatalogo(dati);
  const voce = (tipo, x, tipologia, den, vit) => {
    const { profilo } = modelloScheda([tipo, x.id, tipologia], { dati, vini: [] });
    return { tipo, id: x.id, nome: x.nome, tipologia, profilo, quanti: quanti(tipo, x.id, tipologia), den, vit };
  };
  const uva = (d, tipologia) => {
    const v = dati.mappaVit.get(d.vitignoPrincipale);
    return v && v.colore === (COLORI[tipologia] ?? v.colore) ? { id: v.id } : null; // in un Offida rosso non c'è il Pecorino
  };
  return [
    ...dati.denominazioni.filter((d) => !d.larga).flatMap((d) => d.tipologie.filter((t) => d.schede?.[t]).map((t) => voce('den', d, t, { id: d.id }, uva(d, t)))),
    ...dati.vitigni.filter((v) => v.righe?.some((r) => r.zona === null)).map((v) => voce('vit', v, v.colore, null, { id: v.id })),
  ];
}

const gia = new WeakMap();
/**
 * Le denominazioni e i vitigni che si possono proporre, calcolati una volta sola: { tipo: 'den' | 'vit', id, nome, tipologia, profilo, quanti,
 * den, vit }. `quanti`: i vini del catalogo, più o meno quanto è facile trovarlo; `den` e `vit` ({ id } o null) come in un vino.
 */
export function candidati(dati) {
  if (!gia.has(dati)) gia.set(dati, calcolaCandidati(dati));
  return gia.get(dati);
}

/** Il giudizio su un candidato. Il suo id non è quello di un vino della casa. */
export const perTeNovita = ({ profilo, den, vit }, voci) => perTe(profilo, { den, vit }, voci);

/** Solo quelli mai assaggiati da chi ha dato `voci`. Un'uva è già assaggiata anche dentro la denominazione che ne è fatta, se il colore è il suo. */
export function maiAssaggiati(elenco, voci) {
  const dentro = (v, c) => v.den?.vitignoPrincipale === c.id && (COLORI[v.tipologia] ?? c.tipologia) === c.tipologia;
  return elenco.filter((c) => !voci.some((v) => v.vino[c.tipo]?.id === c.id || (c.tipo === 'vit' && dentro(v, c))));
}

/** Senza i vitigni che hanno nell'elenco una denominazione fatta con loro: sarebbe due volte lo stesso vino. */
export function senzaDoppioni(elenco) {
  const chiave = (c) => `${c.vit?.id} ${c.tipologia}`;
  const uve = new Set(elenco.filter((c) => c.tipo === 'den').map(chiave));
  return elenco.filter((c) => c.tipo === 'den' || !uve.has(chiave(c)));
}

const alPasso = (punti) => Math.round(punti * 20); // passi di 0,05: di meno, in bocca, non si sente
/** L'ordine delle proposte con un `punteggio`: prima il gusto; quasi pari, prima quelle che si trovano di più; poi per nome. */
export const perGusto = (a, b) => alPasso(b.punteggio) - alPasso(a.punteggio) || b.quanti - a.quanti || a.nome.localeCompare(b.nome, 'it');
