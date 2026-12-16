// Le rotte dell'app stanno nell'hash: #vista/parametro/parametro. Pura.

export const NOMI_VISTE = new Set(['home', 'scansiona', 'scheda', 'assaggio', 'lista', 'gusto', 'insieme', 'stasera',
  'cerca', 'impara', 'info', 'accesso']);
const FONTI = new Set(['catalogo', 'casa', 'den', 'vit']);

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
  if (vista === 'scheda' && (!FONTI.has(parametri[0]) || parametri.length < 2)) return HOME();
  return { vista, parametri };
}

/** L'inverso: rotta('scheda', 'den', 'offida') → '#scheda/den/offida'. */
export const rotta = (vista, ...parametri) => `#${[vista, ...parametri].map(encodeURIComponent).join('/')}`;
