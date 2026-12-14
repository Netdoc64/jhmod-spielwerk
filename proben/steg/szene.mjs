// Die Bucht „Der Steg“: eigene, schlichte Formen. Kennt nur three, nicht den Renderer.

/** Fester Zufall, damit die Szene in jedem Lauf gleich aussieht. */
export function zufall(keim) {
  let a = keim >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Höhe des Wassers an einem Ort, für Fläche und Boot dieselbe Rechnung. */
export const welle = (x, z, t) => 0.09 * Math.sin(0.7 * x + 1.3 * t) + 0.07 * Math.sin(0.9 * z - 1.1 * t + 0.4 * x);

/** Höhe des Ufers: außen Land, in der Mitte Wasser. */
const ufer = (x, z) => -1.6 + 0.0022 * (x * x + z * z) + 0.5 * Math.sin(0.21 * x) * Math.cos(0.17 * z);

export function bauen(THREE, { baeume = 1500 } = {}) {
  const szene = new THREE.Scene();
  szene.background = new THREE.Color(0x9fc4d8);
  szene.fog = new THREE.Fog(0x9fc4d8, 45, 130);
  const stoff = (farbe, mehr = {}) => new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.85, flatShading: true, ...mehr });
  const ding = (form, material, ort, eltern = szene) => {
    const m = new THREE.Mesh(form, material);
    m.position.set(...ort);
    m.castShadow = m.receiveShadow = true;
    eltern.add(m);
    return m;
  };

  szene.add(new THREE.HemisphereLight(0xd8ecff, 0x5b5a3c, 1.4));
  const sonne = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sonne.position.set(24, 32, 14);
  sonne.castShadow = true;
  sonne.shadow.mapSize.set(2048, 2048);
  Object.assign(sonne.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 110 });
  szene.add(sonne);

  const land = new THREE.PlaneGeometry(140, 140, 90, 90).rotateX(-Math.PI / 2);
  const p = land.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ufer(p.getX(i), p.getZ(i)));
  land.computeVertexNormals();
  ding(land, stoff(0x7f9a55), [0, 0, 0]).name = 'land';

  const wasser = new THREE.PlaneGeometry(80, 80, 96, 96).rotateX(-Math.PI / 2);
  ding(wasser, stoff(0x2f7f93, { transparent: true, opacity: 0.82, roughness: 0.15, flatShading: false }), [0, 0, 0]).name = 'wasser';

  const steg = new THREE.Group();
  steg.name = 'steg';
  szene.add(steg);
  const holz = stoff(0x8a6238);
  for (let i = 0; i < 16; i++) ding(new THREE.BoxGeometry(2.4, 0.12, 0.72), holz, [0, 0.75, 8 + i * 0.8], steg);
  for (let i = 0; i < 5; i++) for (const x of [-1, 1]) ding(new THREE.CylinderGeometry(0.1, 0.12, 2.6), holz, [x, -0.3, 8 + i * 3], steg);

  const boot = new THREE.Group();
  boot.name = 'boot';
  boot.position.set(4, 0, 6);
  szene.add(boot);
  const rumpf = stoff(0xb5482f);
  ding(new THREE.BoxGeometry(1.5, 0.15, 3.4), rumpf, [0, 0.1, 0], boot);
  for (const x of [-0.75, 0.75]) ding(new THREE.BoxGeometry(0.12, 0.6, 3.4), rumpf, [x, 0.35, 0], boot);
  for (const z of [-1.7, 1.7]) ding(new THREE.BoxGeometry(1.5, 0.6, 0.12), rumpf, [0, 0.35, z], boot);
  ding(new THREE.BoxGeometry(1.4, 0.08, 0.4), holz, [0, 0.45, 0.2], boot);

  const wuerfel = zufall(7);
  const stamm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1.4, 6), stoff(0x6a4a2c), baeume);
  const krone = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.95, 1), stoff(0x4e7a3a), baeume);
  const lage = new THREE.Object3D();
  for (let i = 0; i < baeume; i++) {
    const winkel = wuerfel() * Math.PI * 2;
    const weite = 34 + wuerfel() * 32;
    const x = Math.cos(winkel) * weite;
    const z = Math.sin(winkel) * weite;
    const mass = 0.7 + wuerfel() * 1.1;
    lage.scale.setScalar(mass);
    lage.rotation.y = wuerfel() * 6;
    lage.position.set(x, ufer(x, z) + 0.6 * mass, z);
    lage.updateMatrix();
    stamm.setMatrixAt(i, lage.matrix);
    lage.position.y += 1.2 * mass;
    lage.updateMatrix();
    krone.setMatrixAt(i, lage.matrix);
  }
  for (const m of [stamm, krone]) { m.castShadow = m.receiveShadow = true; szene.add(m); }

  const kamera = new THREE.PerspectiveCamera(55, 1, 0.1, 220);
  const tasten = new Set();
  const w = wasser.attributes.position;

  /** Ein Bild weiter: zeit in Sekunden seit Start, schritt in Sekunden seit dem letzten Bild. */
  function takt(zeit, schritt) {
    for (let i = 0; i < w.count; i++) w.setY(i, welle(w.getX(i), w.getZ(i), zeit));
    w.needsUpdate = true;
    wasser.computeVertexNormals();
    if (tasten.has('a')) boot.rotation.y += 1.2 * schritt;
    if (tasten.has('d')) boot.rotation.y -= 1.2 * schritt;
    const fahrt = (tasten.has('w') ? 4 : 0) - (tasten.has('s') ? 2 : 0);
    boot.position.x = Math.max(-18, Math.min(18, boot.position.x - Math.sin(boot.rotation.y) * fahrt * schritt));
    boot.position.z = Math.max(-18, Math.min(18, boot.position.z - Math.cos(boot.rotation.y) * fahrt * schritt));
    boot.position.y = welle(boot.position.x, boot.position.z, zeit);
    boot.rotation.z = 0.06 * Math.sin(zeit * 1.2);
    const bahn = zeit * 0.12;
    kamera.position.set(Math.sin(bahn) * 24, 8.5, Math.cos(bahn) * 24);
    kamera.lookAt(boot.position.x * 0.4, 0.8, 4);
  }
  return { szene, kamera, takt, tasten, boot };
}
