// Le rotte dell'app stanno nell'hash: #vista/parametro/parametro. Pura.
// In fondo può esserci il codice a barre di una bottiglia che nessuno conosce ("?codice=…", "?digitato=…" se è scritto a mano): segue chi la
// cerca per nome fino al vino che si salva. Sta nell'indirizzo, così vale solo per quella ricerca.

export const NOMI_VISTE = new Set(['home', 'scansiona', 'scheda', 'assaggio', 'lista', 'gusto', 'insieme', 'stasera',
  'cerca', 'impara', 'info', 'accesso', 'correggi', 'nuovo', 'modifica']);
// I parametri obbligatori di ogni vista: quelli con un elenco accettano solo quei valori, gli altri (null) vanno bene tutti.
const OBBLIGATORI = {
  scheda: [['catalogo', 'casa', 'den', 'vit'], null],
  assaggio: [null],
  correggi: [['catalogo', 'casa'], null],
  nuovo: [['etichetta', 'scheda'], ['den', 'vit'], null],
  modifica: [null],
};

const HOME = () => ({ vista: 'home', parametri: [] });

/** '#scheda/den/offida' → { vista: 'scheda', parametri: ['den', 'offida'] }, più { codice, digitato } se c'è. Vuota, sconosciuta o malformata → home. */
export function rottaDa(hash) {
  const [indirizzo, coda = ''] = String(hash ?? '').replace(/^#/, '').split('?');
  const [, come, codice] = coda.match(/^(codice|digitato)=(\d{8,13})$/) ?? [];
  let parti;
  try {
    parti = indirizzo.split('/').map(decodeURIComponent).filter(Boolean);
  } catch {
    return HOME();
  }
  const [vista, ...parametri] = parti;
  if (!NOMI_VISTE.has(vista)) return HOME();
  if (OBBLIGATORI[vista]?.some((valori, i) => parametri[i] === undefined || (valori && !valori.includes(parametri[i])))) return HOME();
  return { vista, parametri, ...(codice && { codice, digitato: come === 'digitato' }) };
}

/** L'inverso: rotta('scheda', 'den', 'offida') → '#scheda/den/offida'. */
export const rotta = (vista, ...parametri) => `#${[vista, ...parametri].map(encodeURIComponent).join('/')}`;
/** La rotta col codice che sta seguendo la ricerca, se c'è: `da` è un Contesto, o { codice, digitato }. */
export const conCodice = (verso, { codice, digitato }) => (codice ? `${verso}?${digitato ? 'digitato' : 'codice'}=${codice}` : verso);
