// Quanti assaggi mancano prima che l'app dica cosa piace, e come si dice: per uno solo e per tutti e due. Pura.
import { quantiMancano, SOGLIE } from './gusto.js';
import { ancora, servono, VINO } from './gusto-parole.js';
import { conPreposizione } from './persone.js';
import { TIPOLOGIE } from './vocabolario.js';

const somma = (numeri) => numeri.reduce((a, b) => a + b, 0);

/**
 * Quanti assaggi mancano perché di una tipologia, quale che sia, si possa parlare per tutte le `persone` (le voci di ognuna):
 * { mancano, aTesta, dellaTipologia, tipologia }, o null se bastano già. `aTesta`: quanti a ciascuna, null se si possono dividere in più modi;
 * `dellaTipologia`: quanti devono essere di una stessa tipologia, zero se vanno bene tutti i vini; `tipologia`: quale, o null se non è una sola:
 * con le altre ne servirebbero di più.
 */
function quantiATutti(persone) {
  const vie = TIPOLOGIE.map((tipologia) => {
    const conti = persone.map((voci) => quantiMancano(voci, tipologia));
    const aTesta = conti.map((x) => x.mancano);
    return { tipologia, aTesta, mancano: somma(aTesta), dellaTipologia: somma(conti.map((x) => x.dellaTipologia)) };
  });
  const mancano = Math.min(...vie.map((x) => x.mancano));
  if (!mancano) return null;
  // Le tipologie con cui si arriva prima. Se una ha già i suoi vini che vino è non importa: mancano solo di numero.
  const [prima, ...pari] = vie.filter((x) => x.mancano === mancano).sort((a, b) => a.dellaTipologia - b.dellaTipologia);
  return {
    mancano, dellaTipologia: prima.dellaTipologia, tipologia: pari.length ? null : prima.tipologia,
    aTesta: pari.every((x) => x.aTesta.every((n, i) => n === prima.aTesta[i])) ? prima.aTesta : null,
  };
}

/** 'Servono ancora 3 assaggi, almeno 2 di vini rossi.', o null se bastano già. */
export function mancanoATe(voci) {
  const x = quantiATutti([voci]);
  if (!x) return null;
  return x.tipologia || !x.dellaTipologia ? servono(x, x.tipologia) : `${ancora(x.mancano)}, e in tutto almeno ${SOGLIE.minimoTipologia} dello stesso tipo.`;
}

/**
 * Lo stesso per tutti e due: { testo: 'Vi mancano ancora 3 assaggi, tutti di Dora.', nota }, o null se bastano già. `nota`: che vini devono
 * essere, null se vanno bene tutti.
 */
export function mancanoAVoi(vociIo, vociAltro, nomeAltro) {
  const x = quantiATutti([vociIo, vociAltro]);
  if (!x) return null;
  const { mancano: n, aTesta, tipologia, dellaTipologia } = x;
  const diLei = conPreposizione(nomeAltro).di;
  const tuoi = (quanti) => (quanti === 1 ? 'tuo' : 'tuoi');
  const [io, altro] = aTesta ?? [];
  const diChi = !aTesta ? '' : io && altro ? `: ${io} ${tuoi(io)} e ${altro} ${diLei}` : `, ${n > 1 ? 'tutti ' : ''}${io ? tuoi(io) : diLei}`;
  const quali = () => (n === 1 ? `Se è ${VINO[tipologia].un}, basta quello.` : `Se sono ${VINO[tipologia].tanti}, bastano questi.`);
  return {
    testo: `${n === 1 ? 'Vi manca ancora 1 assaggio' : `Vi mancano ancora ${n} assaggi`}${diChi}.`,
    nota: !dellaTipologia ? null : tipologia ? quali()
      : `In tutto ne servono ${SOGLIE.minimoTotale} a testa, e almeno ${SOGLIE.minimoTipologia} dello stesso tipo per tutti e due.`,
  };
}
