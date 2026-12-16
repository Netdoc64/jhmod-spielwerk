// Die Bucht „Der Steg“ als Spielwelt: eigene, schlichte Formen, alles gerechnet. Kennt nur three, weder Zeichner noch Regeln.
// Was davon Boden, Wand oder ein Ding des Spiels ist, steht in anschluss.json; hier haben die Teile nur Namen.

/** Fester Zufall, damit die Bucht in jedem Lauf gleich aussieht. */
function zufall(keim) {
  let a = keim >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const weich = (t) => { const s = Math.min(1, Math.max(0, t)); return s * s * (3 - 2 * s); };

/** Höhe des Landes: hinten Wiese, davor Wasser, in der Bucht die Insel, rundum Hügel. */
export const land = (x, z) => -2.5 + 3.9 * weich((z - 4) / 10) + 0.12 * Math.sin(0.5 * x) * Math.cos(0.4 * z)
  + 4.2 * Math.exp(-(x * x + (z + 24) ** 2) / 40) + 0.03 * Math.max(0, Math.abs(x) - 20) ** 2 + 0.04 * Math.max(0, z - 28) ** 2 + 0.03 * Math.max(0, -34 - z) ** 2;
const welle = (x, z, t) => 0.05 * Math.sin(0.7 * x + 1.3 * t) + 0.04 * Math.sin(0.9 * z - 1.1 * t + 0.4 * x);

export function bauen(THREE, { baeume = 260 } = {}) {
  const szene = new THREE.Scene();
  szene.background = new THREE.Color(0xa9cbdc);
  szene.fog = new THREE.Fog(0xa9cbdc, 35, 95);
  const stoff = (farbe, mehr = {}) => new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.85, flatShading: true, ...mehr });
  const gruppe = (name, ort = [0, 0, 0], dreh = 0, eltern = szene) => { const g = new THREE.Group(); g.name = name; g.position.set(...ort); g.rotation.y = dreh; eltern.add(g); return g; };
  const ding = (eltern, form, material, ort, dreh = [0, 0, 0]) => { const m = new THREE.Mesh(form, material); m.position.set(...ort); m.rotation.set(...dreh); m.castShadow = m.receiveShadow = true; eltern.add(m); return m; };
  const quader = (b, h, t) => new THREE.BoxGeometry(b, h, t);

  szene.add(new THREE.HemisphereLight(0xd8ecff, 0x5b5a3c, 1.5));
  const sonne = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sonne.position.set(22, 30, 18);
  sonne.castShadow = true;
  sonne.shadow.mapSize.set(2048, 2048);
  Object.assign(sonne.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, far: 110 });
  szene.add(sonne);

  const boden = new THREE.PlaneGeometry(64, 80, 64, 80).rotateX(-Math.PI / 2).translate(0, 0, -4);
  const p = boden.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, land(p.getX(i), p.getZ(i)));
  boden.computeVertexNormals();
  ding(gruppe('land'), boden, stoff(0x7f9a55), [0, 0, 0]);
  const wasser = new THREE.PlaneGeometry(64, 64, 64, 64).rotateX(-Math.PI / 2).translate(0, 0, -14);
  ding(gruppe('wasser'), wasser, stoff(0x2f7f93, { transparent: true, opacity: 0.78, roughness: 0.15, flatShading: false }), [0, 0, 0]);

  const holz = stoff(0x8a6238);
  const hell = stoff(0xb08a55);
  const rot = stoff(0xb5482f);
  const steg = gruppe('steg');
  for (let i = 0; i < 14; i++) ding(gruppe(`bohle_${i}`, [0, 0.75, 1.2 + i * 0.8], 0, steg), quader(2.4, 0.12, 0.79), holz, [0, 0, 0]);
  const pfaehle = gruppe('pfaehle');
  for (let i = 0; i < 5; i++) for (const x of [-1.1, 1.1]) ding(pfaehle, new THREE.CylinderGeometry(0.09, 0.11, 3), holz, [x, -0.6, 1.4 + i * 2.4]);

  const huette = gruppe('huette', [-9, land(-9, 19), 19], 0.3);
  ding(huette, quader(4, 2.6, 3.4), hell, [0, 1.3, 0]);
  const dach = gruppe('dach', [-9, land(-9, 19) + 2.6, 19], 0.3);
  for (const s of [-1, 1]) ding(dach, quader(4.6, 0.14, 2.3), rot, [0, 0.55, s * 0.95], [s * 0.55, 0, 0]);
  ding(dach, quader(0.9, 1.7, 0.08), holz, [0, -1.75, -1.74]);
  ding(gruppe('kiste_klein', [9, land(9, 17), 17]), quader(1.2, 0.9, 1.2), holz, [0, 0.45, 0]);
  ding(gruppe('kiste_gross', [10.3, land(10.3, 17), 17]), quader(1.2, 1.8, 1.2), holz, [0, 0.9, 0]);
  ding(gruppe('floss', [-8, 0.05, 1.5]), quader(1.5, 0.22, 1.5), holz, [0, 0, 0]);

  // Die Dinge des Spiels. Ihr Ort steht in spiel.json, hier ist nur ihre Form, am Ursprung.
  const boot = gruppe('boot');
  ding(boot, quader(1.5, 0.15, 3.4), rot, [0, 0.1, 0]);
  for (const x of [-0.75, 0.75]) ding(boot, quader(0.12, 0.6, 3.4), rot, [x, 0.35, 0]);
  for (const z of [-1.7, 1.7]) ding(boot, quader(1.5, 0.6, 0.12), rot, [0, 0.35, z]);
  ding(boot, quader(1.4, 0.08, 0.4), holz, [0, 0.45, 0.4]);
  const ruder = gruppe('ruder');
  ding(ruder, new THREE.CylinderGeometry(0.05, 0.05, 1.9), hell, [0, 0.12, 0], [0, 0, Math.PI / 2]);
  ding(ruder, quader(0.5, 0.05, 0.22), hell, [1.1, 0.12, 0]);
  ding(gruppe('seil'), new THREE.TorusGeometry(0.28, 0.08, 8, 18), stoff(0xd8c48a), [0, 0.1, 0], [Math.PI / 2, 0, 0]);
  const laterne = gruppe('laterne');
  ding(laterne, new THREE.CylinderGeometry(0.16, 0.16, 0.34, 8), stoff(0xffd877, { emissive: 0xffb030, emissiveIntensity: 0.9 }), [0, 0.22, 0]);
  for (const y of [0.03, 0.43]) ding(laterne, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 8), stoff(0x333a40), [0, y, 0]);
  const truhe = gruppe('truhe');
  ding(truhe, quader(1, 0.5, 0.6), holz, [0, 0.25, 0]);
  ding(truhe, new THREE.CylinderGeometry(0.3, 0.3, 1, 12, 1, false, 0, Math.PI), rot, [0, 0.5, 0], [0, 0, Math.PI / 2]);
  const mann = gruppe('faehrmann');
  ding(mann, new THREE.CylinderGeometry(0.24, 0.34, 1.15, 10), stoff(0x2f4a63), [0, 0.58, 0]);
  ding(mann, new THREE.SphereGeometry(0.21, 14, 10), stoff(0xe2b48c), [0, 1.38, 0]);
  ding(mann, new THREE.CylinderGeometry(0.3, 0.32, 0.07, 14), stoff(0xd8c48a), [0, 1.52, 0]);

  const wuerfel = zufall(7);
  const stamm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1.4, 6), stoff(0x6a4a2c), baeume);
  const krone = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.95, 1), stoff(0x4e7a3a), baeume);
  const lage = new THREE.Object3D();
  for (let i = 0; i < baeume; i++) {
    // Nur am Rand, wo der Hang zu steil zum Gehen ist: dort stoßen sie nicht und müssen es auch nicht.
    const hinten = i % 3 === 0;
    const x = hinten ? (wuerfel() * 2 - 1) * 30 : (wuerfel() < 0.5 ? -1 : 1) * (27 + wuerfel() * 4.5);
    const z = hinten ? 33.5 + wuerfel() * 2 : -40 + wuerfel() * 74;
    const mass = 0.8 + wuerfel() * 1.2;
    const tiefe = land(x, z);
    lage.scale.setScalar(tiefe > 0.4 ? mass : 0.0001);
    lage.rotation.y = wuerfel() * 6;
    lage.position.set(x, tiefe + 0.6 * mass, z);
    lage.updateMatrix();
    stamm.setMatrixAt(i, lage.matrix);
    lage.position.y += 1.2 * mass;
    lage.updateMatrix();
    krone.setMatrixAt(i, lage.matrix);
  }
  for (const m of [stamm, krone]) { m.castShadow = m.receiveShadow = true; m.name = 'baeume'; szene.add(m); }

  const w = wasser.attributes.position;
  return {
    szene,
    kamera: new THREE.PerspectiveCamera(60, 1, 0.1, 160),
    /** Je Bild: zeit in Sekunden. Nur Schmuck; die Regeln merken davon nichts. */
    bild(zeit) {
      for (let i = 0; i < w.count; i++) w.setY(i, welle(w.getX(i), w.getZ(i), zeit));
      w.needsUpdate = true;
      wasser.computeVertexNormals();
    },
  };
}
