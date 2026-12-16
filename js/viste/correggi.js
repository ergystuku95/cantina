// "Non è questo": la denominazione o il vitigno giusti li sceglie chi ha in mano la bottiglia, e quella scelta resta.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { diversi } from '../dati-casa.js';
import { cercaBottiglia, correzione, daSalvare } from '../vini-casa.js';
import { trovato } from '../trovati.js';
import { bottone, indietro, pagina, tastoCerca, tastoHome } from './parti.js';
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
  const comE = () => cercaBottiglia(id, { dati, vini: ctx.vini, trovato });
  const b = comE();
  if (!b) { contenitore.replaceChildren(...pagina(ctx, 'Non trovo questo vino', 'Forse il link è vecchio. Prova a cercarlo per nome.', tastoHome(), tastoCerca())); return; }
  const cosa = COSA[campo];
  const adesso = cosa && b.vino[campo];

  // Intanto l'altra persona può aver cambiato qualcosa: si parte dal vino com'è adesso, e si scrive solo quello che cambia.
  async function correggi(nuova) {
    const { vino, casa } = comE();
    const rifiutato = cosa && vino[campo]?.id === adesso?.id ? campo : null; // si è rifiutata quella che si vedeva, non una nuova
    if (!nuova && !rifiutato) return;
    const campi = correzione(vino, rifiutato, nuova, dati);
    if (!casa) { await ctx.archivio.salvaVino(ctx.casa.id, daSalvare(vino, ctx.utente.uid, campi)); return; }
    const cambiati = diversi(casa, campi);
    if (Object.keys(cambiati).length) await ctx.archivio.aggiornaVino(ctx.casa.id, casa.id, cambiati);
  }

  const esito = el('div', { role: 'alert' });
  let salva = false;
  async function scegli(nuova) {
    if (salva) return;
    salva = true;
    esito.className = 'nota';
    esito.replaceChildren('Salvo…');
    try {
      await correggi(nuova);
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
