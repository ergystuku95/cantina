// "Per te" e "Per voi" nella scheda: quanto il vino somiglia ai gusti di chi è nella casa, e i voti già dati. Un riquadro solo.
import { el } from '../dom.js';
import { icona } from '../icone.js';
import { candidati, perTe, perTeNovita, profiloCerto } from '../gusto.js';
import { servono } from '../gusto-parole.js';
import { gustiCasa } from '../gusti-casa.js';
import { perVoi } from '../insieme.js';
import { chi } from '../persone.js';
import { cercaBottiglia, daSalvare } from '../vini-casa.js';
import { trovato } from '../trovati.js';
import { NON_SALVATO, proponiAnnulla, segnaGuasto } from './casa-parti.js';
import { calcolato, giudizio, pillola, seDavvero } from './giudizi.js';
import { avviso, iconaTipologia, maiuscola } from './parti.js';
import { votoUltimo, voti } from './voti.js';

/** Come si giudica quello che c'è nella pagina: una bottiglia, o una denominazione o un vitigno come se fossero una novità da proporre. */
function giudice({ dati, parametri: [, id] }, m) {
  if (m.bottiglia) { const profilo = profiloCerto(m); return (voci) => perTe(profilo, m.bottiglia.vino, voci); }
  // Le denominazioni larghe non si propongono, ma la loro pagina c'è lo stesso.
  const qui = candidati(dati).find((c) => c.tipo === m.fonte && c.id === id && c.tipologia === m.tipologia.id)
    ?? { profilo: profiloCerto(m), den: m.den && { id: m.den.voce.id }, vit: m.vit && { id: m.vit.voce.id } };
  return (voci) => perTeNovita(qui, voci);
}

/** "Che vino è?": quando non si sa la tipologia la dice chi ha in mano la bottiglia. null se non serve. */
function cheVino(ctx, { bottiglia, tipologia, altreTipologie }) {
  if (!bottiglia || !tipologia?.indovinata) return null;
  const esito = el('div', { role: 'alert' });
  let salva = false;
  async function scegli(t) {
    if (salva) return;
    salva = true;
    for (const b of tasti) b.setAttribute('aria-disabled', 'true');
    esito.replaceChildren(el('p', { class: 'nota' }, 'Salvo…'));
    try {
      // Com'è adesso: intanto l'altra persona può averlo aggiunto.
      const { vino, casa } = cercaBottiglia(ctx.parametri[1], { dati: ctx.dati, vini: ctx.vini, trovato });
      const casaId = ctx.casa.id;
      const id = casa ? await ctx.archivio.aggiornaVino(casaId, casa.id, { tipologia: t })
        : await ctx.archivio.salvaVino(casaId, daSalvare(vino, ctx.utente.uid, { tipologia: t }));
      proponiAnnulla(`Segnato come ${t}.`, () => ctx.archivio.aggiornaVino(casaId, id, { tipologia: null })); // la pagina si rifà quando arriva l'elenco nuovo
    } catch (e) {
      segnaGuasto(e);
      salva = false;
      for (const b of tasti) b.removeAttribute('aria-disabled');
      esito.replaceChildren(el('p', { class: 'errore' }, icona('attenzione'), NON_SALVATO));
    }
  }
  const tasti = [tipologia.id, ...altreTipologie].map((t) => el('button', { type: 'button', class: 'chip', onclick: () => scegli(t) },
    iconaTipologia({ id: t, sicura: true }), maiuscola(t), ' '));
  return el('div', { class: 'che-vino' }, el('h3', { class: 'voti-titolo' }, 'Che vino è?'), ' ',
    el('div', { class: 'chips', role: 'group', 'aria-label': 'Che vino è?' }, tasti), esito);
}

/** L'avviso se il giudizio poggia su un collegamento solo probabile. */
function avvisoSe(m, g) {
  const testo = seDavvero(m, calcolato(g));
  return testo && avviso('avviso', testo);
}

function bloccoPerTe(ctx, m, mio) {
  const manca = m.profilo.stato !== 'completo' && !m.tipologia?.indovinata; // se non si sa che vino è, non si sa nemmeno se la sua scheda manca
  const testo = {
    pochi: () => [el('p', {}, 'Ancora pochi assaggi per dirlo.'), ' ', el('p', { class: 'nota' }, servono(mio, m.tipologia.id))],
    sconosciuto: () => [el('p', {}, 'Non ne so ancora abbastanza per dirti se ti piacerà.', manca && ' La scheda non c’è ancora.')],
  }[mio.livello] ?? (() => [!mio.assaggiato && pillola(mio.livello), ' ', el('p', { class: mio.assaggiato ? null : 'perche' }, mio.perche)]);
  return el('div', { class: 'blocco' }, el('h2', {}, icona('gusto'), 'Per te'), ' ', testo(), avvisoSe(m, mio), cheVino(ctx, m));
}

/** Una riga a testa: il voto di chi l'ha assaggiato, il giudizio per chi no. null se del vino non si sa niente e nessuno l'ha assaggiato. */
function bloccoPerVoi(ctx, m, lei, mio, suo, iVoti) {
  if ([mio, suo].every((g) => g.livello === 'sconosciuto')) return null;
  const righe = [[ctx.utente.uid, mio, 'tuoi'], [lei.uid, suo, 'suoi']].map(([uid, g, di]) => [
    el('span', { class: 'chi' }, chi(ctx.casa, ctx.utente.uid, uid)), ' ', g.assaggiato ? votoUltimo(ctx, m.bottiglia.casa, uid) : giudizio(g, { di }), ' ']);
  return el('div', { class: 'blocco' }, el('h2', {}, icona('insieme'), 'Per voi'), ' ', el('div', { class: 'persone' }, righe),
    perVoi(mio, suo) && [el('p', { class: 'sigillo' }, icona('spunta'), 'Buono per tutti e due'), ' '], !avvisoSe(m, mio) && avvisoSe(m, suo), iVoti);
}

/** Il riquadro coi gusti, da un modello di modelloScheda; null se non si è nella casa. */
export function perTePerVoi(ctx, m) {
  if (!ctx.casa?.id || !ctx.caricati) return null;
  const { lei, vociIo, vociAltro } = gustiCasa(ctx);
  const giudica = giudice(ctx, m);
  const [mio, suo] = [giudica(vociIo), lei && giudica(vociAltro)];
  const iVoti = voti(ctx, m.bottiglia?.casa, lei);
  return el('section', { class: 'riquadro gusti', 'aria-label': lei ? 'I vostri gusti' : 'I tuoi gusti' },
    bloccoPerTe(ctx, m, mio), ' ', !lei && iVoti, lei && bloccoPerVoi(ctx, m, lei, mio, suo, iVoti));
}
