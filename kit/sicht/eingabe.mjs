// Tastatur, Maus, Gamepad und Finger werden zu einer Eingabe der Logik. Die Belegung ist Datenliste (belegung.json).
// „benutzt“, „springt“ und „weiter“ gelten je Druck einmal: wer die Taste hält, nimmt nicht zwei Dinge.

export function erzeugeEingabe({ flaeche, fenster = window, belegung, empfindlich = () => 1 }) {
  const unten = new Set();
  const gedrueckt = new Set(); // seit dem letzten Abholen neu gedrückt
  const blick = { dreh: 0, nick: -0.12 };
  const finger = { vor: 0, seit: 0 };
  let knoepfe = new Set();
  let offen = true;
  const tut = (code) => Object.keys(belegung.tasten).find((n) => belegung.tasten[n].includes(code));
  const schauen = (dx, dy, mass) => {
    blick.dreh -= dx * mass * empfindlich();
    blick.nick = Math.max(-belegung.nick, Math.min(belegung.nick, blick.nick - dy * mass * empfindlich()));
  };
  const ab = new AbortController();
  const hoere = (wer, was, f, mehr = {}) => wer.addEventListener(was, f, { signal: ab.signal, ...mehr });

  hoere(fenster, 'keydown', (e) => {
    const n = tut(e.code);
    if (!n || e.ctrlKey || e.metaKey || e.altKey || !offen && n !== 'menue') return;
    // Ein Knopf im Menü oder Dialog, der gerade gewählt ist, behält seine Tasten.
    if (e.target?.closest?.('button, input, select') && n !== 'menue') return;
    e.preventDefault();
    if (!e.repeat) gedrueckt.add(n);
    unten.add(n);
  });
  hoere(fenster, 'keyup', (e) => { const n = tut(e.code); if (n) unten.delete(n); });
  hoere(fenster, 'blur', () => { unten.clear(); finger.vor = finger.seit = 0; });
  hoere(flaeche, 'click', () => { if (offen && !('ontouchstart' in fenster)) flaeche.requestPointerLock?.()?.catch?.(() => { /* ohne gefangenen Zeiger dreht Ziehen mit gedrückter Taste */ }); });
  hoere(flaeche, 'pointermove', (e) => {
    if (!offen || e.pointerType === 'touch') return;
    if (flaeche.ownerDocument.pointerLockElement === flaeche || e.buttons & 1) schauen(e.movementX, e.movementY, belegung.maus);
  });
  // Finger: ziehen dreht den Blick. Stick und Knöpfe liegen in der Oberfläche und rufen finger() und druecke().
  let zeiger = null;
  hoere(flaeche, 'pointerdown', (e) => { if (e.pointerType === 'touch' && !zeiger) zeiger = { nr: e.pointerId, x: e.clientX, y: e.clientY }; });
  hoere(fenster, 'pointermove', (e) => { if (offen && zeiger?.nr === e.pointerId) { schauen(e.clientX - zeiger.x, e.clientY - zeiger.y, belegung.finger); zeiger.x = e.clientX; zeiger.y = e.clientY; } });
  for (const was of ['pointerup', 'pointercancel']) hoere(fenster, was, (e) => { if (zeiger?.nr === e.pointerId) zeiger = null; });

  return {
    blick,
    finger(vor, seit) { finger.vor = vor; finger.seit = seit; },
    druecke: (n) => gedrueckt.add(n),
    halte: (n, an) => { if (an) unten.add(n); else unten.delete(n); },
    /** Ist das Spiel angehalten, zählt nur noch die Menütaste. */
    offen(ja) { offen = ja; if (!ja) { unten.clear(); gedrueckt.clear(); } },
    /** Was seit dem letzten Bild geschah: {eingabe, tasten}. dt in Sekunden. */
    hole(dt) {
      const pad = [...(fenster.navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard');
      let [px, py] = [0, 0];
      const jetzt = new Set();
      if (pad) {
        const achse = (i) => (Math.abs(pad.axes[i] ?? 0) > belegung.totzone ? pad.axes[i] : 0);
        [px, py] = [achse(0), achse(1)];
        if (offen) { blick.dreh -= achse(2) * belegung.stick * dt * empfindlich(); blick.nick = Math.max(-belegung.nick, Math.min(belegung.nick, blick.nick - achse(3) * belegung.stick * 0.7 * dt * empfindlich())); }
        for (const [n, nr] of Object.entries(belegung.gamepad)) if (pad.buttons[nr]?.pressed) { jetzt.add(n); if (!knoepfe.has(n)) gedrueckt.add(n); }
      }
      knoepfe = jetzt;
      const an = (n) => unten.has(n) || jetzt.has(n);
      // Ohne Maus: Q und R drehen.
      blick.dreh += ((an('dreheLinks') ? 1 : 0) - (an('dreheRechts') ? 1 : 0)) * belegung.drehen * dt;
      const neu = new Set(gedrueckt);
      gedrueckt.clear();
      const klemme = (x) => Math.max(-1, Math.min(1, x));
      return {
        eingabe: {
          vor: klemme((an('vor') ? 1 : 0) - (an('zurueck') ? 1 : 0) - py + finger.vor), seit: klemme((an('rechts') ? 1 : 0) - (an('links') ? 1 : 0) + px + finger.seit),
          blick: blick.dreh, springt: neu.has('springt') || an('springt'), laeuft: an('laeuft') || Math.hypot(finger.vor, finger.seit) > 0.95, benutzt: neu.has('benutzt'), weiter: neu.has('springt'), wahl: null,
        },
        tasten: neu,
      };
    },
    ende: () => ab.abort(),
  };
}
