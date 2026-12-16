// Piccole regole di italiano per comporre le frasi. Pura.

export const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);

const FEMMINILI = new Set(['barbera', 'bonarda', 'catalanesca', 'cococciola', 'corvina', 'falanghina', 'fortana', 'freisa',
  'garganega', 'glera', 'lacrima', 'malvasia', 'monica', 'nosiola', 'passerina', 'ribolla', 'schiava', 'tintilia', 'vernaccia']);
const PLURALI = { i: ['campi', 'castelli', 'colli', 'monti', 'ronchi', 'vigneti'],
  le: ['cinque', 'colline', 'corti', 'coste', 'grance', 'langhe', 'marche', 'terrazze', 'terre', 'trevenezie', 'valli'] };

/** 'Pecorino d'Abruzzo' → 'del Pecorino d'Abruzzo'; 'Offida' → 'dell'Offida'; 'Colli di Luni' → 'dei Colli di Luni'. */
export function delVino(nome) {
  const prima = nome.split(/[\s'’]/)[0].toLowerCase();
  if (['del', 'delle', 'dei'].includes(prima)) return prima + nome.slice(prima.length);
  if (prima === 'i') return `dei${nome.slice(1)}`;
  if (PLURALI.i.includes(prima)) return `dei ${nome}`;
  if (PLURALI.le.includes(prima)) return `delle ${nome}`;
  if (/^[aeiouàèéìòù]/i.test(nome)) return `dell'${nome}`;
  if (FEMMINILI.has(prima)) return `della ${nome}`;
  if (/^(z|x|y|gn|ps|s[^aeiouàèéìòù])/i.test(nome)) return `dello ${nome}`;
  return `del ${nome}`;
}

/** 'Barolo' → 'i Barolo'; 'Asti' → 'gli Asti'; 'Barbera' → 'le Barbera'; 'Colli di Luni' → 'i vini Colli di Luni'. */
export function iVini(nome) {
  const prima = nome.split(/[\s'’]/)[0].toLowerCase();
  if (['del', 'delle', 'dei'].includes(prima)) return `i vini ${prima}${nome.slice(prima.length)}`;
  if (prima === 'i' || PLURALI.i.includes(prima) || PLURALI.le.includes(prima)) return `i vini ${nome}`;
  if (FEMMINILI.has(prima)) return `le ${nome}`;
  return /^([aeiouàèéìòù]|z|x|y|gn|ps|s[^aeiouàèéìòù])/i.test(nome) ? `gli ${nome}` : `i ${nome}`;
}
