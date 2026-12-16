// Wo steht die Kamera? Rein gerechnet. Drei Arten: erste Person, dritte Person, feste Kamera (schaut dem Spieler nach).
import { bodenhoehe } from '../logik/koerper.mjs';

export const ARTEN = ['dritte', 'erste', 'fest'];

/** spieler: Ort der Füße. blick: {dreh, nick}. Liefert {ort, ziel}. */
export function kameraLage({ art, spieler, blick, hoehe, boden = null, fest = [0, 12, 24], abstand = 4.6 }) {
  const augen = [spieler[0], spieler[1] + hoehe * 0.92, spieler[2]];
  const c = Math.cos(blick.nick);
  const vor = [-Math.sin(blick.dreh) * c, Math.sin(blick.nick), -Math.cos(blick.dreh) * c];
  if (art === 'erste') return { ort: augen, ziel: augen.map((x, i) => x + vor[i]) };
  if (art === 'fest') return { ort: [...fest], ziel: augen };
  const ort = augen.map((x, i) => x - vor[i] * abstand + (i === 1 ? 0.35 : 0));
  // Nie unter den Boden: sonst schaut man von unten durch die Wiese.
  ort[1] = Math.max(ort[1], bodenhoehe(boden, ort[0], ort[2]) + 0.3);
  return { ort, ziel: augen };
}
