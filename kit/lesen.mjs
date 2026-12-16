// Liest einen Spielordner in Node: spiel.json, anschluss.json, die Welt und die Probeläufe. Für Prüfer, Probelauf und Ausgeben.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { anschliessen } from './anschluss.mjs';

export const GRENZEN = JSON.parse(await readFile(new URL('./grenzen.json', import.meta.url), 'utf8'));

async function json(datei, befunde, name) {
  let text;
  try { text = await readFile(datei, 'utf8'); } catch { befunde.push({ schwere: 'fehler', ort: name, text: 'fehlt.', tun: 'Anlegen, siehe kit/FORMAT.md.' }); return null; }
  try { return JSON.parse(text); } catch (e) { befunde.push({ schwere: 'fehler', ort: name, text: `ist kein gültiges JSON: ${e.message}`, tun: 'Berichtigen.' }); return null; }
}

/** Alle Dateien eines Ordners (Pfade mit /), ohne versteckte und ohne node_modules. */
export async function dateien(ordner) {
  const alle = [];
  const lauf = async (o) => {
    for (const e of (await readdir(o, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = join(o, e.name);
      if (e.isDirectory()) await lauf(p);
      else if (e.isFile()) alle.push({ pfad: relative(ordner, p).split(sep).join('/'), bytes: (await stat(p)).size });
    }
  };
  await lauf(resolve(ordner));
  return alle;
}

/** Liefert {ordner, spiel, anschluss, welt, laeufe, befunde}; was fehlt, ist null und steht in befunde. Führt welt.mjs aus. */
export async function liesSpiel(ordner) {
  const befunde = [];
  const wurzel = resolve(ordner);
  const spiel = await json(join(wurzel, 'spiel.json'), befunde, 'spiel.json');
  const anschluss = await json(join(wurzel, 'anschluss.json'), befunde, 'anschluss.json');
  let welt = null;
  if (spiel && anschluss) {
    const einstieg = resolve(wurzel, anschluss.einstieg ?? 'welt.mjs');
    if (!einstieg.startsWith(wurzel + sep)) befunde.push({ schwere: 'fehler', ort: 'anschluss.einstieg', text: 'liegt außerhalb des Spielordners.', tun: 'Die Datei in den Ordner legen.' });
    else try {
      const THREE = await import('../fremd/three/three.module.js');
      const { bauen } = await import(pathToFileURL(einstieg));
      const a = anschliessen({ THREE, anschluss, szene: (await bauen(THREE, { ohneBild: true })).szene, spiel, grenzen: GRENZEN });
      welt = a.welt;
      befunde.push(...a.befunde);
    } catch (e) { befunde.push({ schwere: 'fehler', ort: anschluss.einstieg ?? 'welt.mjs', text: `lässt sich ohne Bild nicht aufbauen: ${e.message}`, tun: 'bauen(THREE) darf weder Fenster noch Zeichner brauchen.' }); }
  }
  const laeufe = [];
  for (const n of (await readdir(join(wurzel, 'probelaeufe')).catch(() => [])).filter((x) => x.endsWith('.json')).sort()) {
    const l = await json(join(wurzel, 'probelaeufe', n), befunde, `probelaeufe/${n}`);
    if (l) laeufe.push({ name: n.slice(0, -5), lauf: l });
  }
  return { ordner: wurzel, spiel, anschluss, welt, laeufe, befunde };
}
