// Profilo al palato di una bottiglia: sceglie la scheda da mostrare e dice da dove viene.
// Funzione pura, usabile nel browser e in Node.

const CAMPI = ['palato', 'profumi', 'parole', 'abbinamenti', 'temperatura', 'prezzo', 'provaAnche', 'fonti'];

function completo(tip, scheda, origine, avviso) {
  const p = { stato: 'completo', tipologia: tip };
  for (const k of CAMPI) p[k] = scheda[k];
  return { ...p, origine, avviso };
}

export function profiloBottiglia(v, mappaDen, mappaVit) {
  const den = (v.den && mappaDen.get(v.den.id)) || null;
  const vit = (v.vit && mappaVit.get(v.vit.id)) || null;
  const tip = v.tipologia
    ?? (den ? (vit && den.tipologie.includes(vit.colore) ? vit.colore : den.tipologie[0]) : null)
    ?? vit?.colore
    ?? null;

  // Il vitigno vale solo con righe e solo se il suo colore è la tipologia della bottiglia.
  const righe = vit && vit.righe?.length > 0 && tip === vit.colore ? vit.righe : null;
  const riga = (regione) => (righe
    ? (regione && righe.find((r) => r.regioni?.includes(regione))) || righe.find((r) => r.zona === null) || null
    : null);
  const daVitigno = (r, avviso) => completo(tip, r, { tipo: 'vitigno', nome: r.etichetta }, avviso);
  const daDen = (avviso) => completo(tip, den.schede[tip], { tipo: 'denominazione', nome: den.nome }, avviso);
  const schedaDen = den?.schede?.[tip];

  if (den) {
    if (!den.larga && schedaDen) return daDen(null);
    const r = riga(den.regione);
    if (den.larga && r) return daVitigno(r, null);
    if (schedaDen) return daDen('Profilo generico: dipende dal vitigno');
    if (!den.larga && r) {
      return daVitigno(r, `La scheda di ${den.nome} è in arrivo: questo è il profilo tipico del vitigno`);
    }
    return {
      stato: 'in-arrivo',
      base: {
        nome: den.nome, tipo: den.tipo, regione: den.regione,
        vitigni: (den.vitigni ?? []).map((id) => mappaVit.get(id)?.nome).filter(Boolean),
      },
    };
  }
  const r = riga(null);
  if (r) return daVitigno(r, null);
  return { stato: 'sconosciuto' };
}
