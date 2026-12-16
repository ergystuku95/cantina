// Il modulo dell'assaggio: il voto, com'era in bocca, il confronto con la scheda e, se si vuole, il resto. Meno di un minuto.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { domandePer, leggiPrezzo, oggi, scriviPrezzo, valoreDi } from '../assaggio.js';
import { leggiBozza, tieniBozza, togliBozza } from '../bozze.js';
import { forme } from '../codici.js';
import { LUNGHEZZE } from '../dati-casa.js';
import { modelloVino, tipologiaDi } from '../modello-scheda.js';
import { altro, conAltro } from '../persone.js';
import { daSalvare } from '../vini-casa.js';
import { CIBI, DOMANDE, ETICHETTE_VOTO, PROFUMI, TIPOLOGIE } from '../vocabolario.js';
import { segnaSalvato } from './assaggio-dopo.js';
import { confronto, domanda, elimina, passo, scelte, vinoInTesta } from './assaggio-parti.js';
import { NON_SALVATO, segnaGuasto } from './casa-parti.js';
import { goccia, iconaVoto, indietro, maiuscola } from './parti.js';

export const TITOLO = 'Il tuo assaggio';
const PRIMA_DATA = '2000-01-01';

const lavori = new Map(); // la chiave della bozza → 'salvo' o 'guasto': la pagina può ridisegnarsi mentre si salva
let mostraLavoro = () => {}; // quello della pagina di adesso

/** Com'è il modulo prima di toccare qualcosa. `nostro`: il vino della casa; `a`: l'assaggio da cambiare, null se è nuovo. */
const iniziale = (nostro, a) => ({
  tipologia: nostro?.tipologia ?? null, prezzo: scriviPrezzo(nostro?.prezzo ?? null), negozio: nostro?.negozio ?? '',
  voto: a?.voto ?? null, risposte: a ? Object.fromEntries(DOMANDE.map((d) => [d.id, a.risposte[d.id] ?? 'non-so'])) : {},
  profumi: a?.profumi ?? [], cibo: a?.cibo ?? null, conChi: a?.conChi ?? null, ricomprerei: a?.ricomprerei ?? null,
  data: a?.data ?? oggi(), note: a?.note ?? '',
});

/** Il vino dell'assaggio: si salva se nella casa non c'è; se c'è, cambiano solo i campi diversi. Restituisce il suo id. */
async function salvaVino({ archivio, casa, utente }, { vino, casa: nostro }, campi) {
  if (!nostro) return archivio.salvaVino(casa.id, daSalvare(vino, utente.uid, campi));
  const cambiati = Object.fromEntries(Object.entries(campi).filter(([c, v]) => v !== (nostro[c] ?? null)));
  if (Object.keys(cambiati).length) await archivio.aggiornaVino(casa.id, nostro.id, cambiati);
  return nostro.id;
}

/**
 * `cerca()`: la bottiglia com'è adesso. `quandoSalvato(assaggio)` e `quandoEliminato(id)` avvisano chi sceglie la pagina, perché
 * l'elenco degli assaggi può arrivare un attimo dopo.
 */
export function modulo(contenitore, ctx, cerca, a, { quandoSalvato, quandoEliminato }) {
  const { dati, casa, utente } = ctx;
  const { vino, voce, casa: nostro } = cerca();
  const k = [casa.id, utente.uid, vino.codice ? forme(vino.codice)[0] : nostro.id, a?.id ?? 'nuovo'].join('/');
  // Nella bozza solo quello che si è toccato: il resto segue i dati della casa.
  const bozza = leggiBozza(k) ?? {};
  const s = { ...iniziale(nostro, a), ...bozza };
  // Che vino era si chiede finché non lo dice il catalogo: se lo si è detto qui si può ancora correggere.
  const chiede = !tipologiaDi({ ...vino, tipologia: voce?.tipologia ?? null }, dati)?.sicura;
  const tipologia = () => (chiede ? s.tipologia : tipologiaDi(vino, dati).id);
  const domande = () => domandePer(tipologia());
  const risposte = () => Object.fromEntries(domande().map((d) => [d.id, s.risposte[d.id] === 'non-so' ? null : s.risposte[d.id] ?? null]));

  function segna(campi) {
    Object.assign(s, campi);
    Object.assign(bozza, campi);
    tieniBozza(k, bozza);
    if (lavori.get(k) === 'guasto') lavori.delete(k);
    mostra();
  }

  // ── 1. Il voto ──
  const voto = scelte('voto', 'Il tuo voto', Object.entries(ETICHETTE_VOTO).map(([id, nome]) => [id, nome, () => iconaVoto(id)]),
    (v) => segna({ voto: v }), { gruppo: 'scelte voto' });

  // ── 2. Com'era in bocca ──
  const cheVino = chiede && scelte('tipologia', 'Che vino era?', TIPOLOGIE.map((t) => [t, maiuscola(t), () => goccia(t)]), (t) => segna({ tipologia: t }));
  const inBocca = DOMANDE.map((d) => {
    const r = scelte(d.id, d.nome, [...d.risposte.map((x) => [valoreDi(x), x.testo]), ['non-so', 'Non so', () => icona('non-so', 'p')]],
      (v) => segna({ risposte: { ...s.risposte, [d.id]: v } }));
    return { d, r, nodo: domanda(d.id, d.nome, d.domanda, d.spiegazione, r.nodo) };
  });
  const riquadroDomande = el('section', { class: 'riquadro', 'aria-label': 'Com’era in bocca?' },
    cheVino && domanda('tipologia', 'Che vino era?', null, null, cheVino.nodo), inBocca.map((x) => x.nodo));

  // ── 3. Il confronto ──
  const riquadroConfronto = el('div', {});
  function mostraConfronto() {
    const m = modelloVino({ ...vino, tipologia: tipologia() ?? vino.tipologia }, dati);
    const risposto = (!chiede || s.tipologia) && domande().every((d) => s.risposte[d.id] !== undefined);
    riquadroConfronto.replaceChildren(...(risposto || m.profilo.stato !== 'completo' ? confronto(m, risposte(), tipologia())
      : [el('p', { class: 'nota' }, 'Rispondi a tutte le domande, anche con “Non so”: qui vedi se la scheda è d’accordo con te.')]));
  }

  // ── 4. Se vuoi ──
  const accendi = (campo) => (v) => segna({ [campo]: s[campo] === v ? null : v }); // un altro tocco spegne
  function unProfumo(p) {
    if (s.profumi.includes(p)) segna({ profumi: s.profumi.filter((x) => x !== p) });
    else if (s.profumi.length < 3) segna({ profumi: [...s.profumi, p] });
  }
  const chips = { gruppo: 'chips', tasto: 'chip' };
  const conIcona = (v) => [v.id, v.nome, () => icona(v.id)];
  const profumi = scelte('profumi', 'Profumi, al massimo 3', PROFUMI.map(conIcona), unProfumo, chips);
  const cibo = scelte('cibo', 'Cibo', CIBI.map(conIcona), accendi('cibo'), chips);
  const lei = altro(casa, utente.uid);
  const conLei = lei && maiuscola(conAltro(lei));
  const conChi = scelte('conChi', 'Con chi', [
    ['solo', 'Da solo', () => icona('da-solo')], lei && ['altro', conLei, () => icona('insieme')], ['amici', 'Con amici', () => icona('con-amici')],
  ].filter(Boolean), accendi('conChi'), { gruppo: 'segmentato', tasto: '' });
  const campo = (nome, testo, segno, tag, opzioni, ...dentro) => el('div', { class: 'campo' },
    el('label', { class: 'etichetta-campo', for: nome }, icona(segno), testo),
    el(tag, { id: nome, name: nome, oninput: (e) => segna({ [nome]: e.target.value }), ...opzioni }, dentro));
  const titolo = (segno, testo, nota) => el('p', { class: 'etichetta-campo' }, icona(segno), testo, nota && el('span', {}, nota));
  const facoltativi = el('details', { class: 'altro', open: !!(s.profumi.length || s.cibo || s.conChi || s.ricomprerei || s.note) },
    el('summary', {}, 'Profumi, cibo, con chi, prezzo, note', icona('apri')),
    el('div', { class: 'gruppo' }, titolo('profumi', 'Profumi ', '· al massimo 3'), profumi.nodo),
    el('div', { class: 'gruppo' }, titolo('cibo', 'Cibo'), cibo.nodo),
    el('div', { class: 'gruppo' }, titolo('chi-ha-bevuto', 'Con chi'), conChi.nodo, lei && el('p', { class: 'nota' }, `“${conLei}” lo mette tra i suoi “Da votare”.`)),
    el('div', { class: 'due-campi gruppo' },
      campo('prezzo', 'Prezzo', 'prezzo', 'input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '8,50', value: s.prezzo }),
      campo('negozio', 'Dove', 'negozio', 'input', { type: 'text', maxlength: LUNGHEZZE.testo, autocomplete: 'off', value: s.negozio })),
    el('div', { class: 'gruppo' }, campo('data', 'Quando', 'quando', 'input', { type: 'date', min: PRIMA_DATA, max: oggi(), value: s.data })),
    el('label', { class: 'interruttore' }, el('span', {}, icona('ricomprerei'), 'Lo ricomprerei'),
      el('input', { type: 'checkbox', name: 'ricomprerei', checked: s.ricomprerei === true, oninput: (e) => segna({ ricomprerei: e.target.checked || null }) })),
    campo('note', 'Note', 'note', 'textarea', { maxlength: LUNGHEZZE.note }, s.note));

  // ── Salvare ──
  const errore = el('p', { class: 'errore', role: 'alert' });
  const dice = (testo) => errore.replaceChildren(...(testo ? [icona('attenzione'), testo] : []));
  const manca = el('p', { class: 'nota' }, 'Per salvare basta il voto.');
  const tastoSalva = el('button', { type: 'button', class: 'tasto primario salva', 'data-salva': true, onclick: salva });

  function mostra() {
    voto.segna([s.voto]);
    if (cheVino) cheVino.segna([s.tipologia]);
    let precedente = null;
    for (const { d, r, nodo } of inBocca) { // il tannino va e viene con "Che vino era?"
      r.segna([s.risposte[d.id]]);
      if (!domande().includes(d)) { nodo.remove(); continue; }
      if (!nodo.parentNode) precedente.after(nodo);
      precedente = nodo;
    }
    mostraConfronto();
    profumi.segna(s.profumi, s.profumi.length === 3);
    cibo.segna([s.cibo]);
    conChi.segna([s.conChi]);
    const lavoro = lavori.get(k);
    tastoSalva.disabled = !s.voto || lavoro === 'salvo';
    tastoSalva.replaceChildren(...(lavoro === 'salvo' ? ['Salvo…'] : [icona('spunta'), 'Salva l’assaggio']));
    manca.hidden = !!s.voto;
    dice(lavoro === 'guasto' && NON_SALVATO);
  }

  /** Il primo campo che non va, e perché; null se vanno tutti. */
  function sbagliato() {
    if (leggiPrezzo(s.prezzo) === undefined) return ['prezzo', 'Il prezzo non va bene. Scrivilo così: 8,50.'];
    return s.data && (s.data > oggi() || s.data < PRIMA_DATA) ? ['data', 'La data non va bene: controllala.'] : null;
  }

  async function salva() {
    if (lavori.get(k) === 'salvo' || !s.voto) return;
    const male = sbagliato();
    if (male) {
      dice(male[1]);
      facoltativi.open = true;
      facoltativi.querySelector(`[name="${male[0]}"]`).focus();
      return;
    }
    const qui = location.hash;
    lavori.set(k, 'salvo');
    mostra();
    try {
      const { archivio } = ctx;
      const vinoId = await salvaVino(ctx, cerca(), {
        ...(chiede && s.tipologia && { tipologia: s.tipologia }), prezzo: leggiPrezzo(s.prezzo), negozio: s.negozio.trim() || null,
      });
      const campi = {
        voto: s.voto, risposte: risposte(), profumi: s.profumi, cibo: s.cibo, conChi: s.conChi, ricomprerei: s.ricomprerei, data: s.data || oggi(), note: s.note,
      };
      const nuovo = { ...campi, autore: utente.uid, vinoId };
      if (a) await archivio.aggiornaAssaggio(casa.id, a.id, campi);
      const id = a?.id ?? await archivio.salvaAssaggio(casa.id, nuovo);
      quandoSalvato({ ...nuovo, id, tipologia: tipologia() });
      lavori.delete(k);
      togliBozza(k);
      if (location.hash !== qui) return; // intanto si è andati altrove
      segnaSalvato(id);
      ctx.vai(rotta('assaggio', vinoId, id), { sostituisci: true });
      window.scrollTo(0, 0);
      document.querySelector('#vista h1')?.focus({ preventScroll: true });
    } catch (e) {
      segnaGuasto(e);
      lavori.set(k, 'guasto');
      mostraLavoro();
    }
  }

  async function via() {
    const qui = location.hash;
    quandoEliminato(a.id);
    try {
      await ctx.archivio.eliminaAssaggio(casa.id, a.id);
    } catch (e) {
      quandoEliminato(null);
      segnaGuasto(e);
      dice('Non sono riuscito a eliminarlo. Riprova.');
      return false;
    }
    togliBozza(k);
    if (location.hash === qui) ctx.indietro();
    return true;
  }

  mostraLavoro = mostra;
  mostra();
  contenitore.replaceChildren(...[
    indietro(ctx), el('h1', {}, TITOLO), vinoInTesta(modelloVino(vino, dati), a?.data), !a && el('p', { class: 'nota' }, 'Meno di un minuto.'),
    passo(1, 'Il tuo voto'), voto.nodo,
    passo(2, 'Com’era in bocca?'), riquadroDomande,
    passo(3, 'Il confronto'), riquadroConfronto,
    passo(4, 'Se vuoi ', el('span', { class: 'facoltativo' }, '· facoltativo')), el('section', { class: 'riquadro' }, facoltativi),
    errore, tastoSalva, manca, a && elimina(via),
  ].filter(Boolean));
}
