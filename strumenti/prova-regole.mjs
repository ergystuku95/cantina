// Lancia la prova delle regole sull'emulatore, trovando Java da solo (senza toccare le impostazioni di sistema).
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

const r = spawnSync('firebase', ['emulators:exec', '--only', 'firestore', '--project', 'demo-cantina', '"node --test test/regole.test.mjs"'],
  { stdio: 'inherit', env, shell: true });
process.exit(r.status ?? 1);
