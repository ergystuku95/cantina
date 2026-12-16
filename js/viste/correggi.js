// "Non è questo": la denominazione o il vitigno giusti li sceglie chi ha in mano la bottiglia, e quella scelta resta.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { cercaBottiglia, correzione, daSalvare } from '../vini-casa.js';
import { trovato } from '../trovati.js';
import { indietro, pagina, tastoCerca, tastoHome } from './parti.js';
import { bottone } from './scansiona-parti.js';
import { NON_SALVATO, primaLaCasa, segnaGuasto } from './casa-parti.js';
import { GRUPPI_BASE, ricerca } from './ricerca.js';

export const personali = ['casa', 'accesso', 'caricati'];

const COSA = {
  den: { titolo: 'Qual è la zona giusta?', mappa: 'mappaDen', nome: 'La denominazione di adesso' },
  vit: { titolo: 'Qual è l’uva giusta?', mappa: 'mappaVit', nome: 'Il vitigno di adesso' },
};

export function disegna(contenitore, ctx) {
  const { dati, parametri: [, id, campo] } = ctx;
  const prima = primaLaCasa(ctx, 'Correggi il vino');
  if (prima) { contenitore.replaceChildren(...prima); return; }
  const b = cercaBottiglia(id, { dati, vini: ctx.vini, trovato });
  if (!b) { contenitore.replaceChildren(...pagina(ctx, 'Non trovo questo vino', 'Forse il link è vecchio. Prova a cercarlo per nome.', tastoHome(), tastoCerca())); return; }
  const cosa = COSA[campo];
  const adesso = cosa && b.vino[campo];

  const esito = el('div', { role: 'alert' });
  let salva = false;
  async function scegli(nuova) {
    if (salva) return;
    salva = true;
    esito.className = 'nota';
    esito.replaceChildren('Salvo…');
    const campi = correzione(b.vino, cosa ? campo : null, nuova, dati);
    try {
      if (b.casa) await ctx.archivio.aggiornaVino(ctx.casa.id, b.casa.id, campi);
      else await ctx.archivio.salvaVino(ctx.casa.id, daSalvare(b.vino, ctx.utente.uid, campi));
      if (!ctx.segnale.aborted) ctx.indietro();
    } catch (e) {
      segnaGuasto(e);
      salva = false;
      esito.className = 'errore';
      esito.replaceChildren(icona('attenzione'), NON_SALVATO);
      esito.scrollIntoView?.({ block: 'center' });
    }
  }

  const { campo: cerca, nodi } = ricerca({
    dati, istruzioni: 'Scrivi almeno 2 lettere della zona o dell’uva che leggi sull’etichetta.', suggerimento: 'Zona o uva',
    gruppi: GRUPPI_BASE((tipo, scelto) => ({ fai: () => scegli({ [tipo]: scelto }) })),
  });
  contenitore.replaceChildren(
    indietro(ctx), el('h1', {}, cosa?.titolo ?? 'Che vino è?'),
    el('p', { class: 'su-cosa' }, el('b', {}, b.vino.nome), adesso?.id && el('span', { class: 'nota' }, `${cosa.nome}: ${dati[cosa.mappa].get(adesso.id)?.nome ?? 'sconosciuta'}`)),
    esito, ...nodi,
    ...(adesso?.id ? [el('div', { class: 'tasti' }, bottone('Non lo so', 'non-so', '', () => scegli(null)))] : []));
  cerca.focus({ preventScroll: true });
}
