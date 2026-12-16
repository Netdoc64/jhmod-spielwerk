// Der Probelauf: spielt ein Spiel ohne Grafik nach einer Liste und vergleicht das Ende. Läuft in Node in Sekunden.
//
// Schritte der Liste (probelaeufe/<name>.json):
// | Schritt | Tut |
// |---|---|
// | {"gehe": [x, z]} oder {"gehe": "<ding>"} oder {"gehe": "<zone>"} | geradeaus dorthin; "laeuft": true, "springt": true |
// | {"benutze": true} | was in Reichweite liegt |
// | {"waehle": 0} | Antwort im Dialog (Nummer in der Datei) |
// | {"weiter": true} | Dialog bis zur Antwort oder zum Ende weiterklicken |
// | {"warte": 2} | Sekunden; mit "bis": "ankunft" bis die Fahrt endet |
// | {"halte": {"vor": 1, "springt": true}, "sekunden": 2} | rohe Eingabe |
import { RUHE, erzeugeSpiel, inZone } from './spiel.mjs';
import { artVon } from './regeln.mjs';

const SCHRITTE = { gehe: 1, benutze: 1, waehle: 1, weiter: 1, warte: 1, halte: 1 };

/** Kurze Summe über einen Zustand, um zwei Läufe zu vergleichen (FNV-1a, 53 Bit genügen hier). */
export function summe(daten) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const c of JSON.stringify(daten)) { a = Math.imul(a ^ c.codePointAt(0), 0x01000193) >>> 0; b = Math.imul(b ^ a, 0x85ebca6b) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/**
 * Liefert {ok, gruende, stand, takte, summe, eingaben}. eingaben ist die Liste der rohen Eingaben je Takt: mit
 * wiederhole() ergibt sie denselben Zustand. speichernBei: nach so vielen Takten einmal speichern und in ein neues Spiel laden.
 */
export function probelauf({ spiel, welt, grenzen, lauf, speichernBei = null }) {
  let s = erzeugeSpiel({ spiel, welt, grenzen });
  const eingaben = [];
  const gruende = [];
  const hoechstens = (lauf.hoechstensSekunden ?? grenzen.probelauf.hoechstensSekunden) * grenzen.takt;
  const takt = (e = {}) => {
    const voll = { ...RUHE, ...e };
    s.schritt(voll);
    eingaben.push(voll);
    for (const m of s.meldungen()) if (m.art === 'fehler') gruende.push(m.text);
    if (eingaben.length === speichernBei) {
      const gespeichert = JSON.parse(JSON.stringify(s.speichern()));
      s = erzeugeSpiel({ spiel, welt, grenzen });
      const grund = s.laden(gespeichert);
      if (grund) gruende.push(grund);
    }
    return eingaben.length < hoechstens && !s.stand().ende;
  };
  const ziel = (wohin) => {
    if (Array.isArray(wohin)) return wohin;
    const ort = s.stand().dinge[wohin]?.ort ?? spiel.zonen?.[wohin]?.ort;
    return ort ? [ort[0], ort[2]] : null;
  };

  (lauf.schritte ?? []).every((b, i) => {
    const ort = `schritte[${i}]`;
    const nein = (text) => { gruende.push(`${ort}: ${text}`); return false; };
    switch (artVon(SCHRITTE, b)) {
      case 'gehe': {
        let beste = Infinity;
        let seit = 0;
        for (;;) {
          // Ziele können sich bewegen; gemessen wird in jedem Takt neu.
          const z = ziel(b.gehe);
          if (!z) return nein(`Das Ziel „${b.gehe}“ gibt es nicht.`);
          const p = s.stand().spieler.ort;
          const weit = Math.hypot(z[0] - p[0], z[1] - p[2]);
          const zone = typeof b.gehe === 'string' && spiel.zonen?.[b.gehe];
          const griff = typeof b.gehe === 'string' && s.hinweis()?.id === b.gehe;
          if (griff || (zone ? inZone(zone, p) : weit <= grenzen.probelauf.angekommen)) return true;
          if (weit < beste - 0.02) { beste = weit; seit = 0; } else if (++seit > grenzen.probelauf.festSekunden * grenzen.takt) return nein(`Kommt nicht weiter bei [${p.map((x) => x.toFixed(1)).join(', ')}], noch ${weit.toFixed(1)} m.`);
          if (!takt({ vor: 1, blick: Math.atan2(p[0] - z[0], p[2] - z[1]), laeuft: b.laeuft === true, springt: b.springt === true })) return s.stand().ende ? true : nein('Die Zeit ist um.');
        }
      }
      case 'benutze': {
        const h = s.hinweis();
        if (!h && !s.stand().dialog) return nein('Hier ist nichts in Reichweite.');
        takt({ benutzt: true });
        return true;
      }
      case 'waehle': {
        if (!s.antworten().some((a) => a.nr === b.waehle)) return nein(`Die Antwort ${b.waehle} steht gerade nicht zur Wahl.`);
        takt({ wahl: b.waehle });
        return true;
      }
      case 'weiter':
        if (!s.stand().dialog) return nein('Es läuft kein Dialog.');
        while (s.stand().dialog && !s.antworten().length) if (!takt({ weiter: true })) break;
        return true;
      case 'warte': {
        if (b.bis === 'ankunft') { if (!s.stand().fahrt) return nein('Niemand fährt.'); while (s.stand().fahrt) if (!takt()) break; return true; }
        for (let n = Math.round(b.warte * grenzen.takt); n > 0; n--) if (!takt()) break;
        return true;
      }
      case 'halte':
        for (let n = Math.round((b.sekunden ?? 1) * grenzen.takt); n > 0; n--) if (!takt(b.halte)) break;
        return true;
      default: return nein('Diesen Schritt kennt der Probelauf nicht.');
    }
  });
  const stand = s.stand();
  const e = lauf.erwartet ?? {};
  if (e.ende !== undefined && stand.ende !== e.ende) gruende.push(`Ende: erwartet ${e.ende}, ist ${stand.ende}.`);
  if (e.zone !== undefined && !stand.zonen.includes(e.zone)) gruende.push(`Der Spieler steht nicht in der Zone ${e.zone}.`);
  for (const feld of ['aufgaben', 'inventar', 'merker']) for (const [id, w] of Object.entries(e[feld] ?? {})) if ((stand[feld][id] ?? null) !== w) gruende.push(`${feld}.${id}: erwartet ${w}, ist ${stand[feld][id] ?? null}.`);
  return { ok: gruende.length === 0, gruende, stand, takte: eingaben.length, summe: summe(stand), eingaben };
}

/** Spielt rohe Eingaben noch einmal und liefert die Summe des Endzustands. */
export function wiederhole({ spiel, welt, grenzen, eingaben }) {
  const s = erzeugeSpiel({ spiel, welt, grenzen });
  for (const e of eingaben) s.schritt(e);
  return summe(s.stand());
}
