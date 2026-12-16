// Startet ein Spiel im Browser: Welt bauen, anschließen, Logik im festen Takt, Anzeige im Takt des Bildschirms.
//
//   import { starte } from '../../kit/start.mjs';
//   starte({ spiel, anschluss, bauen });
//
// WebGPU, wenn es das gibt, sonst WebGL 2. Nichts kommt aus dem Netz.
import grenzen from './grenzen.json' with { type: 'json' };
import belegung from './sicht/belegung.json' with { type: 'json' };
import texte from './sicht/texte.json' with { type: 'json' };
import fassung from './fassung.json' with { type: 'json' };
import { anschliessen } from './anschluss.mjs';
import { erzeugeSpiel } from './logik/spiel.mjs';
import { erzeugeEingabe } from './sicht/eingabe.mjs';
import { ARTEN, kameraLage } from './sicht/kamera.mjs';
import { erzeugeOberflaeche } from './sicht/oberflaeche.mjs';
import { erzeugeSpeicher } from './sicht/speicher.mjs';
import { erzeugeTon } from './sicht/ton.mjs';

async function zeichner(art) {
  if (art !== 'webgl' && navigator.gpu && await navigator.gpu.requestAdapter()) {
    const THREE = await import('../fremd/three/three.webgpu.js');
    const z = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
    await z.init();
    return { THREE, z };
  }
  const THREE = await import('../fremd/three/three.module.js');
  return { THREE, z: new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) };
}

/** Schlichte Gestalt des Spielers für die dritte Person; eine Welt kann eine eigene mitbringen (spieler). */
function gestalt(THREE, hoehe) {
  const g = new THREE.Group();
  const stoff = (farbe) => new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.8 });
  const rumpf = new THREE.Mesh(new THREE.CapsuleGeometry(hoehe * 0.15, hoehe * 0.42, 6, 14), stoff(0xd0693f));
  rumpf.position.y = hoehe * 0.38;
  const kopf = new THREE.Mesh(new THREE.SphereGeometry(hoehe * 0.12, 18, 12), stoff(0xe8bf99));
  kopf.position.y = hoehe * 0.86;
  const nase = new THREE.Mesh(new THREE.SphereGeometry(hoehe * 0.025, 8, 6), stoff(0xc98f68));
  nase.position.set(0, hoehe * 0.86, -hoehe * 0.12);
  for (const m of [rumpf, kopf, nase]) { m.castShadow = true; g.add(m); }
  return g;
}

const winkelnah = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
const misch = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

export async function starte({ spiel: daten, anschluss, bauen, wurzel = document.body }) {
  const feld = document.createElement('div');
  feld.className = 'sw';
  wurzel.append(feld);
  let laeuft = false; // die Zeit im Spiel geht weiter
  let menueAuf = 'start';
  let o = null;
  const stoerung = (text) => { if (o) o.stoerung(text); else feld.textContent = text; };
  addEventListener('error', (e) => stoerung(`${texte.fehler} ${e.message}`));
  addEventListener('unhandledrejection', (e) => stoerung(`${texte.fehler} ${e.reason?.message ?? e.reason}`));
  try {
    const { THREE, z } = await zeichner(new URLSearchParams(location.search).get('art'));
    const bau = await bauen(THREE, {});
    const { welt, dinge, befunde } = anschliessen({ THREE, anschluss, szene: bau.szene, spiel: daten, grenzen });
    const schlimm = befunde.find((b) => b.schwere === 'fehler');
    if (schlimm) throw new Error(`${schlimm.ort} ${schlimm.text}`);
    const spiel = erzeugeSpiel({ spiel: daten, welt, grenzen });
    const speicher = erzeugeSpeicher({ spielId: daten.id, plaetze: grenzen.speicher.plaetze });
    const einstellungen = speicher.einstellungen();
    einstellungen.kamera ??= daten.kamera?.art ?? ARTEN[0];
    const hoehe = daten.spieler?.hoehe ?? grenzen.spieler.hoehe;
    const person = bau.spieler ?? gestalt(THREE, hoehe);
    bau.szene.add(person);
    const ton = erzeugeTon({ toene: daten.toene, klang: daten.klang, laut: () => einstellungen.laut, melde: stoerung });
    const flaeche = z.domElement;
    feld.append(flaeche);
    const eingabe = erzeugeEingabe({ flaeche, belegung, empfindlich: () => einstellungen.maus });

    let wahl = null;
    const anfang = () => { eingabe.blick.dreh = spiel.stand().spieler.blick; eingabe.blick.nick = -0.12; vorher = null; };
    const los = () => { menueAuf = null; laeuft = true; o.zu(); eingabe.offen(true); ton.wecke(); };
    const sichern = (platz) => speicher.speichern(platz, spiel.speichern(), { sekunden: spiel.stand().takt / grenzen.takt });
    const zeigeMenue = (art, gespeichert = '') => {
      menueAuf = art;
      laeuft = false;
      eingabe.offen(false);
      document.exitPointerLock?.();
      if (art === 'pause') ton.halt(true); // am Ende klingt der letzte Ton noch aus
      o.menue({ art, ende: spiel.stand().ende, plaetze: speicher.liste(), einstellungen, kameras: ARTEN.filter((a) => a !== 'fest' || daten.kamera?.ort), gespeichert });
    };
    o = erzeugeOberflaeche({
      wurzel: feld, spiel: daten, texte,
      rufe: {
        finger: eingabe.finger, druecke: eingabe.druecke, waehle: (nr) => { wahl = nr; },
        weiter: los,
        neu: () => { spiel.neu(); anfang(); los(); },
        laden: (platz) => { const grund = spiel.laden(speicher.lesen(platz)); if (grund) { zeigeMenue(menueAuf, grund); return; } anfang(); los(); },
        speichern: (platz) => zeigeMenue('pause', sichern(platz) ?? texte.gespeichert),
        einstellen: (e) => { Object.assign(einstellungen, e); speicher.einstellen(einstellungen); },
      },
    });

    z.shadowMap.enabled = true;
    const kamera = bau.kamera;
    const groesse = () => {
      z.setPixelRatio(Math.min(devicePixelRatio, 2));
      z.setSize(innerWidth, innerHeight);
      kamera.aspect = innerWidth / innerHeight;
      kamera.updateProjectionMatrix();
    };
    addEventListener('resize', groesse);
    groesse();
    // Verdeckt läuft kein Spiel weiter; beim Schließen ist der letzte Stand gesichert.
    document.addEventListener('visibilitychange', () => { if (document.hidden && laeuft) { sichern('selbst'); zeigeMenue('pause'); } });
    addEventListener('pagehide', () => { if (laeuft) sichern('selbst'); });

    let vorher = null; // Orte nach dem vorigen Schritt, für ruhige Bewegung zwischen zwei Schritten
    const merke = () => { const s = spiel.stand(); return { ort: [...s.spieler.ort], dinge: Object.fromEntries(Object.entries(s.dinge).map(([id, d]) => [id, { ort: [...d.ort], dreh: d.dreh }])) }; };
    let personDreh = welt.start.blick;
    let gesichert = 0;
    let zeit = 0;

    function bild(anteil = 1) {
      const s = spiel.stand();
      const alt = vorher ?? merke();
      // Sprünge an einen anderen Ort (Ankunft) werden nicht überblendet.
      const glatt = (a, b) => (Math.hypot(...a.map((x, i) => x - b[i])) > 1.5 ? b : misch(a, b, anteil));
      const ort = glatt(alt.ort, s.spieler.ort);
      for (const [id, k] of dinge) {
        const d = s.dinge[id];
        k.visible = d.da;
        k.position.set(...glatt(alt.dinge[id].ort, d.ort));
        k.rotation.y = d.dreh;
      }
      const art = einstellungen.kamera;
      const lage = kameraLage({ art, spieler: ort, blick: eingabe.blick, hoehe, boden: welt.boden, fest: daten.kamera?.ort });
      kamera.position.set(...lage.ort);
      kamera.lookAt(...lage.ziel);
      person.visible = art !== 'erste';
      person.position.set(...ort);
      const [vx, , vz] = s.spieler.tempo;
      if (Math.hypot(vx, vz) > 0.2) personDreh += (winkelnah(Math.atan2(-vx, -vz), personDreh) - personDreh) * 0.2;
      person.rotation.y = personDreh;
      ton.ohr(lage.ort, lage.ziel);
      bau.bild?.(zeit);
      o.zeige(s, laeuft ? spiel.hinweis() : null, spiel.antworten());
      z.render(bau.szene, kamera);
    }

    const DT = 1 / grenzen.takt;
    let rest = 0;
    let zuletzt = null;
    let anzeige = true;
    z.setAnimationLoop((jetzt) => {
      const dt = zuletzt === null ? 0 : Math.min((jetzt - zuletzt) / 1000, 0.25);
      zuletzt = jetzt;
      if (!anzeige) return;
      zeit += dt;
      const { eingabe: e, tasten } = eingabe.hole(dt);
      if (tasten.has('menue') && menueAuf !== 'start' && menueAuf !== 'ende') { if (laeuft) zeigeMenue('pause'); else los(); }
      if (tasten.has('kamera')) einstellungen.kamera = einstellungen.kamera === 'erste' ? 'dritte' : 'erste';
      if (laeuft) {
        rest += dt;
        let einmal = { benutzt: e.benutzt, weiter: e.weiter, wahl };
        for (let n = 0; rest >= DT; rest -= DT) {
          // Kommt der Rechner nicht nach, steht die Zeit kurz, statt in riesigen Schritten zu rasen.
          if (++n > grenzen.nachholenMax) { rest = 0; break; }
          vorher = merke();
          spiel.schritt({ ...e, ...einmal });
          einmal = { benutzt: false, weiter: false, wahl: null };
          wahl = null;
        }
        // Ein Druck, der in kein Schrittraster fiel, geht ins nächste Bild mit.
        if (einmal.benutzt) eingabe.druecke('benutzt');
        else if (einmal.weiter) eingabe.druecke('springt');
        for (const m of spiel.meldungen()) { if (m.art === 'ton') ton.spiele(m.ton, m.ort); if (m.art === 'fehler') stoerung(m.text); }
        const s = spiel.stand();
        if (s.takt - gesichert > grenzen.speicher.selbstSekunden * grenzen.takt || s.takt < gesichert) { gesichert = s.takt; const grund = sichern('selbst'); if (grund) stoerung(grund); }
        if (s.ende) zeigeMenue('ende');
      }
      bild(laeuft ? rest / DT : 1);
    });
    anfang();
    zeigeMenue('start');
    if (fassung.entwicklung) (await import('./pruefzugang.mjs')).pruefzugang({ spiel, anzeige: (an) => { anzeige = an; if (!an) { o.zu(); menueAuf = null; laeuft = an; } else los(); }, bild });
  } catch (e) {
    stoerung(`${texte.startFehler} ${e.message}`);
    throw e;
  }
}
