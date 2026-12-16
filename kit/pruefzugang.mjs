// Prüfzugang für die eigene KI und für Tests, nur in der Entwicklungsfassung: Zustand lesen, Schritte rechnen, Eingaben geben.
// Die Anzeige steht dabei still, damit nichts dazwischenkommt; anzeige(true) lässt sie wieder laufen.
export function pruefzugang({ spiel, anzeige, bild }) {
  window.__spiel = {
    stand: () => structuredClone(spiel.stand()),
    hinweis: () => spiel.hinweis(),
    anzeige,
    /** n Schritte mit derselben Eingabe, zum Beispiel schritt(60, {vor: 1}). */
    schritt(n = 1, eingabe = {}) { anzeige(false); for (let i = 0; i < Math.min(n, 100000); i++) spiel.schritt(eingabe); bild(); return this.stand(); },
    eingabe(eingabe) { return this.schritt(1, eingabe); },
  };
}
