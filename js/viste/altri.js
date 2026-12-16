// "Chi l'ha bevuto": una riga sola, in piccolo, col voto medio degli altri. Non entra in nessun conto: il giudizio che conta è quello di casa.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { caricaXwines } from '../dati-vini.js';
import { chiHaBevuto, fraseLunga } from '../chi-ha-bevuto.js';

// Per ogni Dati, il file pronto e quello in arrivo: si chiede una volta sola.
const pronti = new WeakMap();
const inArrivo = new WeakMap();
function carica({ dati, strumenti }) {
  if (!inArrivo.has(dati)) {
    inArrivo.set(dati, (strumenti?.caricaXwines ?? caricaXwines)().then((x) => { pronti.set(dati, x); })
      .catch(() => { inArrivo.delete(dati); })); // senza rete la riga non c'è, e si riprova con la prossima scheda
  }
  return inArrivo.get(dati);
}

const SUBITO_MS = 200; // in così poco nessuno ha cominciato a leggere

/**
 * La riga per la bottiglia `m`, o null. La prima volta il file non c'è ancora: si lascia il posto per la frase più lunga, così quando
 * arriva non si sposta quello che si sta leggendo. Se arriva subito (di solito è già sul telefono), o se quel posto è ancora sotto lo
 * schermo, si stringe o si toglie: non se ne accorge nessuno.
 */
export function rigaChiHaBevuto(ctx, m) {
  const lunga = m.bottiglia ? fraseLunga(m, ctx.dati) : null;
  if (!lunga) return null;
  const riga = el('p', { class: 'chi-ha-bevuto' });
  const scrivi = () => {
    const testo = pronti.has(ctx.dati) ? chiHaBevuto(m, pronti.get(ctx.dati), ctx.dati) : null;
    if (testo) riga.replaceChildren(icona('chi-ha-bevuto'), el('span', {}, testo));
    return Boolean(testo);
  };
  // Se la pagina si ridisegna e il posto c'era, resta.
  const tenuto = document.querySelector('.chi-ha-bevuto')?.dataset.spazio === lunga;
  if (pronti.has(ctx.dati) && !tenuto) return scrivi() ? riga : null;
  riga.dataset.spazio = lunga;
  if (scrivi()) return riga;
  const disegnata = tenuto ? -Infinity : performance.now();
  carica(ctx).then(() => {
    if (!riga.isConnected) return;
    const libera = performance.now() - disegnata < SUBITO_MS || riga.getBoundingClientRect().top > window.innerHeight;
    if (!scrivi()) { if (libera) riga.remove(); } else if (libera) delete riga.dataset.spazio;
  });
  return riga;
}
