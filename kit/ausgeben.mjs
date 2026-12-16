// Macht aus einem Spiel einen Ordner zum Hochladen: Spiel, Kit und three beieinander, ohne Prüfzugang und Probeläufe.
//
//   node kit/ausgeben.mjs spiele/steg ausgabe/steg
//
// Vorher läuft der Prüfer; bei einem Fehler entsteht nichts. Der Zielordner muss neu oder leer sein: gelöscht wird nie etwas.
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dateien } from './lesen.mjs';
import { pruefeAlles } from './spiel-pruefen.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
// Nur für die Arbeit am Spiel, nicht zum Spielen.
const NUR_HIER = [/^pruefzugang\.mjs$/, /^spiel-pruefen\.mjs$/, /^ausgeben\.mjs$/, /^lesen\.mjs$/, /^ordner\.mjs$/, /^logik\/(?:pruefen|probelauf)\.mjs$/, /\.md$/];
const FREMD = ['LICENSE', 'three.core.js', 'three.module.js', 'three.tsl.js', 'three.webgpu.js'];

export async function ausgeben(ordner, ziel) {
  const z = resolve(ziel);
  if ((await readdir(z).catch(() => [])).length) throw new Error(`${z} ist nicht leer. Einen neuen Ordner nennen.`);
  if ((z + sep).startsWith(resolve(ordner) + sep)) throw new Error('Das Ziel darf nicht im Spielordner liegen.');
  const r = await pruefeAlles(ordner, { ausgeben: true });
  if (!r.ok) { const b = r.befunde.find((x) => x.schwere === 'fehler'); throw new Error(`Das Spiel hat noch Fehler: ${b.ort} ${b.text}`); }
  const lege = async (von, nach) => { await mkdir(dirname(nach), { recursive: true }); await copyFile(von, nach); };
  for (const d of await dateien(ordner)) {
    if (d.pfad.startsWith('probelaeufe/') || d.pfad.endsWith('.md')) continue;
    const nach = join(z, d.pfad);
    if (!/\.(?:mjs|js|html|css)$/.test(d.pfad)) { await lege(join(ordner, d.pfad), nach); continue; }
    // Im Repo liegen Kit und three zwei Ebenen höher, ausgegeben daneben.
    const hoch = '../'.repeat(d.pfad.split('/').length - 1) || './';
    await mkdir(dirname(nach), { recursive: true });
    await writeFile(nach, (await readFile(join(ordner, d.pfad), 'utf8')).replace(/(["'(])(?:\.\.\/)+(kit|fremd)\//g, `$1${hoch}$2/`));
  }
  for (const d of await dateien(join(REPO, 'kit'))) if (!NUR_HIER.some((m) => m.test(d.pfad))) await lege(join(REPO, 'kit', d.pfad), join(z, 'kit', d.pfad));
  for (const n of FREMD) await lege(join(REPO, 'fremd', 'three', n), join(z, 'fremd', 'three', n));
  for (const n of ['LICENSE-MIT', 'LICENSE-APACHE']) await lege(join(REPO, n), join(z, 'kit', n));
  const f = JSON.parse(await readFile(join(REPO, 'kit', 'fassung.json'), 'utf8'));
  await writeFile(join(z, 'kit', 'fassung.json'), JSON.stringify({ ...f, entwicklung: false }));
  return { ziel: z, dateien: (await dateien(z)).length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [ordner, ziel] = process.argv.slice(2);
  if (!ordner || !ziel) { console.error('Aufruf: node kit/ausgeben.mjs <Spielordner> <neuer Ordner>'); process.exit(2); }
  try { const r = await ausgeben(ordner, ziel); console.log(`${r.dateien} Dateien in ${r.ziel}. Einstieg: index.html`); } catch (e) { console.error(e.message); process.exit(1); }
}
