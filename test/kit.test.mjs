// Das Game Kit (kit/): Körper, Regeln, Prüfer, Probelauf, Anschluss, Anzeige-Rechnung, Ausgeben.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from '../fremd/three/three.module.js';
import { anschliessen, bodenraster, kasten, knoten } from '../kit/anschluss.mjs';
import { ausgeben } from '../kit/ausgeben.mjs';
import { GRENZEN, dateien, liesSpiel } from '../kit/lesen.mjs';
import { bodenhoehe, schritt } from '../kit/logik/koerper.mjs';
import { probelauf, summe, wiederhole } from '../kit/logik/probelauf.mjs';
import { pruefeSpiel } from '../kit/logik/pruefen.mjs';
import { RUHE, aufBahn, erzeugeSpiel } from '../kit/logik/spiel.mjs';
import { pruefeOrdner } from '../kit/ordner.mjs';
import { kameraLage } from '../kit/sicht/kamera.mjs';
import { erzeugeSpeicher } from '../kit/sicht/speicher.mjs';
import { pruefeAlles } from '../kit/spiel-pruefen.mjs';

const STEG = fileURLToPath(new URL('../spiele/steg', import.meta.url));
const flach = (h = 0, f = () => h) => ({ x0: -20, z0: -20, weite: 1, breite: 41, tiefe: 41, werte: Float64Array.from({ length: 1681 }, (_, i) => f((i % 41) - 20, Math.floor(i / 41) - 20)) });
const mensch = (ort) => ({ ort: [...ort], tempo: [0, 0, 0], steht: true, schwimmt: false });
const W = GRENZEN.spieler;
const gehe = (k, welt, sekunden, e = {}) => { for (let i = 0; i < sekunden * 60; i++) schritt(k, { ...RUHE, blick: 0, ...e }, welt, W, 1 / 60); return k; };
const grund = (mehr = {}) => ({ format: 'spielwerk-spiel', version: 1, id: 'x', fassung: 1, titel: 'X', regeln: [{ wenn: { ereignis: 'start' }, dann: [{ ende: 'gewonnen' }] }], ...mehr });
const spiele = (spiel, welt = { boden: flach(), kaesten: [], wasser: null, start: { ort: [0, 0, 0], blick: 0 } }) => erzeugeSpiel({ spiel, welt, grenzen: GRENZEN });
const fehler = (s) => pruefeSpiel(s, GRENZEN).filter((b) => b.schwere === 'fehler').map((b) => `${b.ort} ${b.text}`);

test('Körper: Tempo, Richtung, Sprunghöhe, Ende der Welt', () => {
  const welt = { boden: flach(), kaesten: [], wasser: null };
  const k = gehe(mensch([0, 0, 0]), welt, 2, { vor: 1 });
  assert.ok(Math.abs(k.ort[2] + 2 * W.tempo) < 0.01, 'Blick 0 geht nach -z');
  const schraeg = gehe(mensch([0, 0, 0]), welt, 1, { vor: 1, seit: 1 });
  assert.ok(Math.abs(Math.hypot(schraeg.ort[0], schraeg.ort[2]) - W.tempo) < 0.01, 'schräg ist nicht schneller');
  const s = mensch([0, 0, 0]);
  let hoch = 0;
  for (let i = 0; i < 90; i++) { schritt(s, { ...RUHE, blick: 0, springt: i === 0 }, welt, W, 1 / 60); hoch = Math.max(hoch, s.ort[1]); }
  assert.ok(Math.abs(hoch - W.sprung ** 2 / (2 * W.schwerkraft)) < 0.06, `${hoch}`);
  assert.ok(s.steht && s.ort[1] === 0);
  assert.ok(gehe(mensch([0, 0, 0]), welt, 20, { vor: 1 }).ort[2] >= -20, 'am Rand ist Schluss');
});

test('Körper: Wand hält und lässt gleiten, Stufe geht, Kiste nur mit Sprung, Decke stoppt', () => {
  const wand = { boden: flach(), wasser: null, kaesten: [{ ort: [0, 1, -3], mass: [6, 2, 1], dreh: 0 }] };
  const k = gehe(mensch([0, 0, 0]), wand, 2, { vor: 1, seit: 0.3 });
  assert.ok(Math.abs(k.ort[2] + 2.5 - W.radius) < 0.01, `${k.ort}`);
  assert.ok(k.ort[0] > 1, 'gleitet entlang');
  const stufe = { boden: flach(), wasser: null, kaesten: [{ ort: [0, 0.15, -3], mass: [2, 0.3, 2] }] };
  assert.ok(Math.abs(gehe(mensch([0, 0, 0]), stufe, 0.8, { vor: 1 }).ort[1] - 0.3) < 1e-9);
  const kiste = { boden: flach(), wasser: null, kaesten: [{ ort: [0, 0.5, -3], mass: [2, 1, 2] }] };
  assert.equal(gehe(mensch([0, 0, 0]), kiste, 1, { vor: 1 }).ort[1], 0);
  assert.equal(gehe(gehe(mensch([0, 0, -1.4]), kiste, 0.5, { vor: 1, springt: true }), kiste, 0.6).ort[1], 1);
  const decke = { boden: flach(), wasser: null, kaesten: [{ ort: [0, 2.3, 0], mass: [4, 0.2, 4] }] };
  const d = mensch([0, 0, 0]);
  for (let i = 0; i < 40; i++) { schritt(d, { ...RUHE, blick: 0, springt: true }, decke, W, 1 / 60); assert.ok(d.ort[1] + W.hoehe <= 2.2 + 1e-9); }
  // Gedrehter Kasten: an der Ecke wäre ein ungedrehter noch nicht.
  const gedreht = { boden: flach(), wasser: null, kaesten: [{ ort: [0, 1, -3], mass: [2, 2, 2], dreh: Math.PI / 4 }] };
  assert.ok(gehe(mensch([0.001, 0, 0]), gedreht, 0.6, { vor: 1 }).ort[2] > -1.4);
});

test('Körper: zu steil geht nicht, bergab klebt er am Boden, im Wasser schwimmt er', () => {
  const hang = (m) => ({ boden: flach(0, (x, z) => Math.max(0, -z) * m), kaesten: [], wasser: null });
  assert.ok(gehe(mensch([0, 0, 2]), hang(0.8), 2, { vor: 1 }).ort[1] > 3);
  assert.ok(gehe(mensch([0, 0, 2]), hang(2), 2, { vor: 1 }).ort[1] < 0.2);
  const ab = mensch([0, 8, -10]);
  for (let i = 0; i < 60; i++) { schritt(ab, { ...RUHE, blick: Math.PI, vor: 1 }, hang(0.8), W, 1 / 60); assert.ok(ab.steht, `Schritt ${i}`); }
  const see = { boden: flach(0, (x, z) => (z < 0 ? -3 : 0)), kaesten: [], wasser: 0 };
  const k = gehe(mensch([0, 0, 2]), see, 5, { vor: 1 });
  assert.ok(k.schwimmt && Math.abs(k.ort[1] + W.eintauchen) < 0.1, `${k.ort}`);
  assert.equal(bodenhoehe(see.boden, 99, 0), -Infinity);
});

test('Anschluss: Raster trifft die Fläche, Kästen folgen Drehung und Maß, Fehlendes wird genannt', () => {
  const szene = new THREE.Scene();
  const g = new THREE.PlaneGeometry(10, 10, 5, 5).rotateX(-Math.PI / 2);
  for (let i = 0; i < g.attributes.position.count; i++) g.attributes.position.setY(i, g.attributes.position.getX(i) * 0.5);
  const land = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  land.name = 'Terrain_1'; land.position.set(2, 1, 0); szene.add(land);
  const r = bodenraster(THREE, knoten(szene, ['Terrain*']), GRENZEN.raster);
  for (const [x, z] of [[2, 0], [4.3, 1.7], [-1.9, -4.1]]) assert.ok(Math.abs(bodenhoehe(r, x, z) - (1 + (x - 2) * 0.5)) < 1e-6, `${x} ${z}`);
  const haus = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshBasicMaterial());
  haus.name = 'haus'; haus.position.set(1, 2, 3); haus.rotation.y = 0.7; szene.add(haus);
  const k = kasten(THREE, haus);
  assert.ok(Math.abs(k.dreh - 0.7) < 1e-6);
  k.mass.forEach((m, i) => assert.ok(Math.abs(m - [2, 3, 4][i]) < 1e-5));
  const a = anschliessen({ THREE, szene, spiel: grund(), grenzen: GRENZEN, anschluss: { format: 'spielwerk-anschluss', version: 1, rollen: { boden: { knoten: ['Terrain*'], stoss: 'netz' }, wand: { knoten: ['mauer'], stoss: 'kasten' } } } });
  assert.deepEqual(a.befunde.map((b) => b.ort), ['anschluss.rollen.wand.knoten']);
  // Ein riesiges Land bekommt ein gröberes Raster.
  const gross = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2)); gross.name = 'g';
  const gr = bodenraster(THREE, [gross], GRENZEN.raster);
  assert.ok(gr.breite * gr.tiefe <= GRENZEN.raster.zellenMax * 1.01);
});

test('Regeln: falls, einmal, Ketten; endlose Ketten werden gemeldet statt zu hängen', () => {
  const s = spiele(grund({ gegenstaende: { a: { titel: 'A' } }, aufgaben: { b: { titel: 'B' } }, regeln: [
    { wenn: { ereignis: 'start' }, dann: [{ gib: 'a', anzahl: 2 }, { aufgabe: 'b', stand: 'offen' }] },
    { wenn: { ereignis: 'aufgabe', stand: 'offen' }, falls: [{ inventar: 'a', mindestens: 3 }], dann: [{ ende: 'verloren' }] },
    { wenn: { ereignis: 'aufgabe', aufgabe: 'b' }, falls: [{ nicht: { inventar: 'a', mindestens: 3 } }], dann: [{ nimm: 'a' }, { merker: 'm', wert: 1 }] },
  ] }));
  assert.deepEqual([s.stand().ende, s.stand().inventar.a, s.stand().merker.m], [null, 1, 1]);
  const ewig = spiele(grund({ aufgaben: { b: { titel: 'B' } }, regeln: [{ wenn: { ereignis: 'start' }, dann: [{ aufgabe: 'b', stand: 'offen' }] },
    { einmal: false, wenn: { ereignis: 'aufgabe', stand: 'offen' }, dann: [{ aufgabe: 'b', stand: 'erledigt' }] }, { einmal: false, wenn: { ereignis: 'aufgabe', stand: 'erledigt' }, dann: [{ aufgabe: 'b', stand: 'offen' }] }] }));
  assert.ok(ewig.meldungen().some((m) => m.art === 'fehler'));
  const bahn = [[0, 0, 0], [0, 0, -2], [2, 0, -2]];
  assert.deepEqual(aufBahn(bahn, 3).ort, [1, 0, -2]);
  assert.equal(aufBahn(bahn, 9).fertig, true);
});

test('Das Beispielspiel ist durchspielbar, zweimal gleich, und Speichern mittendrin ändert nichts', async () => {
  const r = await pruefeAlles(STEG);
  assert.deepEqual(r.befunde, []);
  assert.ok(r.laeufe.some((l) => l.ende === 'gewonnen'));
  assert.ok(r.laeufe.length >= 2);
  // Und es braucht jeden Baustein der Stufe 1 einmal.
  const { spiel, welt, laeufe } = await liesSpiel(STEG);
  for (const f of ['gegenstaende', 'aufgaben', 'dinge', 'zonen', 'bahnen', 'toene', 'dialoge']) assert.ok(Object.keys(spiel[f]).length, f);
  const teile = { spiel, welt, grenzen: GRENZEN };
  const lauf = laeufe.find((l) => l.name === 'durchgespielt').lauf;
  const ein = probelauf({ ...teile, lauf });
  const s = erzeugeSpiel(teile);
  let [sprang, schwamm] = [false, false];
  for (const e of ein.eingaben) { s.schritt(e); sprang ||= s.stand().spieler.tempo[1] > 3; schwamm ||= s.stand().spieler.schwimmt; }
  assert.ok(sprang && schwamm);
  assert.equal(summe(s.stand()), ein.summe);
  // Eine andere Eingabe ergibt eine andere Summe: der Vergleich ist nicht blind.
  assert.notEqual(wiederhole({ ...teile, eingaben: ein.eingaben.slice(0, 100) }), wiederhole({ ...teile, eingaben: [{ ...RUHE, vor: 1 }, ...ein.eingaben.slice(1, 100)] }));
});

test('Ein Probelauf, der nicht aufgeht, sagt, woran es liegt', async () => {
  const { spiel, welt } = await liesSpiel(STEG);
  const grund_ = (schritte, erwartet = {}) => probelauf({ spiel, welt, grenzen: GRENZEN, lauf: { schritte, erwartet } }).gruende.join(' ');
  assert.match(grund_([{ gehe: [-9, 26] }, { gehe: [-9, 12] }]), /schritte\[1\]: Kommt nicht weiter/);
  assert.match(grund_([{ benutze: true }]), /nichts in Reichweite/);
  assert.match(grund_([{ waehle: 0 }]), /steht gerade nicht zur Wahl/);
  assert.match(grund_([{ tanze: 1 }]), /kennt der Probelauf nicht/);
  assert.match(grund_([{ warte: 1 }], { ende: 'gewonnen' }), /erwartet gewonnen, ist null/);
});

test('Spielstände: fremde und veraltete werden abgewiesen, voller Speicher wird gesagt', () => {
  const a = spiele(grund());
  const stand = JSON.stringify(a.speichern());
  assert.equal(a.laden(JSON.parse(stand)), null);
  assert.match(spiele(grund({ id: 'y' })).laden(JSON.parse(stand)), /anderen Spiel/);
  assert.match(spiele(grund({ fassung: 2 })).laden(JSON.parse(stand)), /anderen Fassung/);
  assert.ok(a.laden(null));
  const m = new Map();
  const ablage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (v.length > 400) throw new Error('voll'); m.set(k, v); } };
  const s = erzeugeSpeicher({ spielId: 'x', plaetze: 2, ablage, jetzt: () => 5 });
  assert.equal(s.speichern('1', { a: 1 }, { sekunden: 3 }), null);
  assert.deepEqual([s.lesen('1'), s.lesen('2')], [{ a: 1 }, null]);
  assert.deepEqual(s.liste().map((p) => [p.platz, p.wann]), [['selbst', null], ['1', 5], ['2', null]]);
  assert.match(s.speichern('2', 'x'.repeat(500)), /keinen Platz/);
});

test('Prüfer: Form und Verweise, je mit Stelle', () => {
  assert.deepEqual(fehler(grund()), []);
  const schlecht = (mehr, muster) => assert.ok(fehler(grund(mehr)).some((f) => muster.test(f)), `${muster}: ${fehler(grund(mehr)).join(' | ')}`);
  schlecht({ quatsch: 1 }, /^quatsch kennt das Kit nicht/);
  schlecht({ dinge: { a: { titel: 'A', ort: [0, 0] } } }, /^dinge\.a\.ort passt nicht/);
  schlecht({ dinge: { a: { titel: 'A', ort: [0, 0, 0], nimmt: 'gold' } } }, /^dinge\.a\.nimmt zeigt auf „gold“/);
  schlecht({ zonen: { a: { ort: [0, 0, 0] } } }, /^zonen\.a braucht genau eins/);
  schlecht({ regeln: [{ wenn: { ereignis: 'betritt', zone: 'weg' }, dann: [{ ende: 'gewonnen' }] }] }, /^regeln\[0\]\.wenn\.zone zeigt auf/);
  schlecht({ regeln: [{ wenn: { ereignis: 'start' }, falls: [{ nicht: { inventar: 'x' } }], dann: [{ zaubere: 1 }] }] }, /^regeln\[0\]\.dann\[0\] ist keine Aktion/);
  schlecht({ regeln: [{ wenn: { ereignis: 'start' }, falls: [{ nicht: { inventar: 'x' } }], dann: [{ ende: 'gewonnen' }] }] }, /^regeln\[0\]\.falls\[0\]\.nicht\.inventar zeigt auf/);
  schlecht({ spieler: { flug: 3 } }, /^spieler\.flug/);
  schlecht({ toene: { a: { datei: '../x.mp3' } } }, /^toene\.a\.datei/);
  for (const x of [null, [], 'x', { regeln: 5 }, { dinge: [] }, { dialoge: { a: null } }, { regeln: [null, { wenn: null, dann: 3 }] }]) assert.ok(fehler(x).length, JSON.stringify(x));
});

test('Prüfer: Sackgassen. Was er unerreichbar nennt, ist es', () => {
  const tuer = { gegenstaende: { s: { titel: 'S' } }, dinge: { s: { titel: 'S', ort: [0, 0, 0], nimmt: 's', gesperrt: true }, t: { titel: 'T', ort: [0, 0, 0], benutzbar: true } },
    regeln: [{ id: 'auf', wenn: { ereignis: 'benutzt', ding: 't' }, falls: [{ inventar: 's' }], dann: [{ ende: 'gewonnen' }] }] };
  assert.ok(fehler(grund(tuer)).some((f) => /\(auf\) kann nie laufen/.test(f)) && fehler(grund(tuer)).some((f) => /nicht gewinnen/.test(f)), 'der Schlüssel ist gesperrt');
  const frei = structuredClone(tuer);
  frei.regeln.unshift({ wenn: { ereignis: 'start' }, dann: [{ freigeben: 's' }] });
  assert.deepEqual(fehler(grund(frei)), []);
  const zwei = structuredClone(frei);
  zwei.regeln[1].falls = [{ inventar: 's', mindestens: 2 }];
  assert.ok(fehler(grund(zwei)).some((f) => /kann nie laufen/.test(f)), 'es gibt nur einen');
  const nie = grund({ aufgaben: { a: { titel: 'A' } }, regeln: [{ wenn: { ereignis: 'start' }, dann: [{ aufgabe: 'a', stand: 'offen' }, { ende: 'gewonnen' }] }] });
  assert.ok(fehler(nie).some((f) => /aufgaben\.a lässt sich nie erledigen/.test(f)));
  const fest = grund({ gegenstaende: { s: { titel: 'S' } }, dialoge: { d: { wer: 'W', zeilen: ['x'], antworten: [{ text: 'ja', falls: [{ inventar: 's' }] }] } }, regeln: [{ wenn: { ereignis: 'start' }, dann: [{ gib: 's' }, { dialog: 'd' }, { ende: 'gewonnen' }] }] });
  assert.ok(fehler(fest).some((f) => /hängt der Spieler fest/.test(f)));
});

test('Ordner: Inhalte ohne Lizenz, Adressen nach außen und zu Großes fallen auf', async () => {
  const o = await mkdtemp(join(tmpdir(), 'spiel-'));
  try {
    await writeFile(join(o, 'bild.png'), 'x');
    await writeFile(join(o, 'a.mjs'), "import 'https://example.com/x.js'; const ns = 'http://www.w3.org/2000/svg';");
    const orte = async (mehr) => (await pruefeOrdner(o, GRENZEN, mehr)).map((b) => `${b.ort} ${b.text}`);
    assert.deepEqual((await orte()).map((t) => t.split(' ')[0]).sort(), ['HERKUNFT.json', 'a.mjs', 'bild.png']);
    await writeFile(join(o, 'a.mjs'), '');
    await writeFile(join(o, 'HERKUNFT.json'), JSON.stringify({ dateien: [{ datei: 'bild.png', von: 'mir', lizenz: 'CC0', kit: true }] }));
    assert.deepEqual(await orte(), []);
    assert.match((await orte({ ausgeben: true }))[0], /gekauften Paket/);
    assert.match((await pruefeOrdner(o, { dateien: { ...GRENZEN.dateien, einzeln: 0 } }))[0].text, /zu groß/);
  } finally { await rm(o, { recursive: true, force: true }); }
});

test('Ausgeben: alles Nötige dabei, kein Prüfzugang, jeder Verweis trifft, nichts wird überschrieben', async () => {
  const o = await mkdtemp(join(tmpdir(), 'aus-'));
  try {
    const ziel = join(o, 'neu');
    await ausgeben(STEG, ziel);
    const da = new Set((await dateien(ziel)).map((d) => d.pfad));
    for (const p of da) {
      assert.ok(!/pruef|probel|\.md$/.test(p), p);
      if (!/\.(mjs|html)$/.test(p)) continue;
      const text = (await readFile(join(ziel, p), 'utf8')).replace(/^\s*\/\/.*$/gm, '');
      for (const [, v] of text.matchAll(/(?:from |import\(|src=|href=)["'](\.{0,2}[\w./-]+)["']/g)) {
        const treffer = new URL(v, `http://x/${p}`).pathname.slice(1);
        if (v !== './pruefzugang.mjs') assert.ok(da.has(treffer), `${p}: ${v}`);
        assert.ok(!new URL(v, `http://x/tief/tief/${p}`).pathname.startsWith('/tief/kit'), `${p}: ${v} zeigt aus dem Ordner hinaus`);
      }
    }
    assert.equal(JSON.parse(await readFile(join(ziel, 'kit/fassung.json'), 'utf8')).entwicklung, false);
    for (const p of ['index.html', 'kit/LICENSE-MIT', 'fremd/three/LICENSE', 'HERKUNFT.json']) assert.ok(da.has(p), p);
    await assert.rejects(ausgeben(STEG, ziel), /nicht leer/);
    await mkdir(join(o, 'kaputt'));
    await writeFile(join(o, 'kaputt', 'spiel.json'), '{');
    await assert.rejects(ausgeben(join(o, 'kaputt'), join(o, 'z')), /noch Fehler/);
    assert.deepEqual((await readdir(o)).sort(), ['kaputt', 'neu']);
  } finally { await rm(o, { recursive: true, force: true }); }
});

test('Kamera: erste Person sieht aus den Augen, dritte steht dahinter und nie unter dem Boden', () => {
  const b = { dreh: 0, nick: 0 };
  const erste = kameraLage({ art: 'erste', spieler: [0, 0, 0], blick: b, hoehe: 1.75 });
  assert.ok(erste.ziel[2] < erste.ort[2]);
  const dritte = kameraLage({ art: 'dritte', spieler: [0, 0, 0], blick: b, hoehe: 1.75 });
  assert.ok(dritte.ort[2] > 4);
  assert.ok(kameraLage({ art: 'dritte', spieler: [0, 0, 0], blick: { dreh: 0, nick: 1.2 }, hoehe: 1.75, boden: flach() }).ort[1] >= 0.3);
});

test('Die Logik kennt weder Fenster noch Grafik noch Uhr', async () => {
  for (const n of await readdir(new URL('../kit/logik/', import.meta.url))) {
    const text = (await readFile(new URL(`../kit/logik/${n}`, import.meta.url), 'utf8')).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(text, /\b(?:window|document|performance|Date|setTimeout|fetch|localStorage|THREE)\b|Math\.random/, n);
  }
});
