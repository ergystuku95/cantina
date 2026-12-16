import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ricorda, trovato } from '../js/trovati.js';

const voce = (codice, nome = 'Vino') => ({ codice, nome, marca: null, formato: null, gradi: null, tipologia: null, den: null, vit: null, foto: null });
function finto(iniziale = {}) {
  const m = new Map(Object.entries(iniziale));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, m };
}
async function conDeposito(deposito, prova) {
  const vero = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { value: deposito, configurable: true, writable: true });
  try { await prova(); } finally { if (vero) Object.defineProperty(globalThis, 'sessionStorage', vero); else delete globalThis.sessionStorage; }
}

test('ricorda e ritrova, in tutte le forme del codice', () => {
  ricorda(voce('0036000291452'));
  assert.equal(trovato('036000291452').codice, '0036000291452');
  assert.equal(trovato('0036000291452').codice, '0036000291452');
  assert.equal(trovato('4000000000006'), undefined);
});

test('resta per la sessione, anche se la pagina si ricarica', async () => {
  const deposito = finto();
  await conDeposito(deposito, async () => {
    ricorda(voce('4000000000013', 'Riesling'));
    const ricaricato = await import('../js/trovati.js?ricaricato');
    assert.equal(ricaricato.trovato('4000000000013').nome, 'Riesling');
  });
});

test('memoria rovinata, piena o vietata: si va avanti', async () => {
  for (const testo of ['{', 'null', '{"a":1}', '[1,null,{"codice":5}]']) {
    await conDeposito(finto({ 'cantina-trovati': testo }), async () => {
      const t = await import(`../js/trovati.js?rovinata=${encodeURIComponent(testo)}`);
      assert.equal(t.trovato('4000000000020'), undefined);
      t.ricorda(voce('4000000000020'));
      assert.equal(t.trovato('4000000000020').codice, '4000000000020');
    });
  }
  await conDeposito({ getItem() { throw new Error('vietata'); }, setItem() { throw new Error('piena'); } }, async () => {
    ricorda(voce('4000000000037'));
    assert.equal(trovato('4000000000037').codice, '4000000000037');
  });
});
