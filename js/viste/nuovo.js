// Una bottiglia che il catalogo non ha: si scrivono nome e produttore, il resto viene dalla denominazione o dal vitigno scelto.
// Ci si arriva dall'etichetta letta ('etichetta', con la sua foto) o da "Aggiungi alla lista" in una scheda ('scheda').
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { rotta } from '../rotte.js';
import { IN_LISTA } from '../lista.js';
import { normalizza } from '../testo.js';
import { scelta } from '../vini-casa.js';
import { riduciMiniatura } from '../miniatura.js';
import { etichettaTenuta, tieniEtichetta } from '../etichetta-letta.js';
import { bottone, indietro, pagina, tastoCerca, tastoHome } from './parti.js';
import { NON_SALVATO, primaLaCasa, segnaGuasto } from './casa-parti.js';

export const personali = ['casa', 'accesso', 'caricati'];

const campo = (id, testo, segno, opzioni, nota) => el('div', { class: 'gruppo campo' },
  el('label', { class: 'etichetta-campo', for: id }, icona(segno), testo, nota && el('span', {}, nota)),
  el('input', { id, name: id, type: 'text', maxlength: 200, autocomplete: 'off', autocapitalize: 'words', ...opzioni }));

/** La stessa bottiglia già nella casa: stesso nome, produttore e scelta. Senza produttore non si può sapere; con due codici diversi sono due. */
const giaNostra = (vini, nuovo) => (normalizza(nuovo.produttore) ? vini.find((v) => normalizza(v.nome) === normalizza(nuovo.nome)
  && normalizza(v.produttore) === normalizza(nuovo.produttore) && v.den?.id === nuovo.den?.id
  && (!v.codice || !nuovo.codice || v.codice === nuovo.codice)) : null);

export function disegna(contenitore, ctx) {
  const { dati, parametri: [da, tipo, id, tipologia] } = ctx;
  const daEtichetta = da === 'etichetta';
  const titolo = daEtichetta ? 'Salva il vino' : 'Aggiungi alla lista';
  const voce = (tipo === 'den' ? dati.mappaDen : dati.mappaVit).get(id);
  if (!voce) { contenitore.replaceChildren(...pagina(ctx, 'Non trovo questo nome', 'Forse il link è vecchio. Prova a cercarlo.', tastoHome(), tastoCerca())); return; }
  const prima = primaLaCasa(ctx, titolo);
  if (prima) { contenitore.replaceChildren(...prima); return; }

  // La foto si prepara mentre si scrive; se non riesce, il vino si salva senza.
  const etichetta = daEtichetta ? etichettaTenuta() : null;
  const foto = el('div', { class: 'foto vera ritaglio', hidden: true });
  const riduci = ctx.strumenti?.riduciMiniatura ?? riduciMiniatura;
  const miniatura = !etichetta?.file ? Promise.resolve(null) : riduci(etichetta.file).then((indirizzo) => {
    foto.replaceChildren(el('img', { src: indirizzo, alt: 'La foto dell’etichetta' }));
    foto.hidden = false;
    return indirizzo;
  }).catch((e) => { console.error('Miniatura:', e?.name); return null; });

  const guasto = el('p', { class: 'errore', role: 'alert' });
  const gNome = campo('nome', 'Nome del vino', 'assaggiato', { value: voce.nome, required: true });
  const gProduttore = campo('produttore', 'Chi lo fa', 'negozio', { enterkeyhint: 'done' }, 'se lo leggi');
  const [nome, produttore] = [gNome, gProduttore].map((g) => g.querySelector('input'));
  const salva = el('button', { type: 'submit', class: 'tasto primario' }, icona(daEtichetta ? 'spunta' : 'aggiungi-lista'), titolo);
  const vuoto = [...salva.childNodes];

  async function invia(e) {
    e.preventDefault();
    if (salva.disabled) return;
    const dice = (testo) => guasto.replaceChildren(...(testo ? [icona('attenzione'), testo] : []));
    dice(null);
    if (!nome.value.trim()) { dice('Scrivi il nome del vino.'); nome.focus(); return; }
    salva.disabled = true;
    salva.replaceChildren('Salvo…');
    try {
      const { archivio, casa, utente } = ctx;
      const vino = {
        nome: nome.value, produttore: produttore.value, ...scelta(nome.value, { [tipo]: id, tipologia }, dati),
        codice: etichetta?.codice ?? null, miniatura: await miniatura, stato: daEtichetta ? 'visto' : IN_LISTA.stato, aggiuntoDa: utente.uid,
      };
      const gia = giaNostra(ctx.vini, vino);
      const salvato = gia && !daEtichetta ? await archivio.aggiornaVino(casa.id, gia.id, IN_LISTA) : await archivio.salvaVino(casa.id, { ...vino, id: gia?.id });
      if (daEtichetta) tieniEtichetta(null);
      if (!ctx.segnale.aborted) ctx.vai(rotta('scheda', 'casa', salvato), { sostituisci: true });
    } catch (errore) {
      segnaGuasto(errore);
      dice(NON_SALVATO);
      salva.disabled = false;
      salva.replaceChildren(...vuoto);
    }
  }

  const salta = () => ctx.vai(rotta('scheda', tipo, id, ...(tipologia ? [tipologia] : [])), { sostituisci: true });
  contenitore.replaceChildren(
    indietro(ctx), el('h1', {}, titolo),
    el('form', { class: 'riquadro modulo', novalidate: true, onsubmit: invia },
      el('div', { class: 'nuovo-vino' }, foto, el('p', { class: 'formato' },
        tipo === 'den' ? [`Denominazione: ${voce.nome} `, el('span', { class: 'sigla' }, voce.tipo)] : `Vitigno: ${voce.nome}`)),
      gNome, gProduttore, guasto,
      el('div', { class: 'tasti' }, salva, daEtichetta && bottone('Salta', null, '', salta))));
}
