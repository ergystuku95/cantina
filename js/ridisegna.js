// Una pagina che si ridisegna da sola non deve far perdere quello che si sta facendo: testo, scelte, punto della pagina.

const CAMPI = 'input, textarea, select';
const TOCCABILI = `${CAMPI}, a, button, summary`;
const toccato = (c) => (c.options ? [...c.options].some((o) => o.selected !== o.defaultSelected)
  : c.type === 'checkbox' || c.type === 'radio' ? c.checked !== c.defaultChecked : c.value !== c.defaultValue);
// Come ritrovare lo stesso elemento nella pagina nuova: il nome se ce l'ha, se no quello che c'è scritto.
const segno = (e) => [e.tagName, e.id || e.name || e.getAttribute('aria-label') || e.textContent, e.type === 'radio' ? e.value : ''].join('|');
const perSegno = (nodo, selettore) => new Map([...nodo.querySelectorAll(selettore)].reverse().map((e) => [segno(e), e]));

/** Fotografa la pagina; la funzione che restituisce rimette tutto a posto in quella nuova. I campi non toccati prendono i valori nuovi. */
export function ricorda(nodo) {
  const scritti = [...nodo.querySelectorAll(CAMPI)].filter((c) => c.type !== 'file' && toccato(c))
    .map((c) => ({ segno: segno(c), valore: c.value, scelto: c.checked }));
  const aperti = [...nodo.querySelectorAll('details[open] > summary')].map(segno);
  const attivo = nodo.contains(document.activeElement) && document.activeElement !== nodo ? segno(document.activeElement) : null;
  const altezza = window.scrollY;
  return () => {
    const campi = perSegno(nodo, CAMPI);
    for (const { segno: s, valore, scelto } of scritti) {
      const c = campi.get(s);
      if (c?.type === 'checkbox' || c?.type === 'radio') c.checked = scelto;
      else if (c) c.value = valore;
      c?.dispatchEvent(new window.Event('input', { bubbles: true })); // chi guarda il campo deve accorgersene
    }
    const titoli = perSegno(nodo, 'summary');
    for (const s of aperti) if (titoli.has(s)) titoli.get(s).parentElement.open = true;
    if (attivo) perSegno(nodo, TOCCABILI).get(attivo)?.focus({ preventScroll: true });
    window.scrollTo(0, altezza);
  };
}

const siScrive = (e) => !!e?.matches('textarea, select, input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="range"], [type="file"])');

/**
 * Restituisce `chiedi()`: chiama `fai` subito, o appena si smette di scrivere e di toccare. Se si cambia la pagina sotto il dito,
 * il tocco va perso. `clickMs`: quanto può tardare il click dopo che il dito si è alzato.
 */
export function quandoLibero(nodo, fai, clickMs = 300) {
  let chiesto = false;
  let premuto = false;
  let orologio;
  function prova() {
    if (!chiesto || premuto || (nodo.contains(document.activeElement) && siScrive(document.activeElement))) return;
    chiesto = false;
    fai();
  }
  const libera = (ms) => { clearTimeout(orologio); orologio = setTimeout(() => { premuto = false; prova(); }, ms); };
  nodo.addEventListener('pointerdown', () => { clearTimeout(orologio); premuto = true; });
  window.addEventListener('pointerup', () => { if (premuto) libera(clickMs); });
  for (const tipo of ['click', 'pointercancel']) window.addEventListener(tipo, () => { if (premuto) libera(0); });
  nodo.addEventListener('focusout', () => setTimeout(prova)); // passando a un altro campo si sta ancora scrivendo
  return () => { chiesto = true; prova(); };
}
