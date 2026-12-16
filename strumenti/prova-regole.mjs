// Lancia i test dati (senza, quelli delle regole) con gli emulatori accesi, trovando Java da solo (senza toccare le
// impostazioni di sistema). Un file alla volta: usano lo stesso emulatore.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const env = { ...process.env };
if (!env.JAVA_HOME) {
  const base = 'C:\\Program Files\\Eclipse Adoptium';
  if (existsSync(base)) {
    const jdk = readdirSync(base).filter((d) => d.startsWith('jdk')).sort().pop();
    if (jdk) env.JAVA_HOME = join(base, jdk);
  }
}
if (env.JAVA_HOME) env.PATH = join(env.JAVA_HOME, 'bin') + delimiter + env.PATH;

const file = process.argv.length > 2 ? process.argv.slice(2) : ['test/regole.test.mjs'];
const r = spawnSync('firebase', ['emulators:exec', '--only', 'auth,firestore', '--project', 'demo-cantina', `"node --test --test-concurrency=1 ${file.join(' ')}"`],
  { stdio: 'inherit', env, shell: true });
process.exit(r.status ?? 1);
