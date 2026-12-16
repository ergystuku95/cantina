import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estraiCandidati, paroleDaCercare } from '../js/candidati.js';
import { creaIndice } from '../js/collega.js';

// Gli elenchi veri: qui contano i nomi che si assomigliano.
const leggi = (f) => JSON.parse(readFileSync(new URL(`../dati/${f}.json`, import.meta.url), 'utf8'));
const denominazioni = leggi('denominazioni');
const iD = creaIndice(denominazioni);
const iV = creaIndice(leggi('vitigni'));
const mappaDen = new Map(denominazioni.map((d) => [d.id, d]));
const ids = (testo) => estraiCandidati(testo, iD, iV, mappaDen).map((c) => c.id);

test('la frase più lunga per prima', () => {
  const c = estraiCandidati('VERDICCHIO DEI CASTELLI DI JESI\nCLASSICO SUPERIORE', iD, iV);
  assert.equal(c[0].id, 'verdicchio-dei-castelli-di-jesi');
  assert.equal(c[0].tipo, 'denominazione');
  assert.ok(c[0].punteggio > 0);
  assert.ok(c.some((x) => x.tipo === 'vitigno' && x.id === 'verdicchio'));
});

test('un errore di lettura per parola', () => {
  assert.ok(estraiCandidati("MONTEPULCIAN0 D'ABRUZZ0", iD, iV).slice(0, 3).some((c) => c.id === 'montepulciano-d-abruzzo'));
  assert.equal(ids('VERDICCH1O DEI CASTELL DI JESI')[0], 'verdicchio-dei-castelli-di-jesi');
  assert.equal(ids('Montepulciano dAbruzzo')[0], 'montepulciano-d-abruzzo', 'l’apostrofo si perde spesso');
  assert.equal(ids('MONTEPULCIANO\nD’ ABRUZZO')[0], 'montepulciano-d-abruzzo');
  assert.deepEqual(ids('MONTXPULCIANX'), [], 'due errori sono troppi');
  assert.ok(!ids('Altra Cantina').includes('alba'), 'nelle parole corte nessun errore');
});

test('lettere distanziate, come su tante etichette', () => {
  assert.equal(ids('B A R O L O\n2019')[0], 'barolo');
  assert.equal(ids('C H I A N T I  C L A S S I C O')[0], 'chianti-classico');
});

test('niente di leggibile, niente candidati', () => {
  assert.deepEqual(estraiCandidati('%%% ### 123', iD, iV), []);
  for (const t of ['', null, undefined, 'Contiene solfiti 750 ml e']) assert.deepEqual(estraiCandidati(t, iD, iV), []);
});

test('un nome dentro un altro non conta da solo', () => {
  const avola = ids("NERO D'AVOLA\nSicilia");
  assert.ok(avola.includes('nero-d-avola'));
  assert.ok(!avola.includes('avola'), 'Nero d’Avola non è Avola');
  assert.ok(ids("Nero d'Avola\nAVOLA\nIndicazione geografica").includes('avola'), 'scritta anche da sola, conta');
  assert.ok(!ids("MONTEPULCIANO D'ABRUZZO").includes('abruzzo'));
  assert.ok(ids('PROSECCO BIANCO').includes('prosecco'), 'l’uva è proprio la sua');
});

test('la città dell’imbottigliatore conta meno', () => {
  for (const [citta, riga] of [
    ['rimini', 'Imbottigliato da Cantina Rossi, Rimini, Italia'],
    ['cori', 'Prodotto da Azienda Bianchi - Cori'],
    ['noto', 'Bottled by Verdi, Noto - Italy'],
    ['erice', 'Cantina Neri S.p.A. Erice'],
    ['alba', 'Gialli S.r.l. - Alba (CN)'],
    ['asti', 'Soc. Agr. Viola Asti'],
    ['rimini', 'Via Roma 1 - 47921 Rimini'],
    ['erice', "IMBOTTIGLIATO ALL'ORIGINE DA\nCANTINA BLU\nERICE - ITALIA"],
  ]) {
    assert.equal(ids(`${riga}\nSOAVE`)[0], 'soave', riga);
    assert.equal(ids(`SOAVE\n${riga}`)[0], 'soave', riga);
    const solo = estraiCandidati(riga, iD, iV).find((c) => c.id === citta);
    const vero = estraiCandidati(citta.toUpperCase(), iD, iV).find((c) => c.id === citta);
    assert.ok(!solo || solo.punteggio < vero.punteggio, riga);
  }
  assert.equal(ids('ERICE\nImbottigliato da Cantina Blu, Erice, Marsala')[0], 'erice', 'sta anche in grande');
});

test('accanto a un nome scritto per intero, le ipotesi deboli spariscono', () => {
  const retro = `Offida Pecorino\nVino di Offida, all'olfatto è noto per i sentori di ginestra.\nImbottigliato da Azienda Verdi\nVia Roma 12 - 63073 Offida (AP)`;
  assert.deepEqual(ids(retro), ['offida', 'pecorino']);
});

test('"noto per la sua freschezza" non è la denominazione Noto', () => {
  assert.equal(ids('Vino noto per la sua freschezza, uve Grillo')[0], 'grillo');
  assert.equal(ids('NOTO\nRosso')[0], 'noto');
});

test('le parole comuni non diventano nomi che si scrivono quasi uguale', () => {
  // Nasco, Avola, Rosso Piceno, Pentro, Trento, Narni, Collio, Erice: tutti a una lettera di distanza
  for (const t of ['Un vino che nasce sulle colline', 'NASCE DA UVE SCELTE', 'Vino da Tavola', 'un rosso pieno e morbido', 'Dentro la bottiglia',
    'entro trenta giorni', 'Ottimo con carni e salumi', 'COLLI', 'Price']) assert.deepEqual(ids(t), [], t);
  assert.deepEqual(ids('BAR0LO'), ['barolo'], 'con una cifra dentro è un errore di lettura');
  assert.equal(ids('BAROLA\nSangiovese')[0], 'sangiovese', 'parola corta con un errore: conta meno');
  assert.ok(ids('BAROLA').includes('barolo'));
  assert.equal(ids('uve vermentina')[0], 'vermentino', 'una parola lunga è difficile che sia un’altra');
});

test('un testo enorme si taglia: contano i primi 4.000 caratteri', () => {
  assert.deepEqual(ids(`${'x '.repeat(1900)}\nBAROLO`), ['barolo']);
  assert.deepEqual(ids(`${'x '.repeat(2000)}\nBAROLO`), []);
});

test('al massimo 5, senza doppioni', () => {
  const t = 'BAROLO\nBARBARESCO\nSOAVE\nGAVI\nLANGHE\nROERO\nNEBBIOLO\nBARBERA\nBarolo';
  const c = estraiCandidati(t, iD, iV);
  assert.equal(c.length, 5);
  assert.equal(new Set(c.map((x) => `${x.tipo}/${x.id}`)).size, 5);
  for (let i = 1; i < c.length; i++) assert.ok(c[i - 1].punteggio >= c[i].punteggio);
});

test('un testo di 2.000 caratteri in meno di 200 ms', () => {
  const pezzo = "Questo vino nasce dalle uve raccolte a mano sulle colline, MONTEPULCIAN0 D'ABRUZZ0, v1no r0sso strutturat0 e arm0nico. ";
  const testo = pezzo.repeat(20).slice(0, 2000);
  estraiCandidati('barolo', iD, iV);
  const da = performance.now();
  const c = estraiCandidati(testo, iD, iV);
  const ms = performance.now() - da;
  assert.equal(c[0].id, 'montepulciano-d-abruzzo');
  assert.ok(ms < 200, `${ms.toFixed(0)} ms`);
});

test('paroleDaCercare: la prima riga che trova qualcosa, senza le parole di tutte le etichette', () => {
  const quanti = (t) => (/tenuta blu|rossi/i.test(t) ? 2 : 0);
  assert.equal(paroleDaCercare('VINO BIANCO 2021\nDenominazione di Origine Controllata\n~ Tenuta Blu ~\n750 ml', quanti), 'Tenuta Blu');
  assert.equal(paroleDaCercare('Azienda Giovanni Rossi', quanti), 'Azienda Giovanni Rossi');
  assert.equal(paroleDaCercare('Cantina Zzyx di Giovanni', (t) => (/^(cantina|giovanni)$/i.test(t) ? 1 : 0)), 'Giovanni', '"Cantina" da sola non dice quale');
  assert.equal(paroleDaCercare('Zzyx Qwerty\nfoo', () => 0), 'Zzyx Qwerty', 'se niente trova, la prima riga leggibile: si corregge a mano');
  assert.equal(paroleDaCercare('%% 12 ..\nDOC\n', () => 0), '');
});
