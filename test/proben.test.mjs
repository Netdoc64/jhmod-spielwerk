import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { dienen } from '../proben/dienen.mjs';
import * as THREE from '../fremd/three/three.module.js';
import { bauen } from '../proben/steg/szene.mjs';

let wurzel; let d;
const holen = (pfad, host = `a.localhost:${d.port}`, method = 'GET') => new Promise((ok, nein) => {
  request({ host: '127.0.0.1', port: d.port, path: pfad, method, headers: { host } }, (r) => {
    let text = ''; r.on('data', (t) => { text += t; }).on('end', () => ok({ code: r.statusCode, kopf: r.headers, text }));
  }).on('error', nein).end();
});

before(async () => {
  wurzel = await mkdtemp(join(tmpdir(), 'spielwerk-'));
  await mkdir(join(wurzel, 'a')); await mkdir(join(wurzel, 'b'));
  await writeFile(join(wurzel, 'a', 'index.html'), 'A'); await writeFile(join(wurzel, 'b', 'index.html'), 'B');
  await mkdir(join(wurzel, 'a', '.git')); await writeFile(join(wurzel, 'a', '.git', 'config'), 'x');
  await writeFile(join(wurzel, 'geheim.txt'), 'geheim');
  d = await dienen({ projekte: { a: join(wurzel, 'a'), b: join(wurzel, 'b') }, isoliert: ['b'] });
});
after(async () => { await d.halt(); await rm(wurzel, { recursive: true, force: true }); });

test('jede Kennung liefert nur ihren Ordner', async () => {
  assert.equal((await holen('/')).text, 'A');
  assert.equal((await holen('/', `b.localhost:${d.port}`)).text, 'B');
});
test('fremde Namen und falsche Ports werden abgewiesen', async () => {
  for (const host of [`127.0.0.1:${d.port}`, `localhost:${d.port}`, `c.localhost:${d.port}`, `a.localhost:1`, `a.example:${d.port}`])
    assert.equal((await holen('/', host)).code, 403, host);
});
test('nichts ausserhalb des Ordners', async () => {
  for (const pfad of ['/../geheim.txt', '/%2e%2e/geheim.txt', '/..%5cgeheim.txt', '/%2e%2e%2fgeheim.txt', '/../b/index.html', '/.git/config'])
    assert.equal((await holen(pfad)).code, 404, pfad);
});
test('auch nicht ueber eine Verknuepfung', async (t) => {
  try { await symlink(wurzel, join(wurzel, 'a', 'raus'), 'junction'); } catch { return t.skip('keine Verknuepfung moeglich'); }
  assert.equal((await holen('/raus/geheim.txt')).code, 404);
});
test('nur lesen, Regeln gesetzt, Trennung nur auf Wunsch', async () => {
  assert.equal((await holen('/', undefined, 'POST')).code, 405);
  const a = await holen('/'); const b = await holen('/', `b.localhost:${d.port}`);
  assert.match(a.kopf['content-security-policy'], /default-src 'none'.*connect-src 'self'/);
  assert.equal(a.kopf['cross-origin-opener-policy'], undefined);
  assert.equal(b.kopf['cross-origin-opener-policy'], 'same-origin');
});
test('die Szene rechnet ohne Grafik: Boot schwimmt und faehrt', () => {
  const s = bauen(THREE, { baeume: 10 });
  s.takt(0, 0); const vorher = s.boot.position.z;
  s.tasten.add('w'); for (let i = 1; i <= 60; i++) s.takt(i / 60, 1 / 60);
  assert.ok(Math.abs(s.boot.position.z - (vorher - 4)) < 0.01);
  assert.ok(Math.abs(s.boot.position.y) < 0.2);
});
