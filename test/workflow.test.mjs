import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const y = readFileSync('.github/workflows/pubblica.yml', 'utf8').replace(/\r\n/g, '\n');

// Il testo di un job: dalla riga "  nome:" fino al job dopo (o alla fine del file).
const job = (nome) => {
  const m = y.match(new RegExp(`^  ${nome}:\\n([\\s\\S]*?)(?=^  [a-z]+:\\n|(?![\\s\\S]))`, 'm'));
  assert.ok(m, `manca il job ${nome}`);
  return m[1];
};
// I permessi di un blocco, come elenco "nome: valore".
const permessi = (testo) => {
  const m = testo.match(/^ {4}permissions:\n((?: {6}\S.*\n)+)/m);
  assert.ok(m, 'mancano i permessi del job');
  return m[1].trim().split('\n').map((r) => r.trim()).sort();
};

test('parte il 1° del mese alle 4, a mano e a ogni modifica di main', () => {
  assert.match(y, /schedule:\n(?:\s+#.*\n)*\s+- cron: '0 4 1 \* \*'/);
  assert.match(y, /workflow_dispatch/);
  assert.match(y, /push:\n\s+branches: \[main\]/);
});

test('in cima ci sono solo permessi di lettura: quelli veri stanno nei job', () => {
  const cima = y.split(/^jobs:/m)[0];
  assert.match(cima, /^permissions:\n  contents: read\n/m);
  assert.doesNotMatch(cima, /write/);
});

test('aggiorna: solo con schedule o a mano, solo contents: write, Node 24', () => {
  const a = job('aggiorna');
  assert.match(a, /if: github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch'/);
  assert.deepEqual(permessi(a), ['contents: write']);
  assert.match(a, /node-version: 24/);
  assert.match(a, /node strumenti\/aggiorna-catalogo\.mjs/);
  assert.match(a, /npm run controlla/);
});

test('aggiorna: scarica e controlla prima di fare il commit', () => {
  const a = job('aggiorna');
  const posizione = (testo) => { const i = a.indexOf(testo); assert.ok(i >= 0, testo); return i; };
  assert.ok(posizione('aggiorna-catalogo.mjs') < posizione('npm run controlla'));
  assert.ok(posizione('npm run controlla') < posizione('git commit'));
  assert.ok(posizione('git commit') < posizione('git push'));
});

test('aggiorna: nel commit solo catalogo e meta, scelti per nome, come github-actions[bot]', () => {
  const a = job('aggiorna');
  assert.match(a, /git add dati\/catalogo\.json dati\/meta\.json\n/);
  assert.doesNotMatch(a, /git add (-A|--all|\.)(\s|$)/);
  assert.doesNotMatch(a, /git commit[^\n]* -a\b/);
  assert.match(a, /user\.name "github-actions\[bot\]"/);
  assert.match(a, /user\.email "41898282\+github-actions\[bot\]@users\.noreply\.github\.com"/);
  assert.match(a, /Catalogo di \$\(date -u \+%Y-%m\)/);
});

test('aggiorna: se non è cambiato niente non fa il commit e non fallisce', () => {
  const a = job('aggiorna');
  assert.match(a, /git diff --cached --quiet/);
});

test('mai push forzato, mai errori nascosti', () => {
  assert.doesNotMatch(y, /--force|--force-with-lease|push -f\b| -f origin/);
  assert.doesNotMatch(y, /continue-on-error/);
  assert.doesNotMatch(y, /\|\| true/);
});

test('aggiorna non installa dipendenze: lo script usa solo moduli del repository', () => {
  assert.doesNotMatch(job('aggiorna'), /npm (ci|install)/);
});

test('pubblica: parte dopo aggiorna, anche se aggiorna è saltato, mai se è fallito', () => {
  const p = job('pubblica');
  assert.match(p, /needs: aggiorna/);
  assert.match(p, /if: always\(\) && \(needs\.aggiorna\.result == 'success' \|\| needs\.aggiorna\.result == 'skipped'\)/);
});

test('pubblica: permessi minimi per Pages', () => {
  assert.deepEqual(permessi(job('pubblica')), ['contents: read', 'id-token: write', 'pages: write']);
});

test('pubblica: scarica sempre l’ultima main e scrive nel sw.js quel commit', () => {
  const p = job('pubblica');
  assert.match(p, /uses: actions\/checkout@v6\n\s+with:\n\s+ref: main/);
  assert.match(p, /git rev-parse HEAD/);
  assert.doesNotMatch(p, /GITHUB_SHA/);
  assert.match(p, /s\/'sviluppo'\/'\$\{?VERSIONE\}?'\//);
});

test('pubblica: le azioni di Pages restano quelle di prima', () => {
  const p = job('pubblica');
  for (const a of ['actions/configure-pages@v5', 'actions/upload-pages-artifact@v4', 'actions/deploy-pages@v4']) assert.ok(p.includes(a), a);
  assert.match(p, /group: pages|environment:\n\s+name: github-pages/);
});

test('un solo gruppo di concorrenza per tutto il file, senza annullare le corse in corso', () => {
  assert.match(y, /concurrency:\n  group: pages\n  cancel-in-progress: false/);
});
