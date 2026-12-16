import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { creaServer } from '../strumenti/servi.mjs';

// `fetch` ripulisce i percorsi con "..": qui si chiede quello scritto, alla lettera.
const chiedi = (porta, path) => new Promise((ok, ko) => {
  request({ port: porta, host: '127.0.0.1', path }, (r) => {
    let corpo = '';
    r.on('data', (x) => { corpo += x; }).on('end', () => ok({ stato: r.statusCode, tipo: r.headers['content-type'], corpo }));
  }).on('error', ko).end();
});

test('server di prova: file giusti, niente fuori dalla cartella', async () => {
  const server = creaServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const home = await chiedi(port, '/?x=1');
    assert.equal(home.stato, 200);
    assert.match(home.tipo, /text\/html/);
    assert.match(home.corpo, /id="vista"/);
    assert.match((await chiedi(port, '/js/app.js')).tipo, /text\/javascript/);
    assert.match((await chiedi(port, '/manifest.webmanifest')).tipo, /json/);
    for (const p of ['/../Progetto app Cantina.md', '/..%2fProgetto%20app%20Cantina.md', '/.git/config', '/%E0%A4%A', '/boh.js', '/js']) {
      assert.equal((await chiedi(port, encodeURI(p).replaceAll('%25', '%'))).stato, 404, p);
    }
  } finally { server.close(); }
});
