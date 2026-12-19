// Cambiare nome, produttore, prezzo e negozio di un vino della casa; o toglierlo, se nessuno dei due l'ha assaggiato.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { leggiPrezzo, PREZZO_SBAGLIATO, scriviPrezzo } from '../assaggio.js';
import { diversi, LUNGHEZZE } from '../dati-casa.js';
import { nomeDi } from '../persone.js';
import { nellaCasa, rinomina } from '../vini-casa.js';
import { bottone, indietro, pagina, tastoHome } from './parti.js';
import { NON_SALVATO, primaLaCasa, segnaGuasto } from './casa-parti.js';
import { risposta } from './scansiona-parti.js';

// Non si ridisegna quando cambiano i vini: si perderebbe quello che si sta scrivendo. Al tocco si guarda il vino com'è adesso.
export const personali = ['casa', 'accesso', 'caricati'];

const campo = (id, testo, segno, opzioni, classe = 'gruppo campo') => el('div', { class: classe },
  el('label', { class: 'etichetta-campo', for: id }, icona(segno), testo),
  el('input', { id, name: id, type: 'text', maxlength: LUNGHEZZE.testo, autocomplete: 'off', ...opzioni }));

/** Perché non si può togliere, o null se nessuno l'ha assaggiato. */
function assaggiatoDa({ assaggi, casa, utente }, id) {
  const chi = new Set(assaggi.filter((a) => a.vinoId === id).map((a) => a.autore));
  if (!chi.size) return null;
  if (chi.size > 1) return 'Non si può togliere: l’avete assaggiato tutti e due, e i vostri voti resterebbero senza vino.';
  if (chi.has(utente.uid)) return 'Non si può togliere: l’hai assaggiato, e il tuo voto resterebbe senza vino.';
  return `Non si può togliere: ${nomeDi(casa, [...chi][0]) ?? 'l’altra persona'} l’ha assaggiato, e il suo voto resterebbe senza vino.`;
}

export function disegna(contenitore, ctx) {
  const [id] = ctx.parametri;
  const prima = primaLaCasa(ctx, 'Modifica il vino');
  if (prima) { contenitore.replaceChildren(...prima); return; }
  const vino = nellaCasa(id, ctx.vini);
  if (!vino) { contenitore.replaceChildren(...pagina(ctx, 'Non trovo questo vino', 'Non è tra i vini della casa.', tastoHome())); return; }

  // Com'era scritto quando si è aperta la pagina: si salva solo quello che si è cambiato.
  const scritto = { nome: vino.nome, produttore: vino.produttore ?? '', prezzo: scriviPrezzo(vino.prezzo), negozio: vino.negozio ?? '' };
  const gruppi = {
    nome: campo('nome', 'Nome del vino', 'assaggiato', { value: scritto.nome, required: true, autocapitalize: 'words' }),
    produttore: campo('produttore', 'Chi lo fa', 'negozio', { value: scritto.produttore, autocapitalize: 'words' }),
    prezzo: campo('prezzo', 'Prezzo', 'prezzo', { value: scritto.prezzo, inputmode: 'decimal', placeholder: '8,50' }, 'campo'),
    negozio: campo('negozio', 'Dove', 'negozio', { value: scritto.negozio, enterkeyhint: 'done' }, 'campo'),
  };
  const [nome, produttore, prezzo, negozio] = Object.values(gruppi).map((g) => g.querySelector('input'));
  const guasto = el('p', { class: 'errore', role: 'alert' });
  const dice = (testo) => guasto.replaceChildren(...(testo ? [icona('attenzione'), testo] : []));
  const salva = el('button', { type: 'submit', class: 'tasto primario' }, icona('spunta'), 'Salva');

  async function invia(e) {
    e.preventDefault();
    if (salva.disabled) return;
    dice(null);
    if (!nome.value.trim()) { dice('Scrivi il nome del vino.'); nome.focus(); return; }
    const euro = leggiPrezzo(prezzo.value);
    if (euro === undefined) { dice(PREZZO_SBAGLIATO); prezzo.focus(); return; }
    const adesso = nellaCasa(id, ctx.vini);
    if (!adesso) { contenitore.replaceChildren(...pagina(ctx, 'Non trovo questo vino', 'Non è più tra i vini della casa.', tastoHome())); return; }
    const cambiato = (campo) => campo.value !== scritto[campo.name];
    const toccati = {
      ...(nome.value.trim() !== scritto.nome && { nome: nome.value.trim(), ...rinomina(adesso, nome.value.trim(), ctx.dati) }),
      ...(cambiato(produttore) && { produttore: produttore.value.trim() || null }),
      ...(cambiato(prezzo) && { prezzo: euro }),
      ...(cambiato(negozio) && { negozio: negozio.value.trim() || null }),
    };
    salva.disabled = true;
    try {
      const campi = diversi(adesso, toccati);
      if (Object.keys(campi).length) await ctx.archivio.aggiornaVino(ctx.casa.id, adesso.id, campi);
      if (!ctx.segnale.aborted) ctx.indietro();
    } catch (errore) {
      segnaGuasto(errore);
      dice(NON_SALVATO);
      salva.disabled = false;
    }
  }

  // ── Togliere ──
  const zona = el('div', {});
  const togli = () => {
    const perche = assaggiatoDa(ctx, vino.id);
    zona.replaceChildren(perche ? el('p', { class: 'nota' }, perche)
      : el('button', { type: 'button', class: 'collegamento togli', onclick: chiedi }, icona('elimina'), 'Togli questo vino'));
  };
  function chiedi() {
    const errore = el('p', { class: 'errore', role: 'alert' });
    const si = bottone('Sì, toglilo', 'elimina', 'primario', async () => {
      if (assaggiatoDa(ctx, vino.id)) { togli(); return; } // intanto l'ha assaggiato l'altra persona
      si.disabled = true;
      try {
        await ctx.archivio.eliminaVino(ctx.casa.id, vino.id);
        if (!ctx.segnale.aborted) ctx.vai(rotta('home'), { sostituisci: true });
      } catch (e) {
        segnaGuasto(e);
        errore.replaceChildren(icona('attenzione'), NON_SALVATO);
        si.disabled = false;
      }
    });
    zona.replaceChildren(risposta({ segno: 'elimina', titolo: 'Togliere questo vino?', testo: 'Sparisce per tutti e due, e non torna più.' },
      si, bottone('No, tienilo', null, '', togli)), errore);
    zona.querySelector('h2').focus();
  }
  togli();

  contenitore.replaceChildren(
    indietro(ctx), el('h1', {}, 'Modifica il vino'),
    el('form', { class: 'riquadro modulo', novalidate: true, onsubmit: invia },
      gruppi.nome, gruppi.produttore, el('div', { class: 'due-campi gruppo' }, gruppi.prezzo, gruppi.negozio), guasto,
      el('div', { class: 'tasti' }, salva, bottone('Annulla', null, '', () => ctx.indietro()))),
    zona);
}
