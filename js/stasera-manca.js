// Perché stasera una delle tre proposte non c'è: la frase che sta al suo posto. Pura.
import { VINO } from './gusto-parole.js';
import { piaciuta } from './gusto-voci.js';
import { sicuriComuni } from './insieme.js';

const AL_CIBO = {
  'carne-rossa': 'alla carne rossa', 'carne-bianca': 'alla carne bianca', pesce: 'al pesce', pizza: 'alla pizza', formaggi: 'ai formaggi', aperitivo: 'all’aperitivo',
};
const NELLA_SPESA = { 'fino-10': 'fino a 10 €', '10-20': 'da 10 a 20 €', 'oltre-20': 'oltre i 20 €' };
/** ' adatto alla pizza', o niente se non si mangia. */
const adatto = (cibo, genere = 'o') => (AL_CIBO[cibo] ? ` adatt${genere} ${AL_CIBO[cibo]}` : '');

/** Se c'è un vino di cui si sa troppo poco, quello che non si trova può essere lui. */
const fine = (dubbio) => (dubbio ? ', che io sappia.' : '.');
const conosci = (profiloDi) => (v) => { const p = profiloDi(v); return { tipologia: p.tipologia ?? v.tipologia, cibi: p.abbinamenti }; };

function inCasa({ perChi, tipologia, cibo }, { vini, lei, profiloDi }) {
  const avete = `In casa non ${lei ? 'avete' : 'hai'}`;
  const bottiglie = vini.filter((v) => v.inCasa > 0).map(conosci(profiloDi));
  if (!bottiglie.length) return `${avete} bottiglie.`;
  // Di una bottiglia senza tipologia o senza scheda non si può dire che non va bene.
  const boh = tipologia ? bottiglie.filter((b) => !b.tipologia) : [];
  const giuste = tipologia ? bottiglie.filter((b) => b.tipologia === tipologia) : bottiglie;
  if (!giuste.length) return `${avete} ${VINO[tipologia].nessuno}${fine(boh.length)}`;
  const colCibo = AL_CIBO[cibo] ? giuste.filter((b) => b.cibi?.includes(cibo)) : giuste;
  if (!colCibo.length) return `${avete} ${tipologia ? VINO[tipologia].nessuno : 'niente'}${adatto(cibo)}${fine(boh.length || giuste.some((b) => !b.cibi))}`;
  // C'erano: se non sono tra le proposte è perché sono lontani dai gusti di qualcuno.
  const n = colCibo.length;
  if (perChi === 'insieme') return n === 1 ? `In casa c’è un vino${adatto(cibo)}, ma non va bene a tutti e due.` : `In casa ci sono ${n} vini${adatto(cibo, 'i')}, ma non vanno bene a tutti e due.`;
  return n === 1 ? `In casa c’è un vino${adatto(cibo)}, ma è lontano dai tuoi gusti.` : `In casa ci sono ${n} vini${adatto(cibo, 'i')}, ma sono lontani dai tuoi gusti.`;
}

function sicuro({ perChi, tipologia, cibo, spesa }, { vociIo, vociAltro, profiloDi }, idee) {
  const insieme = perChi === 'insieme';
  const nessuno = (un, dubbio) => (insieme ? `Non avete ancora ${un} piaciuto a tutti e due` : `Non hai ancora votato ${un} che ti piace`) + fine(dubbio);
  const piaciuti = insieme ? sicuriComuni(vociIo, vociAltro) : vociIo.filter(piaciuta).map((v) => v.vino);
  if (!piaciuti.length) return nessuno('un vino', false);
  const tipi = piaciuti.map((v) => conosci(profiloDi)(v).tipologia);
  if (tipologia && !tipi.includes(tipologia)) return nessuno(VINO[tipologia].un, tipi.some((t) => !t));
  const gia = piaciuti.some((v) => v.id === idee.inCasa?.voce.id); // uno va bene, ma è già la prima proposta
  const tra = `tra i ${tipologia ? VINO[tipologia].tanti : 'vini'} ${insieme ? 'piaciuti a tutti e due' : 'che ti piacciono'} non ne trovo`.replace('tra i spumanti', 'tra gli spumanti');
  const cerco = `${gia ? 'un altro' : 'uno'}${adatto(cibo)}${adatto(cibo) && ','} ${NELLA_SPESA[spesa]}.`;
  return gia ? `Oltre a quello in casa, ${tra} ${cerco}` : `T${tra.slice(1)} ${cerco}`;
}

function esplora({ perChi, tipologia, cibo, spesa }) {
  const genere = tipologia ? 'o' : 'a';
  const cosa = `${tipologia ? `${VINO[tipologia].un} nuovo` : 'una novità'}${adatto(cibo, genere)}${adatto(cibo) && ','} ${NELLA_SPESA[spesa]}`;
  return `Non trovo ${cosa}, ${perChi === 'insieme' ? 'che vada bene a tutti e due' : `vicin${genere} ai tuoi gusti`}.`;
}

/**
 * La frase per una proposta che proposteStasera non ha trovato. `quale`: 'inCasa', 'sicuro' o 'esplora'; le scelte e il contesto sono gli
 * stessi, con in più `lei`, l'altra persona della casa o null; `idee`: quello che proposteStasera ha trovato.
 */
export const percheManca = (quale, scelte, ctx, idee = {}) => ({ inCasa, sicuro, esplora })[quale](scelte, ctx, idee);
