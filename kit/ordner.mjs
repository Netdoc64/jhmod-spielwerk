// Prüft die Dateien eines Spielordners: Größe, Adressen nach außen, Inhalte ohne Lizenzangabe. Liest nur.
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { dateien } from './lesen.mjs';

const INHALT = ['.glb', '.gltf', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.svg', '.mp3', '.ogg', '.wav', '.mp4', '.webm', '.woff', '.woff2', '.ttf', '.otf', '.splat', '.ply', '.hdr', '.exr', '.ktx2', '.blend'];
const CODE = ['.mjs', '.js', '.html', '.css', '.json'];
// Adressen, die niemand aufruft: Namensräume.
const HARMLOS = /^https?:\/\/(?:www\.w3\.org|json-schema\.org)\//;

export async function pruefeOrdner(ordner, grenzen, { ausgeben = false } = {}) {
  const befunde = [];
  const sag = (schwere, ort, text, tun) => befunde.push({ schwere, ort, text, tun });
  const alle = await dateien(ordner);
  const mb = (b) => `${(b / 1048576).toFixed(1)} MB`;
  const summe = alle.reduce((n, d) => n + d.bytes, 0);
  if (summe > grenzen.dateien.zusammen) sag('fehler', 'Ordner', `ist ${mb(summe)} groß, erlaubt sind ${mb(grenzen.dateien.zusammen)}.`, 'Texturen und Modelle verkleinern.');
  let herkunft = null;
  try { herkunft = JSON.parse(await readFile(join(ordner, 'HERKUNFT.json'), 'utf8')); } catch { sag('fehler', 'HERKUNFT.json', 'fehlt oder ist nicht lesbar.', 'Anlegen: woher die Inhalte stammen und unter welcher Lizenz.'); }
  const zeilen = new Map((herkunft?.dateien ?? []).map((z) => [z.datei, z]));
  for (const d of alle) {
    const art = extname(d.pfad).toLowerCase();
    if (d.bytes > (art === '.json' ? grenzen.dateien.jsonMax : grenzen.dateien.einzeln)) sag('fehler', d.pfad, `ist mit ${mb(d.bytes)} zu groß.`, 'Verkleinern oder aufteilen.');
    if (INHALT.includes(art)) {
      const z = zeilen.get(d.pfad);
      if (!z?.lizenz || !z?.von) sag('fehler', d.pfad, 'hat keine Angabe zu Herkunft und Lizenz.', 'In HERKUNFT.json unter dateien eintragen: datei, von, lizenz, quelle.');
    }
    if (CODE.includes(art) && d.bytes <= grenzen.dateien.einzeln && d.pfad !== 'HERKUNFT.json') {
      const text = await readFile(join(ordner, d.pfad), 'utf8');
      for (const [adresse] of text.matchAll(/\b(?:https?|wss?):\/\/[^\s"'`<>)\\]+/g)) if (!HARMLOS.test(adresse)) sag('fehler', d.pfad, `nennt eine Adresse nach außen: ${adresse.slice(0, 120)}`, 'Die Datei in den Spielordner legen. Quellen gehören in HERKUNFT.json.');
    }
  }
  for (const [name, z] of zeilen) {
    if (!alle.some((d) => d.pfad === name)) sag('hinweis', 'HERKUNFT.json', `nennt ${name}, die Datei gibt es aber nicht.`, 'Zeile entfernen.');
    if (ausgeben && z.kit === true) sag('fehler', name, 'gehört zu einem gekauften Paket. Als Quelltext darf es nicht hinaus.', 'Nur einen fertigen Build ausgeben, so wie die Lizenz des Pakets es erlaubt.');
  }
  return befunde;
}
