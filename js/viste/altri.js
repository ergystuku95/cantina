// Il voto degli altri: l'ultima riga dell'elenco coi prezzi. Non entra in nessun conto, e se qualcosa non va la scheda resta com'è.
import { el } from '../dom.js';
import { caricaXwines } from '../dati-vini.js';
import { chiHaBevuto, puoAverlo } from '../chi-ha-bevuto.js';
import { riga } from './profilo-vino.js';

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

function leggi(m, dati) {
  try { return chiHaBevuto(m, pronti.get(dati), dati); } catch { return null; } // il file è rovinato, o non c'è
}

/** Mette la riga in fondo all'elenco; se l'elenco non c'è, da sola prima di "Fonti". Subito se il file c'è già, se no quando arriva. */
export function mettiVotoAltri(pagina, ctx, m) {
  if (!m.bottiglia || !puoAverlo(m)) return;
  const metti = () => {
    const v = leggi(m, ctx.dati);
    if (!v) return;
    const li = riga('chi-ha-bevuto', v.cosa, v.voto, v.sotto);
    const elenco = pagina.querySelector('.righe');
    if (elenco) { elenco.append(li); return; }
    const sola = el('section', { class: 'riquadro', 'aria-label': 'Il voto degli altri' }, el('ul', { class: 'righe' }, li));
    pagina.insertBefore(sola, pagina.querySelector('.fonti'));
  };
  if (pronti.has(ctx.dati)) { metti(); return; }
  const scheda = pagina.firstElementChild;
  carica(ctx).then(() => { if (scheda.isConnected) metti(); }); // se nel frattempo si è ridisegnata, ci pensa l'altra
}
