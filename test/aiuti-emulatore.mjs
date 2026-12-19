// Per i test che usano gli emulatori di Firebase: se non sono accesi si saltano. Per lanciarli: npm run test:emulatori
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { scegliConfig } from '../js/config.js';

const { emulatori } = scegliConfig({ hostname: 'localhost', search: '?emulatore=1' });
const [host, porta] = (process.env.FIRESTORE_EMULATOR_HOST || emulatori.firestore.join(':')).split(':');
export const FIRESTORE = { host, port: Number(porta) };
export const AUTH = emulatori.auth;
export const PORTA_AUTH = { host: new URL(AUTH).hostname, port: Number(new URL(AUTH).port) };

/** Il valore di `skip`: false se l'emulatore c'è, se no il motivo. Su Windows una porta chiusa risponde dopo 2 secondi: non si aspetta. */
export const saltaSeSpento = ({ host, port }) => new Promise((ok) => {
  const presa = connect(port, host);
  const fine = (esito) => { presa.destroy(); ok(esito); };
  const spento = () => fine('emulatore non raggiungibile (usa npm run test:emulatori)');
  presa.setTimeout(300, spento).once('error', spento).once('connect', () => fine(false));
});

const DEFINIZIONE = /function\s+elenco\s*\(/g;
const ELENCO = /function\s+elenco\s*\(\s*\)\s*\{\s*return\s*\[[^\]]*\]\s*;?\s*\}/g;

/** Il testo delle regole con questi uid in elenco(), qualunque cosa ci fosse prima (il segnaposto, uno o due uid veri). */
export function conElenco(regole, uid) {
  const definizioni = regole.match(DEFINIZIONE)?.length ?? 0;
  const righe = regole.match(ELENCO)?.length ?? 0;
  if (definizioni !== 1 || righe !== 1) {
    throw new Error(`firestore.rules: serve una e una sola elenco(), nella forma "function elenco() { return [...]; }" (trovate ${definizioni}, ${righe} in questa forma)`);
  }
  return regole.replace(ELENCO, () => `function elenco() { return [${uid.map((u) => `'${u}'`).join(', ')}]; }`);
}

/** firestore.rules con altri uid nell'elenco, per le prove. */
export function regoleCon(...uid) {
  return conElenco(readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), uid);
}

export async function finche(condizione, ms = 5000) {
  for (const da = Date.now(); Date.now() - da < ms;) {
    if (await condizione()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`non è successo: ${condizione}`);
}
