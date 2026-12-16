// La foto dell'ultima etichetta letta, e il codice a barre se ce n'era uno sconosciuto: diventano parte del vino che si salva. Solo in memoria.
let ultima = null;
/** `etichetta`: { file, codice, testo } o null. `testo`, quello letto, dice di quale bottiglia sono la foto e il codice. */
export const tieniEtichetta = (etichetta) => { ultima = etichetta; };
export const etichettaTenuta = () => ultima;
