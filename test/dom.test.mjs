import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { el, soloHttps } from '../js/dom.js';
import { delVino } from '../js/italiano.js';
import { apriPagina } from './aiuti-dom.mjs';

test('el: attributi, figli annidati, valori vuoti saltati, eventi', () => {
  apriPagina();
  let tocchi = 0;
  const b = el('button', { class: 'tasto', disabled: false, hidden: true, title: null, onclick: () => { tocchi++; } },
    'Uno ', [el('b', {}, 2), null, false], ' tre');
  assert.equal(b.outerHTML, '<button class="tasto" hidden="">Uno <b>2</b> tre</button>');
  b.click();
  assert.equal(tocchi, 1);
});

test('el: il testo resta testo', () => {
  apriPagina();
  const p = el('p', { title: '"><script>' }, '<img src=x>');
  assert.equal(p.children.length, 0);
  assert.equal(p.textContent, '<img src=x>');
});

test('soloHttps', () => {
  assert.equal(soloHttps('https://example.org/a.jpg'), 'https://example.org/a.jpg');
  for (const u of ['http://example.org/a.jpg', 'javascript:alert(1)', 'data:text/html,x', '//example.org', 'boh', '', null, undefined]) {
    assert.equal(soloHttps(u), null, String(u));
  }
});

test('nel codice nessuno scrive HTML, tranne lo sprite fisso delle icone', () => {
  for (const f of readdirSync('js', { recursive: true }).filter((x) => x.endsWith('.js') && x !== 'icone.js')) {
    assert.doesNotMatch(readFileSync(`js/${f}`, 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, f);
  }
});

test('delVino: la preposizione giusta', () => {
  const casi = {
    "Pecorino d'Abruzzo": "del Pecorino d'Abruzzo", Abruzzo: "dell'Abruzzo", Zibibbo: 'dello Zibibbo',
    'Sforzato di Valtellina': 'dello Sforzato di Valtellina', Sangiovese: 'del Sangiovese', Soave: 'del Soave',
    'Colli Aretini': 'dei Colli Aretini', 'Terre di Chieti': 'delle Terre di Chieti', Barbera: 'della Barbera',
    'I Terreni di Sanseverino': 'dei Terreni di Sanseverino', 'Delle Venezie': 'delle Venezie', 'Est! Est!! Est!!!': "dell'Est! Est!! Est!!!",
  };
  for (const [nome, atteso] of Object.entries(casi)) assert.equal(delVino(nome), atteso);
});
