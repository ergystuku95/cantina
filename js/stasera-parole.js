// Perché una delle proposte di stasera: prima il cibo, poi il gusto, di uno o di tutti e due. Pura.
import { percheSomiglia, piuSimile } from './gusto-parole.js';
import { fascia, piaciuta } from './gusto-voci.js';
import { SOGLIE } from './gusto.js';
import { maiuscola } from './italiano.js';
import { VOTI } from './vocabolario.js';

const COL_CIBO = {
  'carne-rossa': 'con la carne rossa', 'carne-bianca': 'con la carne bianca', pesce: 'con il pesce', pizza: 'con la pizza', formaggi: 'con i formaggi',
  aperitivo: 'per l’aperitivo',
};

/** 'a Dora', 'ad Anna', 'di Dora', o 'all’altra persona' se il nome non c'è. */
function conPreposizione(nome) {
  if (!nome) return { soggetto: 'l’altra persona', a: 'all’altra persona', di: 'dell’altra persona', per: 'per l’altra persona' };
  return { soggetto: nome, a: `${/^[aàá]/i.test(nome) ? 'ad' : 'a'} ${nome}`, di: `di ${nome}`, per: `per ${nome}` };
}

// Quando non si può dire: mancano gli assaggi, la tipologia del vino, la sua scheda, o qualcosa da confrontare.
function nonSiSa({ livello }, { stato, palato }, piacera) {
  if (livello === 'pochi') return `Ancora pochi assaggi per dire se ${piacera}.`;
  if (stato === 'tipologia-incerta') return `Non so se è un rosso, un bianco o altro, quindi non so dire se ${piacera}.`;
  return palato ? `Non so ancora dire se ${piacera}.` : `La scheda di questo vino non c’è ancora: non so dire se ${piacera}.`;
}
const siSa = ({ giudizio }) => 'punteggio' in giudizio;
// 'adoro', 'mi-piace', 'cosi-cosi' se l'ha assaggiato, se no 'vicino' o 'da-provare'.
const detto = ({ giudizio, voce }) => voce?.assaggio.voto ?? giudizio.livello;

const MIO = { adoro: 'tu lo adori', 'mi-piace': 'a te piace', 'cosi-cosi': 'a te è sembrato così così', vicino: 'è vicino ai tuoi gusti', 'da-provare': 'per te è da provare' };
const suo = (d, n) => ({
  adoro: `${n.soggetto} lo adora`, 'mi-piace': `${n.a} piace`, 'cosi-cosi': `${n.a} è sembrato così così`, vicino: `è vicino ai gusti ${n.di}`,
  'da-provare': `${n.per} è da provare`,
})[d];
const TUTTI = {
  adoro: 'Lo adorate tutti e due.', 'mi-piace': 'Piace a tutti e due.', 'cosi-cosi': 'A tutti e due è sembrato così così.',
  vicino: 'È vicino ai gusti di tutti e due.', 'da-provare': 'È da provare per tutti e due.',
};

/** I vini piaciuti a tutti e due, come voci: il voto è il più basso dei due, e i tratti solo quelli che hanno sentito uguali. */
function piaciutiATuttiEDue(vociIo, vociAltro) {
  return vociIo.filter(piaciuta).flatMap((mia) => {
    const sua = vociAltro.find((v) => v.vino.id === mia.vino.id && piaciuta(v));
    if (!sua) return [];
    const uguale = (c) => mia.valori[c] !== null && sua.valori[c] !== null && fascia(mia.valori[c]) === fascia(sua.valori[c]);
    const valori = Object.fromEntries(Object.keys(mia.valori).map((c) => [c, uguale(c) ? mia.valori[c] : null]));
    const { assaggio } = VOTI[mia.assaggio.voto] < VOTI[sua.assaggio.voto] ? mia : sua;
    return [{ ...mia, valori, assaggio }];
  });
}

function perTuttiEDue(profilo, io, altro, nomeAltro) {
  const n = conPreposizione(nomeAltro);
  if (!siSa(io) && !siSa(altro)) return nonSiSa(io.giudizio.livello === 'pochi' ? io.giudizio : altro.giudizio, profilo, 'vi piacerà');
  if (!siSa(altro)) return `${maiuscola(MIO[detto(io)])}. ${nonSiSa(altro.giudizio, profilo, `piacerà ${n.a}`)}`;
  if (!siSa(io)) return `${maiuscola(suo(detto(altro), n))}. ${nonSiSa(io.giudizio, profilo, 'ti piacerà')}`;
  const [mio, dellAltro] = [detto(io), detto(altro)];
  if (mio === 'vicino' && dellAltro === 'vicino') {
    const simile = piuSimile(piaciutiATuttiEDue(io.voci, altro.voci).filter((v) => v.tipologia === profilo.tipologia), profilo.palato, SOGLIE.simile);
    return (simile && percheSomiglia(profilo, simile.voce, { chi: 'vi' })) ?? TUTTI.vicino;
  }
  if (mio === dellAltro) return TUTTI[mio];
  if ([io, altro].every((x) => x.voce && piaciuta(x.voce))) return TUTTI['mi-piace'];
  const seconda = suo(dellAltro, n);
  const discordi = [mio, dellAltro].includes('cosi-cosi') && ![mio, dellAltro].includes('da-provare');
  return `${maiuscola(MIO[mio])}, ${discordi ? 'ma' : seconda.startsWith('è') ? 'ed' : 'e'} ${seconda}.`;
}

/**
 * 'Va bene con la pizza. Rosso leggero e poco tannico, come «Pinot nero», che hai adorato.' `io` e `altro`: { giudizio, voce, voci }, dove
 * `voce` è il suo assaggio di questo vino, se c'è; `altro` è null se si sceglie per uno solo.
 */
export function perchePropongo({ cibo, profilo, io, altro, nomeAltro = null }) {
  const gusto = altro ? perTuttiEDue(profilo, io, altro, nomeAltro) : io.giudizio.perche ?? nonSiSa(io.giudizio, profilo, 'ti piacerà');
  return COL_CIBO[cibo] ? `Va bene ${COL_CIBO[cibo]}. ${gusto}` : gusto;
}
