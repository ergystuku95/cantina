// Vocabolario condiviso: costanti congelate, senza DOM né API di Node.

function congela(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) congela(v);
  }
  return o;
}

export const CARATTERISTICHE = congela(['dolcezza', 'acidita', 'tannino', 'corpo', 'alcol']);
export const TIPOLOGIE = congela(['rosso', 'bianco', 'rosato', 'spumante', 'dolce']);

export const REGIONI = congela([
  'Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna', 'Friuli-Venezia Giulia',
  'Lazio', 'Liguria', 'Lombardia', 'Marche', 'Molise', 'Piemonte', 'Puglia', 'Sardegna',
  'Sicilia', 'Toscana', 'Trentino-Alto Adige', 'Umbria', "Valle d'Aosta", 'Veneto',
]);

export const VOTI = congela({ adoro: 2, 'mi-piace': 1, 'cosi-cosi': -0.5, no: -2 });
export const ETICHETTE_VOTO = congela({
  adoro: 'Lo adoro',
  'mi-piace': 'Mi piace',
  'cosi-cosi': 'Così così',
  no: 'Non mi piace',
});

export const RISPOSTE = congela({ basso: 1, medio: 3, alto: 5 });

// Le tre risposte sono basso/medio/alto; "non so" lo aggiunge l'interfaccia.
export const DOMANDE = congela([
  {
    id: 'dolcezza',
    nome: 'Dolcezza',
    domanda: 'Lo sentivi dolce?',
    risposte: [
      { valore: 'basso', testo: 'Secco' },
      { valore: 'medio', testo: 'Appena dolce' },
      { valore: 'alto', testo: 'Dolce' },
    ],
    etichette: ['Secco', 'Appena dolce', 'Dolce'],
    spiegazione: 'È lo zucchero che resta nel vino: un vino secco non sa di zucchero, uno dolce somiglia a un succo.',
  },
  {
    id: 'acidita',
    nome: 'Acidità',
    domanda: 'Era fresco, ti faceva venire l’acquolina?',
    risposte: [
      { valore: 'basso', testo: 'Poco' },
      { valore: 'medio', testo: 'Giusto' },
      { valore: 'alto', testo: 'Tanto' },
    ],
    etichette: ['Poco fresco', 'Fresco', 'Molto fresco'],
    spiegazione: 'È la freschezza del vino: quando è alta ti fa salivare, come mordere uno spicchio di limone.',
  },
  {
    id: 'tannino',
    nome: 'Tannino',
    domanda: 'Ti asciugava la bocca, come il tè forte?',
    risposte: [
      { valore: 'basso', testo: 'No' },
      { valore: 'medio', testo: 'Un po’' },
      { valore: 'alto', testo: 'Molto' },
    ],
    etichette: ['Per nulla', 'Un po’ asciutto', 'Molto asciutto'],
    soloRossi: true,
    spiegazione: 'È la sensazione di bocca asciutta e ruvida che lascia un tè forte; c’è soprattutto nei vini rossi.',
  },
  {
    id: 'corpo',
    nome: 'Corpo',
    domanda: 'Era leggero come l’acqua, come il latte scremato o come il latte intero?',
    risposte: [
      { valore: 'basso', testo: 'Leggero' },
      { valore: 'medio', testo: 'Medio' },
      { valore: 'alto', testo: 'Pieno' },
    ],
    etichette: ['Leggero', 'Medio', 'Pieno'],
    spiegazione: 'È il peso del vino in bocca: leggero come l’acqua, medio come il latte scremato, pieno come il latte intero.',
  },
  {
    id: 'alcol',
    nome: 'Alcol',
    domanda: 'Scaldava in gola?',
    risposte: [
      { valore: 'basso', testo: 'No' },
      { valore: 'medio', testo: 'Un po’' },
      { valore: 'alto', testo: 'Molto' },
    ],
    etichette: ['Poco alcolico', 'Un po’ caldo', 'Molto caldo'],
    spiegazione: 'È il calore che senti in gola dopo il sorso: più è alto l’alcol, più scalda.',
  },
]);

export const PROFUMI = congela([
  { id: 'frutta-rossa', nome: 'Frutta rossa' },
  { id: 'frutta-nera', nome: 'Frutta nera' },
  { id: 'frutta-bianca', nome: 'Frutta bianca' },
  { id: 'agrumi', nome: 'Agrumi' },
  { id: 'frutta-tropicale', nome: 'Frutta tropicale' },
  { id: 'fiori', nome: 'Fiori' },
  { id: 'erbe', nome: 'Erbe' },
  { id: 'spezie', nome: 'Spezie' },
  { id: 'legno-vaniglia', nome: 'Legno e vaniglia' },
  { id: 'minerale', nome: 'Minerale' },
  { id: 'crosta-di-pane', nome: 'Crosta di pane' },
  { id: 'miele', nome: 'Miele' },
]);

export const CIBI = congela([
  { id: 'carne-rossa', nome: 'Carne rossa' },
  { id: 'carne-bianca', nome: 'Carne bianca' },
  { id: 'pesce', nome: 'Pesce' },
  { id: 'pizza', nome: 'Pizza' },
  { id: 'formaggi', nome: 'Formaggi' },
  { id: 'aperitivo', nome: 'Aperitivo' },
  { id: 'niente', nome: 'Niente' },
]);

export const ABBINAMENTI = congela([
  ...CIBI.filter((c) => c.id !== 'niente'),
  { id: 'primi', nome: 'Primi piatti' },
  { id: 'verdure', nome: 'Verdure' },
  { id: 'dolci', nome: 'Dolci' },
]);

export const SPESE = congela({ 'fino-10': [0, 10], '10-20': [10, 20], 'oltre-20': [20, Infinity] });
