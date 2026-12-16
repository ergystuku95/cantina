import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riduciMiniatura } from '../js/miniatura.js';
import { vinoDaSalvare } from '../js/dati-casa.js';

/** Una foto finta: pesa in proporzione ai pixel e alla qualità. `peso`: byte per pixel a qualità 1. */
function attrezzi({ larghezza = 4032, altezza = 3024, peso = 0.4, tipo = 'image/jpeg' } = {}) {
  const a = { chiuse: 0, fogli: [] };
  a.apri = async () => ({ immagine: { naturalWidth: larghezza, naturalHeight: altezza }, chiudi: () => { a.chiuse++; } });
  a.riduci = (immagine, lato) => {
    const k = Math.min(1, lato / Math.max(immagine.naturalWidth, immagine.naturalHeight));
    const pixel = immagine.naturalWidth * immagine.naturalHeight * k * k;
    a.fogli.push(lato);
    return { toDataURL: (chiesto, qualita) => `data:${tipo};base64,${'A'.repeat(Math.ceil((pixel * peso * qualita) / 3) * 4)}` };
  };
  return a;
}
const byte = (dataUrl) => (dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75;

test('sta sotto il peso chiesto, e l’archivio la accetta', async () => {
  for (const peso of [0.05, 0.4, 1.5]) {
    const a = attrezzi({ peso });
    const m = await riduciMiniatura({}, 50_000, a);
    assert.ok(m.startsWith('data:image/jpeg;base64,'));
    assert.ok(byte(m) < 50_000, `${byte(m)} byte`);
    assert.ok(m.length < 50_000 * 1.37);
    assert.equal(vinoDaSalvare({ nome: 'x', stato: 'visto', aggiuntoDa: 'u', miniatura: m }).miniatura, m);
    assert.equal(a.chiuse, 1);
  }
});

test('prima scende la qualità, poi la misura; mai oltre 640 pixel', async () => {
  const leggera = attrezzi({ peso: 0.05 });
  await riduciMiniatura({}, undefined, leggera);
  assert.deepEqual(leggera.fogli, [640]);
  const pesante = attrezzi({ peso: 1.5 });
  await riduciMiniatura({}, undefined, pesante);
  assert.ok(pesante.fogli.length > 1);
  assert.deepEqual(pesante.fogli, [...pesante.fogli].sort((x, y) => y - x));
  assert.ok(Math.max(...pesante.fogli) <= 640);
});

test('se non ci sta o non è un JPEG è un errore, e la foto si chiude lo stesso', async () => {
  for (const a of [attrezzi({ peso: 500 }), attrezzi({ tipo: 'image/png' })]) {
    await assert.rejects(riduciMiniatura({}, 50_000, a), /miniatura/i);
    assert.equal(a.chiuse, 1);
  }
});
