import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('css/stile.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const html = readFileSync('index.html', 'utf8');
const variabili = (blocco) => Object.fromEntries([...blocco.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const chiaro = variabili(css.match(/:root\s*\{([^}]*)\}/)[1]);
const scuro = variabili(css.match(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/)?.[1] ?? '');

test('il tema scuro viene solo dal telefono e ridefinisce tutti i colori', () => {
  assert.doesNotMatch(css, /data-tema/);
  assert.equal(css.match(/prefers-color-scheme/g).length, 1);
  const colori = Object.entries(chiaro).filter(([, v]) => /#|rgba/.test(v)).map(([k]) => k);
  assert.ok(colori.length > 15);
  for (const k of colori) assert.ok(k in scuro, k);
});

test('ogni variabile usata è definita', () => {
  const locali = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const [, k] of css.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(locali.has(k) || k === '--x', k);
});

test('nessun testo sotto i 16 px', () => {
  const misure = [...css.matchAll(/(?:font(?:-size)?|--t-[\w-]+):[^;]*?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.ok(misure.length > 4);
  for (const m of misure) assert.ok(m >= 16, `${m}px`);
});

test('theme-color e manifest hanno il colore della carta', () => {
  const meta = (schema) => html.match(new RegExp(`<meta name="theme-color" media="\\(prefers-color-scheme: ${schema}\\)" content="([^"]+)"`))?.[1];
  assert.equal(meta('light'), chiaro['--carta']);
  assert.equal(meta('dark'), scuro['--carta']);
  const m = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));
  assert.equal(m.background_color, chiaro['--carta']);
  assert.equal(m.theme_color, chiaro['--carta']);
});

// Misurato col browser a 375 px: un nome di 20 «M» senza spazi.
test('dove c’è il nome di una persona il testo va a capo anche senza spazi', () => {
  const regola = (selettore) => css.match(new RegExp(`(?:^|\\})\\s*${selettore.replaceAll('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? '';
  for (const s of ['h1', '.chip', '.segmentato button', '.voti .chi', '.titoli, .vino .testo']) assert.match(regola(s), /overflow-wrap: anywhere/, s);
  assert.match(regola('.segmentato'), /minmax\(0, 1fr\)/, 'se no la colonna si allarga col nome');
});
