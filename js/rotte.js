// Le rotte dell'app stanno nell'hash: #vista/parametro/parametro. Pura.

export const NOMI_VISTE = new Set(['home', 'scansiona', 'scheda', 'assaggio', 'lista', 'gusto', 'insieme', 'stasera',
  'cerca', 'impara', 'info', 'accesso', 'correggi', 'nuovo']);
// I parametri obbligatori di ogni vista: quelli con un elenco accettano solo quei valori, gli altri (null) vanno bene tutti.
const OBBLIGATORI = {
  scheda: [['catalogo', 'casa', 'den', 'vit'], null],
  assaggio: [null],
  correggi: [['catalogo', 'casa'], null],
  nuovo: [['etichetta', 'scheda'], ['den', 'vit'], null],
};

const HOME = () => ({ vista: 'home', parametri: [] });

/** '#scheda/den/offida' → { vista: 'scheda', parametri: ['den', 'offida'] }. Vuota, sconosciuta o malformata → home. */
export function rottaDa(hash) {
  let parti;
  try {
    parti = String(hash ?? '').replace(/^#/, '').split('/').map(decodeURIComponent).filter(Boolean);
  } catch {
    return HOME();
  }
  const [vista, ...parametri] = parti;
  if (!NOMI_VISTE.has(vista)) return HOME();
  if (OBBLIGATORI[vista]?.some((valori, i) => parametri[i] === undefined || (valori && !valori.includes(parametri[i])))) return HOME();
  return { vista, parametri };
}

/** L'inverso: rotta('scheda', 'den', 'offida') → '#scheda/den/offida'. */
export const rotta = (vista, ...parametri) => `#${[vista, ...parametri].map(encodeURIComponent).join('/')}`;
