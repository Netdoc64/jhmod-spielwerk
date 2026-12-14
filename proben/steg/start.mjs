// Startet die Probe mit WebGPU (?art=webgpu, Vorgabe) oder WebGL 2 (?art=webgl) und meldet, was wirklich lief.
// window.__probe ist der Zugang für Tests; ein Spiel zum Ausgeben hätte ihn nicht.
import { bauen } from './szene.mjs';

const frage = new URLSearchParams(location.search);
const art = frage.get('art') === 'webgl' ? 'webgl' : 'webgpu';
const tafel = document.getElementById('tafel');
const stand = { art, bereit: false, weg: null, karte: null, erstesBildMs: null, bilder: 0, fehler: [] };
const abstaende = [];
let messen = false;
addEventListener('error', (e) => stand.fehler.push(String(e.message)));
addEventListener('unhandledrejection', (e) => stand.fehler.push(String(e.reason?.message ?? e.reason)));

async function zeichnerWebgpu() {
  if (!navigator.gpu) throw new Error('Dieser Browser bietet kein WebGPU an.');
  const THREE = await import('../../fremd/three/three.webgpu.js');
  const z = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
  await z.init();
  stand.weg = z.backend.isWebGPUBackend ? 'webgpu' : 'webgl2 (Ersatz)';
  const geraet = z.backend.device;
  if (geraet) {
    const info = geraet.adapterInfo ?? {};
    stand.karte = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || 'nicht genannt';
    geraet.addEventListener('uncapturederror', (e) => stand.fehler.push(e.error.message));
    geraet.lost.then((v) => stand.fehler.push(`Gerät verloren: ${v.message}`));
  }
  return { THREE, z, fertig: () => geraet?.queue.onSubmittedWorkDone() };
}

async function zeichnerWebgl() {
  const THREE = await import('../../fremd/three/three.module.js');
  const z = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const gl = z.getContext();
  const dazu = gl.getExtension('WEBGL_debug_renderer_info');
  stand.weg = gl instanceof WebGL2RenderingContext ? 'webgl2' : 'webgl1';
  stand.karte = String(gl.getParameter(dazu ? dazu.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  z.domElement.addEventListener('webglcontextlost', () => stand.fehler.push('Kontext verloren'));
  // Ein Bildpunkt zurück zwingt die Karte, alles davor fertig zu zeichnen.
  return { THREE, z, fertig: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) };
}

try {
  const { THREE, z, fertig } = await (art === 'webgl' ? zeichnerWebgl() : zeichnerWebgpu());
  const { szene, kamera, takt, tasten, boot } = bauen(THREE);
  z.shadowMap.enabled = true;
  z.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.body.prepend(z.domElement);
  const groesse = () => {
    z.setSize(innerWidth, innerHeight);
    kamera.aspect = innerWidth / innerHeight;
    kamera.updateProjectionMatrix();
  };
  addEventListener('resize', groesse);
  groesse();
  addEventListener('keydown', (e) => tasten.add(e.key.toLowerCase()));
  addEventListener('keyup', (e) => tasten.delete(e.key.toLowerCase()));

  let zuletzt = null;
  let zeit = 0;
  z.setAnimationLoop((jetzt) => {
    const schritt = zuletzt === null ? 0 : (jetzt - zuletzt) / 1000;
    if (messen && zuletzt !== null) abstaende.push(jetzt - zuletzt);
    zuletzt = jetzt;
    zeit += Math.min(schritt, 0.1);
    takt(zeit, Math.min(schritt, 0.1));
    z.render(szene, kamera);
    stand.bilder++;
    if (!stand.bereit) {
      stand.bereit = true;
      stand.erstesBildMs = Math.round(performance.now());
      tafel.textContent = `${stand.weg} · Boot steuern mit W A S D`;
    }
  });

  window.__probe = {
    stand: () => ({ ...stand, boot: boot.position.toArray(), flaeche: [z.domElement.width, z.domElement.height] }),
    /** Bildrate am Bildschirmtakt über einige Sekunden. */
    async bildrate(sekunden = 5) {
      abstaende.length = 0;
      messen = true;
      await new Promise((r) => setTimeout(r, sekunden * 1000));
      messen = false;
      const s = [...abstaende].sort((a, b) => a - b);
      const summe = s.reduce((a, b) => a + b, 0);
      return { bilder: s.length, proSekunde: +(1000 * s.length / summe).toFixed(1), p95Ms: +s[Math.floor(s.length * 0.95)]?.toFixed(1), maxMs: +s.at(-1)?.toFixed(1) };
    },
    /** Reine Zeichenzeit ohne Bildschirmtakt: so viele Bilder, wie die Karte schafft. */
    async zeichenzeit(bilder = 200) {
      for (let i = 0; i < 20; i++) z.render(szene, kamera);
      await fertig();
      const ab = performance.now();
      for (let i = 0; i < bilder; i++) { z.render(szene, kamera); if (i % 10 === 9) await fertig(); }
      return { bilder, msJeBild: +((performance.now() - ab) / bilder).toFixed(2) };
    },
  };
} catch (e) {
  stand.fehler.push(String(e?.message ?? e));
  tafel.textContent = `Start nicht möglich: ${stand.fehler.at(-1)}`;
  window.__probe = { stand: () => ({ ...stand }) };
}
