// Ein laufendes Spiel ohne Grafik: fester Zeitschritt, ein Zustand aus reinen Daten, Regeln aus spiel.json.
// Dieselben Eingaben ergeben denselben Zustand. Keine Uhr, kein Zufall von außen, kein DOM: die Anzeige liest nur.
import { schritt as bewegen, ueberdeckt } from './koerper.mjs';
import { AKTIONEN, artVon, passt, trifftZu } from './regeln.mjs';

export const RUHE = Object.freeze({ vor: 0, seit: 0, blick: null, springt: false, laeuft: false, benutzt: false, weiter: false, wahl: null });
export const FASSUNG = 1;

const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Liegt ein Ort in einer Zone? Kreis (radius) oder Kasten (mass, dreh); hoehe begrenzt nach oben und unten. */
export function inZone(zone, ort) {
  if (Math.abs(ort[1] - zone.ort[1]) > (zone.hoehe ?? 4) / 2) return false;
  return zone.radius ? Math.hypot(ort[0] - zone.ort[0], ort[2] - zone.ort[2]) <= zone.radius : ueberdeckt(zone, ort[0], ort[2]);
}

/** Ort und Blick auf einer Bahn nach einer Strecke; am Ende der letzte Punkt. */
export function aufBahn(punkte, strecke) {
  let rest = strecke;
  for (let i = 1; i < punkte.length; i++) {
    const [a, b] = [punkte[i - 1], punkte[i]];
    const l = abstand(a, b);
    const dreh = Math.atan2(a[0] - b[0], a[2] - b[2]);
    if (rest <= l || i === punkte.length - 1) {
      const t = l > 0 ? Math.min(1, rest / l) : 1;
      return { ort: a.map((x, j) => x + (b[j] - x) * t), dreh, fertig: rest >= l && i === punkte.length - 1 };
    }
    rest -= l;
  }
  return { ort: [...punkte[0]], dreh: 0, fertig: true };
}

/**
 * spiel: spiel.json, welt: {boden, kaesten, wasser, start: {ort, blick}} aus dem Anschluss, grenzen: grenzen.json.
 * Liefert {schritt, stand, speichern, laden, hinweis, meldungen}.
 */
export function erzeugeSpiel({ spiel, welt, grenzen }) {
  const dt = 1 / grenzen.takt;
  const werte = { ...grenzen.spieler, ...spiel.spieler };
  let stand;
  let meldungen = []; // für die Anzeige: Töne, Texte, Ereignisse; gehören nicht zum Zustand
  let schlange = [];

  function neu() {
    stand = {
      fassung: FASSUNG, takt: 0, ende: null, zonen: [], inventar: {}, aufgaben: {}, merker: {}, gelaufen: {}, dialog: null, fahrt: null, text: null,
      spieler: { ort: [...welt.start.ort], tempo: [0, 0, 0], blick: welt.start.blick ?? 0, steht: false, schwimmt: false },
      dinge: Object.fromEntries(Object.entries(spiel.dinge ?? {}).map(([id, d]) => [id, { ort: [...d.ort], dreh: d.dreh ?? 0, frei: d.gesperrt !== true, da: d.verborgen !== true }])),
    };
    meldungen = [];
    schlange = [{ ereignis: 'start' }];
    ereignisse();
  }

  // Feste Dinge stoßen dort, wo sie gerade stehen; wer fährt, stößt nicht an sein eigenes Boot.
  const kaesten = () => [...welt.kaesten, ...Object.entries(spiel.dinge ?? {}).flatMap(([id, d]) => {
    const s = stand.dinge[id];
    return d.stoss && s.da && stand.fahrt?.ding !== id ? [{ ort: [s.ort[0], s.ort[1] + d.stoss.mass[1] / 2, s.ort[2]], mass: d.stoss.mass, dreh: s.dreh }] : [];
  })];

  function ereignisse() {
    let n = 0;
    while (schlange.length) {
      // Regeln dürfen sich gegenseitig auslösen, aber nicht ewig: dann ist das Spiel falsch gebaut, und das wird gesagt.
      if (++n > grenzen.regeln.ketteMax) { schlange = []; meldungen.push({ art: 'fehler', text: 'Regeln lösen sich gegenseitig endlos aus.' }); return; }
      const e = schlange.shift();
      meldungen.push({ art: 'ereignis', ...e });
      (spiel.regeln ?? []).forEach((r, i) => {
        const id = r.id ?? `regel_${i + 1}`;
        if (stand.ende || (r.einmal !== false && stand.gelaufen[id])) return;
        if (!passt(r.wenn, e) || !(r.falls ?? []).every((b) => trifftZu(b, stand))) return;
        stand.gelaufen[id] = (stand.gelaufen[id] ?? 0) + 1;
        for (const a of r.dann) tun(a);
      });
    }
  }

  function tun(a) {
    const s = stand;
    switch (artVon(AKTIONEN, a)) {
      case 'aufgabe':
        if (s.aufgaben[a.aufgabe] === a.stand) break;
        s.aufgaben[a.aufgabe] = a.stand;
        schlange.push({ ereignis: 'aufgabe', aufgabe: a.aufgabe, stand: a.stand });
        break;
      case 'dialog': dialogStart(a.dialog); break;
      case 'gib': s.inventar[a.gib] = (s.inventar[a.gib] ?? 0) + (a.anzahl ?? 1); break;
      case 'nimm': s.inventar[a.nimm] = Math.max(0, (s.inventar[a.nimm] ?? 0) - (a.anzahl ?? 1)); break;
      case 'merker': s.merker[a.merker] = a.wert; break;
      case 'freigeben': s.dinge[a.freigeben].frei = true; break;
      case 'sperren': s.dinge[a.sperren].frei = false; break;
      case 'zeige': s.dinge[a.zeige].da = true; break;
      case 'verberge': s.dinge[a.verberge].da = false; break;
      case 'fahre': s.fahrt = { bahn: a.fahre, ding: a.ding, strecke: 0, mit: a.mit_spieler === true }; break;
      case 'setze_spieler':
        s.spieler.ort = [...a.setze_spieler];
        s.spieler.tempo = [0, 0, 0];
        if (a.blick !== undefined) s.spieler.blick = (a.blick * Math.PI) / 180;
        break;
      case 'ton': meldungen.push({ art: 'ton', ton: a.ton, ort: [...s.spieler.ort] }); break;
      case 'text': s.text = { text: a.text, bis: s.takt + Math.round((a.sekunden ?? 4) * grenzen.takt) }; break;
      case 'ende': s.ende = a.ende; break;
      default: meldungen.push({ art: 'fehler', text: `Unbekannte Aktion: ${JSON.stringify(a)}` });
    }
  }

  function dialogStart(id) {
    const d = spiel.dialoge[id];
    stand.dialog = { id, zeile: 0, bis: zeilenEnde(d.zeilen[0]) };
  }
  const zeilenEnde = (text) => stand.takt + Math.round(Math.max(grenzen.dialog.mindestSekunden, text.length / grenzen.dialog.zeichenJeSekunde) * grenzen.takt);
  /** Antworten, die gerade offen sind, mit ihrer Nummer in der Datei. */
  const antworten = () => {
    const d = stand.dialog && spiel.dialoge[stand.dialog.id];
    if (!d?.antworten || stand.dialog.zeile < d.zeilen.length - 1) return [];
    return d.antworten.map((a, nr) => ({ nr, text: a.text, frei: (a.falls ?? []).every((b) => trifftZu(b, stand)) })).filter((a) => a.frei);
  };
  function dialogTakt(e) {
    const { id } = stand.dialog;
    const d = spiel.dialoge[id];
    const offen = antworten();
    if (offen.length) {
      const a = offen.find((x) => x.nr === e.wahl);
      if (!a) return;
      stand.dialog = null;
      schlange.push({ ereignis: 'dialog_ende', dialog: id });
      for (const x of d.antworten[a.nr].dann ?? []) tun(x);
      return;
    }
    if (!e.weiter && !e.benutzt && stand.takt < stand.dialog.bis) return;
    if (stand.dialog.zeile < d.zeilen.length - 1) {
      stand.dialog.zeile++;
      stand.dialog.bis = zeilenEnde(d.zeilen[stand.dialog.zeile]);
      return;
    }
    stand.dialog = null;
    schlange.push({ ereignis: 'dialog_ende', dialog: id });
  }

  /** Was könnte der Spieler hier gerade benutzen? Das nächste Ding in Reichweite. */
  function greifbar() {
    if (stand.dialog || stand.fahrt || stand.ende) return null;
    const p = stand.spieler.ort;
    let beste = null;
    for (const [id, d] of Object.entries(spiel.dinge ?? {})) {
      const s = stand.dinge[id];
      if (!s.da || !(d.nimmt || d.benutzbar)) continue;
      const weit = abstand([p[0], p[1] + werte.hoehe / 2, p[2]], [s.ort[0], s.ort[1] + (d.griff ?? 0.3), s.ort[2]]);
      if (weit <= (d.reichweite ?? werte.reichweite) && (!beste || weit < beste.weit)) beste = { id, weit, frei: s.frei };
    }
    return beste;
  }

  function benutzen() {
    const g = greifbar();
    if (!g) return;
    const d = spiel.dinge[g.id];
    if (!g.frei) { stand.text = { text: d.gesperrtText ?? 'Das geht noch nicht.', bis: stand.takt + 3 * grenzen.takt }; return; }
    if (d.nimmt) {
      stand.inventar[d.nimmt] = (stand.inventar[d.nimmt] ?? 0) + (d.anzahl ?? 1);
      stand.dinge[g.id].da = false;
      schlange.push({ ereignis: 'nimmt', ding: g.id });
    } else schlange.push({ ereignis: 'benutzt', ding: g.id });
  }

  function fahren() {
    const f = stand.fahrt;
    const b = spiel.bahnen[f.bahn];
    f.strecke += b.tempo * dt;
    const l = aufBahn(b.punkte, f.strecke);
    stand.dinge[f.ding].ort = l.ort;
    stand.dinge[f.ding].dreh = l.dreh;
    if (f.mit) {
      stand.spieler.ort = [l.ort[0], l.ort[1] + (spiel.dinge[f.ding].sitz ?? 0.3), l.ort[2]];
      stand.spieler.tempo = [0, 0, 0];
    }
    if (l.fertig) { stand.fahrt = null; schlange.push({ ereignis: 'ankommt', bahn: f.bahn }); }
  }

  /** Ein fester Schritt. Eingaben wie RUHE; was fehlt, ist Ruhe. Nach dem Ende geschieht nichts mehr. */
  function schritt(eingabe = RUHE) {
    if (stand.ende) return stand;
    const e = { ...RUHE, ...eingabe };
    stand.takt++;
    const s = stand.spieler;
    if (Number.isFinite(e.blick)) s.blick = e.blick;
    const redet = stand.dialog !== null;
    if (redet) dialogTakt(e);
    else if (e.benutzt) benutzen();
    if (stand.fahrt) fahren();
    // Beim Reden steht er, beim Mitfahren trägt ihn das Boot.
    if (!stand.fahrt?.mit) bewegen(s, redet ? { ...RUHE, blick: s.blick } : { ...e, blick: s.blick }, { ...welt, kaesten: kaesten() }, werte, dt);
    if (stand.text && stand.takt >= stand.text.bis) stand.text = null;
    for (const [id, z] of Object.entries(spiel.zonen ?? {})) {
      const drin = inZone(z, s.ort);
      const war = stand.zonen.includes(id);
      if (drin === war) continue;
      stand.zonen = drin ? [...stand.zonen, id].sort() : stand.zonen.filter((x) => x !== id);
      schlange.push({ ereignis: drin ? 'betritt' : 'verlaesst', zone: id });
    }
    for (const r of spiel.regeln ?? []) if (r.wenn.ereignis === 'nach' && Math.round(r.wenn.sekunden * grenzen.takt) === stand.takt) schlange.push({ ereignis: 'nach', sekunden: r.wenn.sekunden });
    ereignisse();
    return stand;
  }

  neu();
  return {
    schritt,
    neu,
    stand: () => stand,
    antworten,
    /** Was „Benutzen“ jetzt täte: {id, frei, titel, tut} oder null. */
    hinweis() {
      const g = greifbar();
      if (!g) return null;
      const d = spiel.dinge[g.id];
      return { id: g.id, frei: g.frei, titel: d.titel, tut: d.nimmt ? 'nehmen' : d.tut ?? 'benutzen' };
    },
    /** Was seit dem letzten Abholen geschah (Töne, Ereignisse, Fehler). */
    meldungen() { const m = meldungen; meldungen = []; return m; },
    speichern: () => ({ format: 'spielwerk-stand', spiel: spiel.id, spielFassung: spiel.fassung, stand: structuredClone(stand) }),
    /** Liefert null oder den Grund, warum dieser Spielstand nicht passt. Dann bleibt alles, wie es war. */
    laden(d) {
      if (d?.format !== 'spielwerk-stand' || d.spiel !== spiel.id) return 'Dieser Spielstand gehört zu einem anderen Spiel.';
      if (d.stand?.fassung !== FASSUNG || d.spielFassung !== spiel.fassung) return 'Dieser Spielstand stammt aus einer anderen Fassung des Spiels.';
      stand = structuredClone(d.stand);
      meldungen = [];
      schlange = [];
      return null;
    },
  };
}
