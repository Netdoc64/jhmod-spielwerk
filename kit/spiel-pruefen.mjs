// Prüft ein Spiel und spielt seine Probeläufe, je zweimal und einmal mit Speichern und Laden mittendrin.
//
//   node kit/spiel-pruefen.mjs spiele/steg [--json]
//
// Ende mit 0: alles in Ordnung. Ende mit 1: mindestens ein Fehler. Verändert nichts.
import { fileURLToPath } from 'node:url';
import { GRENZEN, liesSpiel } from './lesen.mjs';
import { pruefeOrdner } from './ordner.mjs';
import { pruefeSpiel } from './logik/pruefen.mjs';
import { probelauf, wiederhole } from './logik/probelauf.mjs';

export async function pruefeAlles(ordner, mehr = {}) {
  const s = await liesSpiel(ordner);
  const befunde = [...s.befunde, ...(s.spiel ? pruefeSpiel(s.spiel, GRENZEN) : []), ...await pruefeOrdner(s.ordner, GRENZEN, mehr)];
  const laeufe = [];
  const gut = !befunde.some((b) => b.schwere === 'fehler');
  if (gut) {
    const teile = { spiel: s.spiel, welt: s.welt, grenzen: GRENZEN };
    for (const { name, lauf } of s.laeufe) {
      const r = probelauf({ ...teile, lauf });
      const gruende = [...r.gruende];
      if (wiederhole({ ...teile, eingaben: r.eingaben }) !== r.summe) gruende.push('Ein zweiter Lauf mit denselben Eingaben endet anders.');
      const h = probelauf({ ...teile, lauf, speichernBei: Math.max(1, Math.floor(r.takte / 2)) });
      if (r.ok && h.summe !== r.summe) gruende.push('Nach Speichern und Laden endet der Lauf anders.');
      laeufe.push({ name, sekunden: +(r.takte / GRENZEN.takt).toFixed(1), ende: r.stand.ende, summe: r.summe, gruende });
      for (const g of gruende) befunde.push({ schwere: 'fehler', ort: `probelaeufe/${name}`, text: g, tun: 'Spiel oder Probelauf anpassen.' });
    }
    if (!s.laeufe.some((l) => l.lauf.erwartet?.ende === 'gewonnen')) befunde.push({ schwere: 'hinweis', ort: 'probelaeufe', text: 'Kein Probelauf spielt bis zum Gewinn. Ob es zu schaffen ist, weiß also niemand.', tun: 'Einen anlegen, siehe kit/FORMAT.md.' });
  }
  return { ok: !befunde.some((b) => b.schwere === 'fehler'), befunde, laeufe };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ordner = process.argv[2];
  if (!ordner || ordner.startsWith('--')) { console.error('Aufruf: node kit/spiel-pruefen.mjs <Spielordner> [--json]'); process.exit(2); }
  const r = await pruefeAlles(ordner);
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const b of r.befunde) console.log(`${b.schwere === 'fehler' ? 'FEHLER ' : 'Hinweis'}  ${b.ort} ${b.text}\n         → ${b.tun}`);
    for (const l of r.laeufe) console.log(`${l.gruende.length ? 'FEHLER ' : 'gut    '}  Probelauf ${l.name}: ${l.sekunden} s im Spiel, Ende ${l.ende ?? 'offen'}, Summe ${l.summe}`);
    console.log(r.ok ? 'In Ordnung.' : 'Nicht in Ordnung.');
  }
  process.exit(r.ok ? 0 : 1);
}
