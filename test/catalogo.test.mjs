import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { voceDaProdotto, eVino, creaContesto } from '../js/catalogo.js';
import { tipologiaDa, fuoriZona } from '../js/collega.js';

const leggi = (n) => JSON.parse(readFileSync(new URL(`../dati/${n}.json`, import.meta.url), 'utf8'));
const ctx = creaContesto(leggi('denominazioni'), leggi('vitigni'));

test('codice non valido o assente: null', () => {
  assert.equal(voceDaProdotto({ code: '12AB', product_name: 'x', categories_tags: ['en:wines'] }, ctx), null);
  assert.equal(voceDaProdotto({ product_name: 'x' }, ctx), null);
});
test('senza nome: null', () => {
  assert.equal(voceDaProdotto({ code: '8001234567890', product_name: '  ' }, ctx), null);
});
test('eVino', () => {
  assert.equal(eVino({ code: '8001234567890', categories_tags: ['en:beers'] }), false);
  assert.equal(eVino({ categories_tags: ['en:wines'] }), true);
  assert.equal(eVino({}), false);
});
test('Pecorino Terre di Chieti', () => {
  const v = voceDaProdotto({
    code: '8001234567890', product_name: 'Pecorino Terre di Chieti IGT', brands: 'Tollo, Altro', quantity: '75 cl',
    categories_tags: ['en:wines', 'en:white-wines'], nutriments: { alcohol_100g: 13 },
    image_front_small_url: 'https://x.it/a.jpg',
  }, ctx);
  assert.deepEqual([v.den.id, v.vit.id, v.tipologia], ['terre-di-chieti', 'pecorino', 'bianco']);
  assert.deepEqual(Object.keys(v.den).sort(), ['id', 'sicurezza']);
  assert.deepEqual(Object.keys(v.vit).sort(), ['id', 'sicurezza']);
  assert.equal(v.marca, 'Tollo');
  assert.equal(v.formato, '75 cl');
  assert.equal(v.gradi, 13);
  assert.equal(v.foto, 'https://x.it/a.jpg');
  assert.equal(v.codice, '8001234567890');
});
test('campi opzionali: null e valori fuori range', () => {
  const v = voceDaProdotto({ code: '12345678', product_name_it: 'Vino', product_name: 'Wine',
    nutriments: { alcohol: 60 }, image_small_url: 'http://x.it/a.jpg' }, ctx);
  assert.equal(v.nome, 'Vino');
  assert.deepEqual([v.marca, v.formato, v.gradi, v.foto, v.den, v.vit], [null, null, null, null, null, null]);
});

test('R34 nel catalogo: Nero d\'Avola non è Avola; Avola vero sì', () => {
  const a = voceDaProdotto({ code: '8000000000001', product_name: "Nero d'Avola Sicilia DOC", categories_tags: ['en:wines'] }, ctx);
  assert.equal(a.den.id, 'sicilia');
  assert.equal(a.vit.id, 'nero-d-avola');
  const b = voceDaProdotto({ code: '8000000000002', product_name: "Nero d'Avola", categories_tags: ['en:wines'] }, ctx);
  assert.notEqual(b.den?.id, 'avola');
});
test('eVino: esclude categorie e parole che non sono vino', () => {
  const w = (extra, nome = 'Vino') => ({ code: '8000000000003', product_name: nome, categories_tags: ['en:wines', ...extra] });
  assert.equal(eVino(w(['en:herbal-teas'])), false);
  assert.equal(eVino(w(['en:sodas'])), false);
  assert.equal(eVino(w(['en:condiments'])), false);
  assert.equal(eVino(w([], 'Infuso di melissa biologico')), false);
  assert.equal(eVino(w([], 'Marinata mediterranea')), false);
  assert.equal(eVino(w([], 'Pepsi')), false);
  assert.equal(eVino(w([], 'Prosecco Flavoured Chocolate')), false);
  assert.equal(eVino(w(['en:red-wines'], 'Chianti Classico')), true);
  assert.equal(eVino(w([], 'Vino Cioccolatato')), true);
});
test('entità HTML decodificate una sola volta in nome e marca', () => {
  const v = voceDaProdotto({ code: '8000000000004', product_name: 'Vino &quot;Rosso&quot; &amp; Co &#39;20 &#x41; &lt;b&gt;',
    brands: 'Cantina &amp;amp; Figli', categories_tags: ['en:wines'] }, ctx);
  assert.equal(v.nome, 'Vino "Rosso" & Co \'20 A <b>');
  assert.equal(v.marca, 'Cantina &amp; Figli');
});
test('eVino: en:beers da solo non esclude (Spätburgunder), la parola birra sì', () => {
  assert.equal(eVino({ code: '4260025279133', product_name: 'Spatburgunder', categories_tags: ['en:wines', 'en:beers'] }), true);
  assert.equal(eVino({ code: '1', product_name: 'Birra chiara', categories_tags: ['en:wines'] }), false);
  assert.equal(eVino({ code: '1', product_name: 'Limoncello', categories_tags: ['en:wines', 'en:liqueurs'] }), false);
});

const vino = (nome, ...categorie) => voceDaProdotto({ code: '8000000000005', product_name: nome, categories_tags: ['en:wines', ...categorie] }, ctx);

test('se il nome dice un vino che la zona non fa, vale il nome e la denominazione non è certa', () => {
  for (const [nome, den, tipologia] of [['Frascati Rosato', 'frascati', 'rosato'], ['Chianti Spumante', 'chianti', 'spumante'], ['Copertino Passito', 'copertino', 'dolce'],
    ['Vin santo Chianti', 'chianti', 'dolce'], ['Fuoco Rosso IGT Delle Venezie', 'delle-venezie', 'rosso']]) {
    const v = vino(nome);
    assert.deepEqual([v.den, v.tipologia], [{ id: den, sicurezza: 'probabile' }, tipologia], nome);
  }
  for (const [nome, den, tipologia] of [['Frascati', 'frascati', null], ['Chianti Vigna delle Rose', 'chianti', null], ['Custoza Dolce Vita Bianco', 'custoza', 'bianco'],
    ['Cerasuolo di Vittoria', 'cerasuolo-di-vittoria', null], ['Gutturnio doc frizzante', 'gutturnio', 'spumante'], ['franciacorta rosé', 'franciacorta', null]]) {
    const v = vino(nome);
    assert.deepEqual([v.den, v.tipologia], [{ id: den, sicurezza: 'certo' }, tipologia], nome);
  }
});

test('la categoria Prosecco vale solo se lo dice anche l’etichetta: "Secco" non è Prosecco', () => {
  for (const [nome, tipologia] of [['Secco Bianco', 'bianco'], ['michelangelo secco bianco', 'bianco'], ['Secco white', 'bianco'], ['secco rosato', 'rosato'], ['Vino spumante', 'spumante'], ['VALDO CUVÉE', null], ['Abb', null]]) {
    const v = vino(nome, 'en:prosecco');
    assert.deepEqual([v.den, v.vit, v.tipologia], [null, null, tipologia], nome);
  }
  for (const nome of ['Proseco', 'Procecco', 'Prosseco', 'Processco', 'Valdobbiadene millesimato']) assert.deepEqual(vino(nome, 'en:prosecco').den, { id: 'prosecco', sicurezza: 'probabile' }, nome);
  assert.equal(vino('Valdobiadene superiore cartizze', 'en:prosecco').den.id, 'conegliano-valdobbiadene-prosecco');
  const marca = voceDaProdotto({ code: '8000000000006', product_name: 'Bottega gold', brands: 'Prosecco origine contrôle brut', categories_tags: ['en:wines', 'en:prosecco'] }, ctx);
  assert.equal(marca.den.id, 'prosecco', 'anche se lo dice la marca');
});

test('un’uva bianca scritta nel nome smentisce la categoria "rosso"; l’uva della zona, se è dell’altro colore, non si eredita', () => {
  assert.deepEqual([vino('Pecorino', 'en:red-wines').tipologia, vino('Pecorino', 'en:rose-wines').tipologia], [null, 'rosato']);
  assert.equal(vino('Barolo', 'en:red-wines').tipologia, 'rosso');
  const inBianco = vino('Pinot nero', 'en:white-wines');
  assert.deepEqual([inBianco.tipologia, inBianco.vit], ['bianco', { id: 'pinot-nero', sicurezza: 'certo' }], 'il Pinot nero in bianco esiste');
  for (const [nome, den] of [['Fuoco Rosso IGT Delle Venezie', 'delle-venezie'], ['Coste del Vulcano Etna bianco', 'etna'], ['Etna bianco D.O.C', 'etna'], ['Colli maceratesi  rosso', 'colli-maceratesi']]) {
    assert.deepEqual([vino(nome).den.id, vino(nome).vit], [den, null], nome);
  }
  for (const [nome, id] of [['Etna rosso', 'nerello-mascalese'], ['Pinot Grigio delle Venezie rosato', 'pinot-grigio'], ['Barolo', 'nebbiolo']]) assert.deepEqual(vino(nome).vit, { id, sicurezza: 'certo' }, nome);
});

test('White Zinfandel, Merlot white: l’uva sì, il tipo no', () => {
  for (const [nome, id] of [['White Zinfandel', 'primitivo'], ['Merlot white', 'merlot'], ['Pinot noir blanc', 'pinot-nero']]) assert.deepEqual([vino(nome).tipologia, vino(nome).vit.id], [null, id], nome);
  assert.equal(vino('White Zinfandel', 'en:rose-wines').tipologia, 'rosato');
});

test('il nome generico di Open Food Facts conta come il nome', () => {
  for (const [nome, generico, categoria, tipologia] of [['Torre del vescovi', 'Pinot nero rosato', 'en:red-wines', 'rosato'], ['Lambrusco Dell\'Emilia rojo', 'Vino frizzante', 'en:red-wines', 'spumante'],
    ['Moscato', 'Vino Spumante - Dolce', 'en:wines', 'dolce'], ['Nun', 'Passito di Pantelleria', 'en:wines', 'dolce'], ['Sangue di Giuda', 'Vino de aguja tinto dulce', 'en:red-wines', null]]) {
    const v = voceDaProdotto({ code: '8000000000007', product_name: nome, generic_name: generico, categories_tags: ['en:wines', categoria] }, ctx);
    assert.equal(v.tipologia, tipologia, nome);
  }
});

test('Rubicone e Reggiano fanno anche il rosato e il dolce', () => {
  for (const [nome, den, tipologia] of [['Rosé Rubicone', 'rubicone', 'rosato'], ['Sangiovese Rubicone Passito', 'rubicone', 'dolce'], ['Reggiano Lambrusco dolce', 'reggiano', 'dolce']]) {
    const v = vino(nome);
    assert.deepEqual([v.den, v.tipologia], [{ id: den, sicurezza: 'certo' }, tipologia], nome);
  }
});

test('la zona conta anche per la categoria: un Asti "bianco" non è un bianco', () => {
  assert.equal(vino('Asti DOCG', 'en:white-wines').tipologia, null);
  assert.equal(vino('Frascati', 'en:white-wines').tipologia, 'bianco');
});

test('il catalogo segue le regole di adesso: ricalcolato dal nome, non cambia', () => {
  const CATEGORIA = { dolce: 'en:sweet-wines', spumante: 'en:sparkling-wines', rosato: 'en:rose-wines', bianco: 'en:white-wines', rosso: 'en:red-wines' };
  const legami = (v) => `${v.den?.id}:${v.den?.sicurezza} ${v.vit?.id}:${v.vit?.sicurezza}`;
  const tipologie = [], collegamenti = [];
  for (const v of leggi('catalogo')) {
    // Quello che il nome non dice, l'ha detto Open Food Facts.
    const categorie = [CATEGORIA[v.tipologia], v.den && `it:${v.den.id}`].filter(Boolean);
    const ora = voceDaProdotto({ code: v.codice, product_name: v.nome, brands: v.marca, categories_tags: categorie }, ctx);
    if (ora.tipologia !== v.tipologia) tipologie.push(`${v.codice} ${v.nome}: ${v.tipologia}, ora ${ora.tipologia}`);
    if (legami(ora) !== legami(v)) collegamenti.push(`${v.codice} ${v.nome}: ${legami(v)}, ora ${legami(ora)}`);
  }
  assert.deepEqual(tipologie, []);
  // Il nome generico di Open Food Facts nel catalogo non c'è: le poche bottiglie collegate da quello qui non possono tornare.
  assert.ok(collegamenti.length <= 10, collegamenti.join('\n'));
});
