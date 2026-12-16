// Server statico per provare l'app sul PC: node strumenti/servi.mjs [porta]. Risponde solo a questo computer.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RADICE = fileURLToPath(new URL('..', import.meta.url));
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
};

/** Il file richiesto, o null se il percorso è malformato, nascosto (.git…) o fuori dalla cartella. */
function fileDa(url) {
  let percorso;
  try { percorso = decodeURIComponent(url.split(/[?#]/)[0]); } catch { return null; }
  const file = join(RADICE, percorso.endsWith('/') ? `${percorso}index.html` : percorso);
  const parti = relative(RADICE, file).split(sep);
  return parti.some((p) => p.startsWith('.') || p.includes(':')) ? null : file;
}

export function creaServer() {
  return createServer(async (richiesta, risposta) => {
    const file = fileDa(richiesta.url);
    try {
      const corpo = await readFile(file ?? '');
      risposta.writeHead(200, { 'content-type': TIPI[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      risposta.end(corpo);
    } catch {
      risposta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      risposta.end('Non trovato');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const porta = Number(process.argv[2] ?? 8080);
  creaServer().listen(porta, '127.0.0.1', () => console.log(`Cantina: http://127.0.0.1:${porta}/`));
}
