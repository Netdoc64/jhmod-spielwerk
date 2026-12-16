// Töne: gerechnet (Daten in spiel.json unter toene) oder als Datei im Spielordner. Geräusche kommen von ihrem Ort.
// Browser lassen Ton erst nach einem Klick zu; vorher bleibt es still, ohne Fehler.
export function erzeugeTon({ toene = {}, klang = null, laut = () => 1, melde = () => {} }) {
  let k = null;
  let haupt = null;
  let rauschen = null;
  const geladen = new Map();
  function oeffnen() {
    const K = globalThis.AudioContext;
    if (k || !K) return;
    k = new K();
    haupt = k.createGain();
    haupt.connect(k.destination);
    rauschen = k.createBuffer(1, k.sampleRate * 2, k.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (klang) quelle(klang, haupt, true);
  }
  const FORM = { sinus: 'sine', dreieck: 'triangle', rechteck: 'square' };
  function quelle(t, wohin, ewig = false) {
    const jetzt = k.currentTime;
    const dauer = t.dauer ?? 0.2;
    const g = k.createGain();
    g.connect(wohin);
    let q;
    if (t.puffer) { q = k.createBufferSource(); q.buffer = t.puffer; q.connect(g); } else if (t.form === 'rauschen') {
      q = k.createBufferSource(); q.buffer = rauschen; q.loop = true;
      const f = k.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = t.von ?? 600; q.connect(f); f.connect(g);
    } else {
      q = k.createOscillator(); q.type = FORM[t.form] ?? 'sine';
      q.frequency.setValueAtTime(t.von ?? 440, jetzt); q.frequency.exponentialRampToValueAtTime(t.bis ?? t.von ?? 440, jetzt + dauer); q.connect(g);
    }
    const voll = t.laut ?? 0.3;
    if (ewig) { q.loop = true; g.gain.value = voll; q.start(); return; }
    g.gain.setValueAtTime(voll, jetzt);
    if (!t.puffer) { g.gain.setTargetAtTime(0, jetzt + dauer * 0.6, dauer * 0.12); q.start(); q.stop(jetzt + dauer * 1.3); } else q.start();
  }
  return {
    wecke() { oeffnen(); k?.resume?.(); },
    async spiele(name, ort = null) {
      if (!k || k.state !== 'running') return;
      let t = toene[name];
      if (!t) return;
      try {
        if (t.datei) {
          if (!geladen.has(name)) geladen.set(name, fetch(t.datei).then((r) => { if (!r.ok) throw new Error(`${t.datei} fehlt`); return r.arrayBuffer(); }).then((b) => k.decodeAudioData(b)));
          t = { ...t, puffer: await geladen.get(name) };
        }
        let wohin = haupt;
        if (ort) { wohin = new PannerNode(k, { panningModel: 'HRTF', positionX: ort[0], positionY: ort[1], positionZ: ort[2], refDistance: 3 }); wohin.connect(haupt); }
        quelle(t, wohin);
      } catch (e) { melde(`Ton ${name}: ${e.message}`); }
    },
    /** Je Bild: wo das Ohr ist, und wie laut. */
    ohr(ort, ziel) {
      if (!k) return;
      haupt.gain.value = laut();
      const o = k.listener;
      const vor = ziel.map((x, i) => x - ort[i]);
      const l = Math.hypot(...vor) || 1;
      if (o.positionX) { ['X', 'Y', 'Z'].forEach((a, i) => { o[`position${a}`].value = ort[i]; o[`forward${a}`].value = vor[i] / l; }); }
    },
    halt: (an) => (an ? k?.suspend() : k?.resume()),
  };
}
