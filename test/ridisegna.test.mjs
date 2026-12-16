import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apriPagina } from './aiuti-dom.mjs';
import { quandoLibero, ricorda } from '../js/ridisegna.js';

const PAGINA = `<input name="nome" value="dal server"><textarea id="note"></textarea><input type="checkbox" name="ancora">
  <input type="radio" name="colore" value="a" checked><input type="radio" name="colore" value="b">
  <select name="cosa"><option>uno<option>due</select><details><summary>Altro</summary></details><button>−</button><button>+</button>`;

function pagina(html = PAGINA) {
  apriPagina();
  const nodo = document.getElementById('vista');
  nodo.innerHTML = html;
  return { nodo, $: (s) => nodo.querySelector(s) };
}

test('ricorda: quello che si è scritto e scelto torna nella pagina nuova, il resto è quello nuovo', () => {
  const { nodo, $ } = pagina();
  $('#note').value = 'a metà';
  $('[name=ancora]').checked = true;
  $('[value=b]').checked = true;
  $('select').selectedIndex = 1;
  $('details').open = true;
  const rimetti = ricorda(nodo);
  nodo.innerHTML = PAGINA.replace('dal server', 'cambiato');
  rimetti();
  assert.equal($('[name=nome]').value, 'cambiato', 'non toccato: vale il nuovo');
  assert.equal($('#note').value, 'a metà');
  assert.equal($('[name=ancora]').checked, true);
  assert.equal($('[value=b]').checked, true);
  assert.equal($('select').selectedIndex, 1);
  assert.equal($('details').open, true);
});

test('ricorda: il punto della pagina e il tasto su cui si era', () => {
  const { nodo } = pagina();
  window.scrollTo(0, 420);
  nodo.querySelectorAll('button')[1].focus();
  const rimetti = ricorda(nodo);
  nodo.innerHTML = PAGINA;
  window.scrollTo(0, 0);
  rimetti();
  assert.equal(window.scrollY, 420);
  assert.equal(document.activeElement.textContent, '+');
  assert.ok(nodo.contains(document.activeElement));
});

test('ricorda: se la pagina nuova non ha più quei campi non succede niente', () => {
  const { nodo, $ } = pagina();
  $('#note').value = 'x';
  $('#note').focus();
  const rimetti = ricorda(nodo);
  nodo.innerHTML = '<h1>Altro</h1>';
  rimetti();
});

const passa = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const evento = (tipo, dove) => dove.dispatchEvent(new window.Event(tipo, { bubbles: true }));

test('quandoLibero: subito se nessuno scrive; mentre si scrive aspetta, e poi una volta sola', async () => {
  const { nodo, $ } = pagina();
  let fatti = 0;
  const chiedi = quandoLibero(nodo, () => { fatti++; });
  chiedi();
  assert.equal(fatti, 1);
  $('#note').focus();
  chiedi();
  chiedi();
  assert.equal(fatti, 1);
  $('[name=nome]').focus(); // da un campo all'altro si sta ancora scrivendo
  await passa();
  assert.equal(fatti, 1);
  $('[name=nome]').blur();
  await passa();
  assert.equal(fatti, 2);
  $('button').focus();
  chiedi();
  assert.equal(fatti, 3, 'un tasto non è un campo');
});

test('quandoLibero: non si toglie un tasto da sotto il dito', async () => {
  const { nodo, $ } = pagina();
  let fatti = 0;
  const chiedi = quandoLibero(nodo, () => { fatti++; }, 30);
  $('#note').focus();
  chiedi();
  evento('pointerdown', $('button'));
  $('#note').blur(); // toccare il tasto chiude la tastiera
  await passa();
  assert.equal(fatti, 0);
  evento('pointerup', $('button'));
  await passa();
  assert.equal(fatti, 0, 'il click arriva dopo');
  evento('click', $('button'));
  await passa();
  assert.equal(fatti, 1);
  evento('pointerdown', $('button'));
  chiedi();
  evento('pointercancel', $('button')); // era uno scorrimento
  await passa();
  assert.equal(fatti, 2);
  evento('pointerdown', $('button'));
  chiedi();
  evento('pointerup', nodo); // tocco lungo: nessun click
  await passa(50);
  assert.equal(fatti, 3);
});
