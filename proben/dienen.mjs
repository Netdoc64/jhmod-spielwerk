// Liefert Projektordner unter http://<kennung>.localhost:<port> aus, jeder mit eigenem Ursprung.
//
//   node proben/dienen.mjs [--port 8123] [--isoliert]
//
// Nur Loopback, nur GET und HEAD, nur bekannte Namen im Host-Feld (sonst könnte ein fremder Name hierher zeigen), nichts
// außerhalb des Ordners, auch nicht über Verknüpfungen. Die Seiten dürfen nur ihren eigenen Ursprung erreichen.
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARTEN = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const REGEL = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; " +
  "media-src 'self' blob:; font-src 'self'; connect-src 'self' blob: data:; worker-src 'self' blob:; " +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const KENNUNG = /^[a-z][a-z0-9-]{0,62}$/;

/** projekte: { kennung: ordner }. isoliert: Kennungen, deren Seiten Threads in WebAssembly brauchen. */
export async function dienen({ projekte, port = 0, isoliert = [] }) {
  const ordner = new Map();
  for (const [kennung, pfad] of Object.entries(projekte)) {
    if (!KENNUNG.test(kennung)) throw new Error(`Kennung nicht erlaubt: ${kennung}`);
    ordner.set(kennung, await realpath(pfad));
  }
  const server = createServer(async (anfrage, antwort) => {
    const ende = (code, text) => { antwort.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); antwort.end(text); };
    try {
      const [, kennung, gemeldet] = /^([a-z0-9-]+)\.localhost:(\d+)$/.exec(anfrage.headers.host ?? '') ?? [];
      const wurzel = ordner.get(kennung);
      if (!wurzel || Number(gemeldet) !== server.address().port) return ende(403, 'Falsche Adresse.');
      if (!['GET', 'HEAD'].includes(anfrage.method)) return ende(405, 'Nur lesen.');
      let pfad = decodeURIComponent(new URL(anfrage.url, 'http://x').pathname);
      if (pfad.endsWith('/')) pfad += 'index.html';
      // Versteckte Ordner (.git, .env) gehören nicht zur Welt.
      if (/[\\/]\./.test(pfad)) return ende(404, 'Nicht gefunden.');
      const datei = await realpath(join(wurzel, pfad)).catch(() => null);
      if (!datei || !datei.startsWith(wurzel + sep) || !(await stat(datei)).isFile()) return ende(404, 'Nicht gefunden.');
      const kopf = { 'Content-Type': ARTEN[extname(datei).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store',
        'Content-Security-Policy': REGEL, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'same-origin' };
      if (isoliert.includes(kennung)) Object.assign(kopf, { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
      antwort.writeHead(200, kopf);
      antwort.end(anfrage.method === 'HEAD' ? undefined : await readFile(datei));
    } catch { ende(400, 'Anfrage nicht lesbar.'); }
  });
  await new Promise((ok, nein) => server.once('error', nein).listen(port, '127.0.0.1', ok));
  const fest = server.address().port;
  return { port: fest, adresse: (kennung, pfad = '/') => `http://${kennung}.localhost:${fest}${pfad}`,
    halt: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port');
  const d = await dienen({ projekte: { steg: fileURLToPath(new URL('..', import.meta.url)) },
    port: i > 0 ? Number(process.argv[i + 1]) : 8123, isoliert: process.argv.includes('--isoliert') ? ['steg'] : [] });
  console.log(`Spiel:   ${d.adresse('steg', '/spiele/steg/')}\nWebGPU:  ${d.adresse('steg', '/proben/steg/?art=webgpu')}\nWebGL 2: ${d.adresse('steg', '/proben/steg/?art=webgl')}`);
}
