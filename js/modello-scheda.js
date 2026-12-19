// Tutto quello che la scheda mostra di un vino, di una denominazione o di un vitigno, senza DOM.
// Qui si decide cosa è certo e cosa è dedotto: la vista non deve mai confonderli.
import { impossibile } from './collega.js';
import { profiloBottiglia, tipologiaDedotta } from './profilo.js';
import { soloHttps } from './dom.js';
import { cercaBottiglia } from './vini-casa.js';

const certo = (x) => x.sicurezza === 'certo' || x.manuale === true;
// La miniatura è scritta nella casa: solo un'immagine, mai un altro indirizzo.
const soloImmagine = (u) => (typeof u === 'string' && u.startsWith('data:image/') ? u : null);

function collegamento(x, mappa) {
  const voce = x ? mappa.get(x.id) : null;
  return voce ? { voce, sicura: certo(x), manuale: x.manuale === true } : null;
}

/**
 * La tipologia del vino, la stessa che sceglie il profilo: { id, sicura, indovinata } o null.
 * `sicura`: scritta, unica della denominazione, oppure di un'uva bianca. `indovinata`: nessun indizio, è la prima possibile. Né l'una né
 * l'altra: probabile, e nei conti vale come saputa.
 */
export function tipologiaDi(v, dati) {
  const den = collegamento(v.den, dati.mappaDen);
  const vit = collegamento(v.vit, dati.mappaVit);
  const t = tipologiaDedotta(v, den?.voce ?? null, vit?.voce ?? null);
  if (!t) return null;
  // Da un'uva rossa si fanno anche rosati; da una bianca, se non c'è scritto altro, un bianco.
  const sicura = { dati: true, unica: den?.sicura, uva: t.id === 'bianco' && vit?.sicura }[t.da] ?? false;
  return { id: t.id, sicura, indovinata: t.da === 'caso' };
}

/** La tipologia per la goccia di un vino già unito al catalogo: solo se è sicura, se no null. */
export function tipoSicuro(v, dati) {
  const t = tipologiaDi(v, dati);
  return t?.sicura ? t.id : null;
}

// Le uve della denominazione, solo quelle del colore giusto: in un Offida bianco non c'è il Montepulciano. Se non ce ne sono, tutte quelle
// con cui quel vino si può fare.
function uveDi(den, tipologia, dati) {
  const tutte = (den?.voce.vitigni ?? []).map((id) => dati.mappaVit.get(id)).filter(Boolean);
  const colore = tipologia?.indovinata ? null : { bianco: 'bianco', rosso: 'rosso', rosato: 'rosso' }[tipologia?.id];
  const giuste = tutte.filter((v) => v.colore === colore);
  return giuste.length ? giuste : tutte.filter((v) => !colore || !impossibile(tipologia.id, v));
}

const numero = (n) => n.toLocaleString('it-IT');

// Un numero e ml, cl, dl o litri, magari col segno ℮ ("750 ml e"), o tante bottiglie per quella ("3 x 20 cl"). Il resto non si capisce.
const QUANTITA = /^(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(ml|cl|dl|l|litri|litro|liter|litre)\.?(?:\s*[e℮])?$/i;

/** La quantità scritta bene ("0,75 l", "3 × 20 cl"), o null se non si capisce. */
function quantita(testo) {
  const m = String(testo ?? '').trim().match(QUANTITA);
  if (!m) return null;
  const [, quante, n, unita] = m;
  const giusta = `${String(Number(n.replace(',', '.'))).replace('.', ',')} ${unita.toLowerCase().replace(/^l.*/, 'l')}`;
  return quante ? `${quante} × ${giusta}` : giusta;
}

function daVino(v, fonte, dati) {
  const den = collegamento(v.den, dati.mappaDen);
  const vit = collegamento(v.vit, dati.mappaVit);
  const tipologia = tipologiaDi(v, dati);
  const profilo = profiloBottiglia(v, dati.mappaDen, dati.mappaVit);
  // Il collegamento probabile su cui poggia il profilo: se è sbagliato, è sbagliato anche il profilo.
  const appoggi = profilo.origine?.tipo === 'vitigno' ? [vit, den] : [den];
  return {
    fonte, nome: v.nome, produttore: v.marca ?? v.produttore ?? null,
    misura: [quantita(v.formato), v.gradi ? `${numero(v.gradi)} % vol` : null].filter(Boolean).join(' · ') || null,
    foto: soloHttps(v.foto), miniatura: soloImmagine(v.miniatura), den, vit, tipologia, uve: uveDi(den, tipologia, dati), scelte: [], profilo,
    dipendeDa: appoggi.find((x) => x && !x.sicura)?.voce.nome ?? null,
    altreTipologie: tipologia?.indovinata ? den.voce.tipologie.filter((t) => t !== tipologia.id) : [],
  };
}

/** Quello che serve all'assaggio di un vino, della casa o del catalogo. */
export const modelloVino = (v, dati) => daVino(v, 'casa', dati);

/** Una bottiglia, della casa o del catalogo: in più ha `bottiglia` (cercaBottiglia), e `tolti` ('den', 'vit') se si è detto "non lo so". */
function daBottiglia(b, fonte, dati) {
  const tolti = ['den', 'vit'].filter((c) => b.vino[c]?.manuale && b.vino[c].id === null);
  // Se l'ha letta o scritta chi la salva, il nome non viene da Open Food Facts: lì una zona o un'uva è sempre scelta a mano.
  const aMano = b.casa?.miniatura || b.casa?.den?.manuale || b.casa?.vit?.manuale;
  const daOff = !!b.voce || !!(b.casa.codice && !aMano);
  return { ...daVino(b.vino, fonte, dati), bottiglia: b, tolti, daOff };
}

function daDenominazione(d, scelta, dati) {
  const tipologia = d.tipologie.includes(scelta) ? scelta : d.tipologie[0];
  const v = { nome: d.nome, den: { id: d.id, sicurezza: 'certo' }, vit: null, tipologia };
  return { ...daVino(v, 'den', dati), scelte: d.tipologie.length > 1 ? d.tipologie : [] };
}

function daVitigno(x, dati) {
  const m = daVino({ nome: x.nome, den: null, vit: { id: x.id, sicurezza: 'certo' }, tipologia: x.colore }, 'vit', dati);
  if (m.profilo.stato !== 'completo') m.profilo = { stato: 'in-arrivo', base: { nome: x.nome, vitigni: [] } };
  return m;
}

/**
 * parametri: [fonte, id, tipologia?] della rotta #scheda. null se la voce non esiste. La stessa bottiglia è un vino solo: quello
 * della casa, se c'è, anche quando si arriva dal codice del catalogo.
 * `trovato(codice)`: i vini trovati in diretta (trovati.js), che il catalogo non ha ancora.
 */
export function modelloScheda([fonte, id, tipologia], { dati, vini, trovato = () => undefined }) {
  if (fonte === 'den') return dati.mappaDen.has(id) ? daDenominazione(dati.mappaDen.get(id), tipologia, dati) : null;
  if (fonte === 'vit') return dati.mappaVit.has(id) ? daVitigno(dati.mappaVit.get(id), dati) : null;
  const b = cercaBottiglia(id, { dati, vini, trovato });
  return b ? daBottiglia(b, fonte, dati) : null;
}
