// Chi è chi nella casa. Ognuno scrive il proprio nome: qui dentro non ce n'è nessuno. Pura.

export const NOME_MAX = 20;

/** Il nome da salvare o da mostrare: corto, senza spazi in più; null se manca o non è un testo. */
export const pulisciNome = (v) => (typeof v === 'string' && [...v.replace(/\s+/g, ' ').trim()].slice(0, NOME_MAX).join('').trim()) || null;

export const nomeDi = (casa, uid) => (Object.hasOwn(casa?.nomi ?? {}, uid) ? pulisciNome(casa.nomi[uid]) : null);

/** L'altra persona della casa: { uid, nome } (nome null se non l'ha scritto), o null se non c'è. */
export function altro(casa, uid) {
  const suo = casa?.membri?.find((m) => m !== uid);
  return suo ? { uid: suo, nome: nomeDi(casa, suo) } : null;
}

/** 'con Anna' o 'con l’altra persona'. */
export const conAltro = (persona) => (persona?.nome ? `con ${persona.nome}` : 'con l’altra persona');
/** Chi ha fatto qualcosa, visto da `io`: 'Tu', 'Anna' o 'L’altra persona'. */
export const chi = (casa, io, uid) => (uid === io ? 'Tu' : nomeDi(casa, uid) ?? 'L’altra persona');
/** 'da te', 'da Anna' o 'dall’altra persona'; null se non si sa. */
export function daChi(casa, io, uid) {
  if (!uid) return null;
  if (uid === io) return 'da te';
  const nome = nomeDi(casa, uid);
  return nome ? `da ${nome}` : 'dall’altra persona';
}

/** Un nome con le preposizioni: { soggetto: 'Anna', a: 'ad Anna', di: 'di Anna', per: 'per Anna' }; se manca, 'l’altra persona'. */
export function conPreposizione(nome) {
  if (!nome) return { soggetto: 'l’altra persona', a: 'all’altra persona', di: 'dell’altra persona', per: 'per l’altra persona' };
  return { soggetto: nome, a: `${/^[aàá]/i.test(nome) ? 'ad' : 'a'} ${nome}`, di: `di ${nome}`, per: `per ${nome}` };
}

export const iniziale = (testo) => [...testo][0].toUpperCase();
