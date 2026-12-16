// Spielstände im Speicher des Browsers. Je Spiel ein eigener Name; der Platz „selbst“ wird von allein geschrieben.
// Ist der Speicher voll oder gesperrt, sagt der Rückgabewert das; das Spiel läuft weiter.
export function erzeugeSpeicher({ spielId, plaetze, ablage = globalThis.localStorage, jetzt = () => Date.now() }) {
  const name = (p) => `spielwerk:${spielId}:${p}`;
  const alle = ['selbst', ...Array.from({ length: plaetze }, (_, i) => String(i + 1))];
  const lies = (n) => { try { return JSON.parse(ablage.getItem(n)); } catch { return null; } };
  const schreib = (n, w) => { try { ablage.setItem(n, JSON.stringify(w)); return null; } catch { return 'Der Browser hat keinen Platz mehr zum Speichern.'; } };
  return {
    liste: () => alle.map((platz) => { const d = lies(name(platz)); return { platz, wann: d?.wann ?? null, sekunden: d?.sekunden ?? null, titel: d?.titel ?? '' }; }),
    speichern: (platz, spielstand, mehr = {}) => schreib(name(platz), { ...mehr, wann: jetzt(), spielstand }),
    lesen: (platz) => lies(name(platz))?.spielstand ?? null,
    einstellungen: () => ({ laut: 0.7, maus: 1, kamera: null, ...lies(`spielwerk:${spielId}:einstellungen`) }),
    einstellen: (e) => schreib(`spielwerk:${spielId}:einstellungen`, e),
  };
}
