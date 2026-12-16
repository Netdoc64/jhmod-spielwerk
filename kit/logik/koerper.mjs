// Der Körper des Spielers: gehen, springen, schwimmen, an Kästen und Hängen stehen bleiben. Rein gerechnet, ohne Grafik.
//
// Boden ist ein Raster aus Höhen (so liest ihn der Anschluss aus jeder Welt), feste Dinge sind Kästen, die um die Hochachse
// gedreht sein dürfen. Das reicht für Stufe 1 und ergibt auf demselben Rechner immer dasselbe. Einheit Meter, y nach oben.

/** Höhe des Bodens an einem Ort. raster: {x0, z0, weite, breite, tiefe, werte}; ohne Wert: -Infinity (kein Boden). */
export function bodenhoehe(raster, x, z) {
  if (!raster) return -Infinity;
  const u = (x - raster.x0) / raster.weite;
  const v = (z - raster.z0) / raster.weite;
  const i = Math.floor(u);
  const j = Math.floor(v);
  if (i < 0 || j < 0 || i + 1 >= raster.breite || j + 1 >= raster.tiefe) return -Infinity;
  const w = (a, b) => raster.werte[b * raster.breite + a] ?? -Infinity;
  const [a, b, c, d] = [w(i, j), w(i + 1, j), w(i, j + 1), w(i + 1, j + 1)];
  // Am Rand des Bodens gilt die höchste Ecke, die es gibt, statt ins Leere zu mitteln.
  if (![a, b, c, d].every(Number.isFinite)) return Math.max(a, b, c, d);
  const s = u - i;
  const t = v - j;
  return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
}

/** Ort in den Achsen eines Kastens. */
function innen(kasten, x, z) {
  const c = Math.cos(kasten.dreh ?? 0);
  const s = Math.sin(kasten.dreh ?? 0);
  const dx = x - kasten.ort[0];
  const dz = z - kasten.ort[2];
  return [c * dx - s * dz, s * dx + c * dz, c, s];
}

const halb = (k, i) => k.mass[i] / 2;
export const oben = (k) => k.ort[1] + halb(k, 1);
export const unten = (k) => k.ort[1] - halb(k, 1);

/** Steht ein Kreis mit diesem Radius über oder in diesem Kasten? */
export function ueberdeckt(kasten, x, z, radius = 0) {
  const [u, v] = innen(kasten, x, z);
  const du = Math.max(0, Math.abs(u) - halb(kasten, 0));
  const dv = Math.max(0, Math.abs(v) - halb(kasten, 2));
  return du * du + dv * dv <= radius * radius;
}

/** Schiebt einen Kreis waagrecht aus einem Kasten heraus; liefert den neuen Ort. */
function hinaus(kasten, x, z, radius) {
  const [u, v, c, s] = innen(kasten, x, z);
  const a = halb(kasten, 0);
  const b = halb(kasten, 2);
  const nu = Math.max(-a, Math.min(a, u));
  const nv = Math.max(-b, Math.min(b, v));
  let du = u - nu;
  let dv = v - nv;
  const d = Math.hypot(du, dv);
  if (d >= radius) return [x, z];
  if (d > 1e-9) { const f = (radius - d) / d; du *= f; dv *= f; } else if (a - Math.abs(u) < b - Math.abs(v)) {
    du = (a - Math.abs(u) + radius) * (u < 0 ? -1 : 1); dv = 0;
  } else { dv = (b - Math.abs(v) + radius) * (v < 0 ? -1 : 1); du = 0; }
  return [x + c * du + s * dv, z - s * du + c * dv];
}

/**
 * Ein Schritt. koerper: {ort, tempo, steht, schwimmt}, wird geändert. eingabe: {vor, seit, blick, springt, laeuft}; blick in
 * Bogenmaß, 0 schaut nach -z. welt: {boden, kaesten, wasser}. werte: Zahlen des Spielers (grenzen.json).
 */
export function schritt(koerper, eingabe, welt, werte, dt) {
  const p = koerper.ort;
  const v = koerper.tempo;
  const laenge = Math.max(1, Math.hypot(eingabe.vor, eingabe.seit));
  const vor = eingabe.vor / laenge;
  const seit = eingabe.seit / laenge;
  const wasser = welt.wasser ?? -Infinity;
  const tempo = koerper.schwimmt ? werte.schwimmTempo : eingabe.laeuft ? werte.laufTempo : werte.tempo;
  const s = Math.sin(eingabe.blick);
  const c = Math.cos(eingabe.blick);
  v[0] = (-s * vor + c * seit) * tempo;
  v[2] = (-c * vor - s * seit) * tempo;

  // Worauf könnte er hier stehen? Boden oder die Oberseite eines Kastens, die höchstens eine Stufe höher liegt.
  const grund = (x, z, fuss) => {
    let h = bodenhoehe(welt.boden, x, z);
    for (const k of welt.kaesten) { const o = oben(k); if (o <= fuss + werte.stufe && o > h && ueberdeckt(k, x, z, werte.radius * 0.6)) h = o; }
    return h;
  };

  // Waagrecht, jede Achse für sich: so gleitet er an einer Wand entlang, statt kleben zu bleiben.
  for (const achse of [0, 2]) {
    const weg = v[achse] * dt;
    if (!weg) continue;
    const neu = [p[0], p[2]];
    neu[achse ? 1 : 0] += weg;
    const h = bodenhoehe(welt.boden, neu[0], neu[1]);
    // Kein Boden: Ende der Welt. Zu steil, und er steht gerade nicht höher: nicht hinauf.
    if (h === -Infinity) continue;
    if (h > p[1] + 0.001 && h - Math.max(bodenhoehe(welt.boden, p[0], p[2]), p[1] - werte.stufe) > werte.steigung * Math.abs(weg) + 0.001) continue;
    p[0] = neu[0];
    p[2] = neu[1];
  }
  for (let runde = 0; runde < 2; runde++) {
    for (const k of welt.kaesten) {
      if (oben(k) <= p[1] + werte.stufe || unten(k) >= p[1] + werte.hoehe) continue;
      [p[0], p[2]] = hinaus(k, p[0], p[2], werte.radius);
    }
  }

  const boden = grund(p[0], p[2], p[1]);
  const schwebe = wasser - werte.eintauchen;
  koerper.schwimmt = boden < schwebe && p[1] <= schwebe + 0.05;
  if (koerper.schwimmt) {
    // Auftrieb: sanft an die Oberfläche, mit einem Sprung heraus.
    v[1] = eingabe.springt ? werte.sprung * 0.75 : (schwebe - p[1]) * 4;
    p[1] += v[1] * dt;
    koerper.steht = false;
    return koerper;
  }
  if (koerper.steht && eingabe.springt) { v[1] = werte.sprung; koerper.steht = false; }
  v[1] -= werte.schwerkraft * dt;
  let y = p[1] + v[1] * dt;
  if (v[1] > 0) {
    for (const k of welt.kaesten) {
      const u = unten(k);
      if (p[1] + werte.hoehe <= u && y + werte.hoehe > u && ueberdeckt(k, p[0], p[2], werte.radius * 0.6)) { y = u - werte.hoehe; v[1] = 0; }
    }
  }
  // Bergab bleibt er am Boden, solange er nicht springt.
  if (y <= boden || (koerper.steht && v[1] <= 0 && y - boden < werte.stufe)) { y = boden; v[1] = 0; koerper.steht = true; } else koerper.steht = false;
  p[1] = y;
  return koerper;
}
