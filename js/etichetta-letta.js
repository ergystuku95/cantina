// La foto dell'ultima etichetta letta, e il codice a barre se ce n'era uno sconosciuto: diventano parte del vino che si salva. Solo in memoria.
let ultima = null;
/** `etichetta`: { file, codice } o null. */
export const tieniEtichetta = (etichetta) => { ultima = etichetta; };
export const etichettaTenuta = () => ultima;
