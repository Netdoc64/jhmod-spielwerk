// Der Anschluss: macht aus einer beliebigen Three.js-Szene das, womit die Logik rechnet. Welche Knoten was sind, sagt
// anschluss.json; die Welt selbst bleibt, wie sie ist. Braucht nur die Geometrie, keinen Renderer, läuft also auch in Node.
//
// | Rolle | Felder | Wird zu |
// |---|---|---|
// | boden | knoten, stoss: "netz" | Höhenraster aus den Dreiecken (die höchste Fläche gilt) |
// | fest, oder jeder andere Name | knoten, stoss: "kasten" | je Knoten ein Kasten, um die Hochachse gedreht |
// | wasser | hoehe | Wasserstand |
// | start | punkt, blick (Grad) | Startort |
// | dinge | {<ding aus spiel.json>: <Knoten>} | dieser Knoten folgt dem Ding |

/** Muster mit * am Ende oder in der Mitte, sonst der ganze Name. */
const trifft = (muster, name) => new RegExp(`^${muster.split('*').map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(name);

/** Alle Knoten, deren Name passt. Kinder eines Treffers zählen nicht noch einmal. */
export function knoten(szene, muster) {
  const gefunden = [];
  const lauf = (o) => { if (o.name && muster.some((m) => trifft(m, o.name))) gefunden.push(o); else o.children.forEach(lauf); };
  lauf(szene);
  return gefunden;
}

/** Höhenraster aus allen Dreiecken dieser Knoten. Jedes Dreieck füllt die Stützstellen unter sich. */
export function bodenraster(THREE, netze, { weite, zellenMax }) {
  const punkte = [];
  const p = new THREE.Vector3();
  for (const k of netze) {
    k.updateWorldMatrix(true, true);
    k.traverse((n) => {
      const g = n.isMesh && n.geometry;
      if (!g?.attributes.position) return;
      const lage = g.attributes.position;
      const anzahl = g.index ? g.index.count : lage.count;
      for (let i = 0; i < anzahl; i++) { p.fromBufferAttribute(lage, g.index ? g.index.getX(i) : i).applyMatrix4(n.matrixWorld); punkte.push(p.x, p.y, p.z); }
    });
  }
  if (!punkte.length) return null;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < punkte.length; i += 3) { x0 = Math.min(x0, punkte[i]); x1 = Math.max(x1, punkte[i]); z0 = Math.min(z0, punkte[i + 2]); z1 = Math.max(z1, punkte[i + 2]); }
  // Sehr große Welten bekommen ein gröberes Raster, statt den Speicher zu füllen.
  const w = Math.max(weite, Math.sqrt(((x1 - x0) * (z1 - z0)) / zellenMax));
  const breite = Math.floor((x1 - x0) / w) + 1;
  const tiefe = Math.floor((z1 - z0) / w) + 1;
  const werte = new Float64Array(breite * tiefe).fill(-Infinity);
  for (let i = 0; i < punkte.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = punkte.slice(i, i + 9);
    const flaeche = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(flaeche) < 1e-12) continue; // senkrecht: trägt niemanden
    const von = (v, n) => Math.max(0, Math.ceil((v - n) / w - 1e-6));
    for (let j = von(Math.min(az, bz, cz), z0); j < tiefe && z0 + j * w <= Math.max(az, bz, cz) + 1e-6; j++) {
      for (let k = von(Math.min(ax, bx, cx), x0); k < breite && x0 + k * w <= Math.max(ax, bx, cx) + 1e-6; k++) {
        const x = x0 + k * w;
        const z = z0 + j * w;
        const s = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / flaeche;
        const t = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / flaeche;
        if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
        const y = s * ay + t * by + (1 - s - t) * cy;
        if (y > werte[j * breite + k]) werte[j * breite + k] = y;
      }
    }
  }
  return { x0, z0, weite: w, breite, tiefe, werte };
}

/** Kasten um einen Knoten in dessen eigenen Achsen; nur die Drehung um die Hochachse bleibt. */
export function kasten(THREE, k) {
  k.updateWorldMatrix(true, true);
  const ort = new THREE.Vector3();
  const lage = new THREE.Quaternion();
  k.matrixWorld.decompose(ort, lage, new THREE.Vector3());
  const dreh = new THREE.Euler().setFromQuaternion(lage, 'YXZ').y;
  const zurueck = new THREE.Matrix4().makeRotationY(dreh).setPosition(ort).invert();
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  k.traverse((n) => {
    const l = n.isMesh && n.geometry?.attributes.position;
    for (let i = 0; l && i < l.count; i++) box.expandByPoint(p.fromBufferAttribute(l, i).applyMatrix4(n.matrixWorld).applyMatrix4(zurueck));
  });
  if (box.isEmpty()) return null;
  const mitte = box.getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().makeRotationY(dreh).setPosition(ort));
  return { ort: mitte.toArray(), mass: box.getSize(new THREE.Vector3()).toArray(), dreh };
}

/**
 * Liefert {welt, dinge, befunde}. welt geht an erzeugeSpiel; dinge: Name des Dings -> Knoten der Szene.
 * Fehlt ein Knoten, steht es in den Befunden; nichts wird geraten.
 */
export function anschliessen({ THREE, anschluss, szene, spiel, grenzen }) {
  const befunde = [];
  const sag = (ort, text, tun) => befunde.push({ schwere: 'fehler', ort: `anschluss.${ort}`, text, tun });
  const welt = { boden: null, kaesten: [], wasser: null, start: { ort: [0, 0, 0], blick: 0 } };
  if (anschluss?.format !== 'spielwerk-anschluss' || anschluss.version !== 1) sag('format', 'muss „spielwerk-anschluss“, version 1 sein.', 'Berichtigen.');
  const rollen = anschluss?.rollen ?? {};
  for (const [name, r] of Object.entries(rollen)) {
    if (name === 'wasser') { if (Number.isFinite(r.hoehe)) welt.wasser = r.hoehe; else sag('rollen.wasser.hoehe', 'fehlt.', 'Den Wasserstand in Metern nennen.'); continue; }
    if (name === 'start') { if (Array.isArray(r.punkt) && r.punkt.length === 3) welt.start = { ort: [...r.punkt], blick: ((r.blick ?? 0) * Math.PI) / 180 }; else sag('rollen.start.punkt', 'fehlt.', '[x, y, z] nennen.'); continue; }
    const ks = knoten(szene, r.knoten ?? []);
    if (!ks.length) { sag(`rollen.${name}.knoten`, `trifft keinen Knoten der Szene (${(r.knoten ?? []).join(', ')}).`, 'Die Namen der Knoten in der Szene nachsehen.'); continue; }
    if (r.stoss === 'netz') welt.boden = bodenraster(THREE, ks, grenzen.raster);
    else if (r.stoss === 'kasten') welt.kaesten.push(...ks.map((k) => kasten(THREE, k)).filter(Boolean));
    else sag(`rollen.${name}.stoss`, 'muss „netz“ oder „kasten“ sein.', 'Berichtigen.');
  }
  if (!welt.boden) sag('rollen.boden', 'fehlt: ohne Boden fällt der Spieler ins Leere.', 'Eine Rolle mit "stoss": "netz" anlegen.');
  const dinge = new Map();
  for (const [id, name] of Object.entries(anschluss?.dinge ?? {})) {
    if (!Object.hasOwn(spiel.dinge ?? {}, id)) { sag(`dinge.${id}`, 'steht nicht in spiel.json.', 'Dort anlegen oder hier entfernen.'); continue; }
    const [k] = knoten(szene, [name]);
    if (k) dinge.set(id, k); else sag(`dinge.${id}`, `Den Knoten „${name}“ gibt es nicht.`, 'Den Namen berichtigen.');
  }
  for (const id of Object.keys(spiel.dinge ?? {})) if (!dinge.has(id)) befunde.push({ schwere: 'hinweis', ort: `anschluss.dinge.${id}`, text: 'Dieses Ding hat keinen Knoten und ist unsichtbar.', tun: 'Einen Knoten nennen, falls man es sehen soll.' });
  return { welt, dinge, befunde };
}
