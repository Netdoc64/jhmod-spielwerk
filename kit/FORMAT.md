# Ein Spiel beschreiben

Ein Spiel ist ein Ordner:

| Datei | Inhalt |
|---|---|
| `spiel.json` | Aufgaben, Dinge, Zonen, Dialoge, Töne, Regeln |
| `welt.mjs` | `bauen(THREE)` liefert `{ szene, kamera, bild?(zeit), spieler? }`. Darf weder Fenster noch Zeichner brauchen |
| `anschluss.json` | welcher Knoten der Szene Boden, Wand oder ein Ding ist |
| `probelaeufe/*.json` | Wege durch das Spiel mit erwartetem Ende |
| `HERKUNFT.json` | von wem Modelle, Bilder und Töne stammen und unter welcher Lizenz |
| `index.html`, `start.mjs` | Einstieg, aus der Vorlage übernehmen |

Einheiten: Meter, Sekunden, y zeigt nach oben. `dreh` ist Bogenmaß, `blick` Grad; 0 schaut nach -z.
Namen haben nur Kleinbuchstaben, Ziffern und Unterstrich.

## spiel.json

| Feld | Inhalt |
|---|---|
| `format`, `version` | `"spielwerk-spiel"`, `1` |
| `id`, `titel`, `start_text` | Name für Spielstände, Überschrift, Satz im Startmenü |
| `fassung` | ganze Zahl; erhöhen, wenn alte Spielstände nicht mehr passen |
| `spieler` | nur Abweichungen von `kit/grenzen.json` (`tempo`, `sprung`, `hoehe` …) |
| `kamera` | `{"art": "dritte" | "erste" | "fest", "ort": [x, y, z]}`; `ort` nur für `fest` |
| `gegenstaende` | `{id: {titel}}` |
| `aufgaben` | `{id: {titel, text?}}` |
| `dinge` | siehe unten |
| `zonen` | `{id: {ort, radius \| mass, dreh?, hoehe?}}`; `hoehe` ist die ganze Höhe um `ort`, Vorgabe 4 |
| `bahnen` | `{id: {punkte: [[x, y, z], …], tempo}}` |
| `dialoge` | `{id: {wer, zeilen: [Text, …], antworten?: [{text, falls?, dann?}]}}`; Antworten stehen bei der letzten Zeile |
| `toene` | `{id: {form: "sinus" \| "dreieck" \| "rechteck" \| "rauschen", von, bis, dauer, laut}}` oder `{id: {datei, laut}}` |
| `klang` | Dauerton im Hintergrund, wie ein Ton |
| `regeln` | siehe unten |

Ein **Ding** hat `titel` und `ort`, dazu `nimmt: <gegenstand>` (aufheben) oder `benutzbar: true` mit `tut` („öffnen“).
`gesperrt` und `gesperrtText`: erst eine Regel gibt es frei. `verborgen`: erst eine Regel zeigt es. `stoss: {mass: [b, h, t]}`: man
läuft dagegen. `reichweite`, `griff` (Höhe des Griffs) und `sitz` (Höhe beim Mitfahren) sind Feinheiten.

## Regeln

```json
{ "id": "boot_klar",
  "wenn": { "ereignis": "dialog_ende", "dialog": "danke" },
  "falls": [ { "inventar": "ruder" }, { "nicht": { "merker": "nacht", "ist": true } } ],
  "dann": [ { "freigeben": "boot" }, { "text": "Das Boot ist klar." } ] }
```

Eine Regel läuft einmal; mit `"einmal": false` jedes Mal. Alle Bedingungen müssen zutreffen. Ohne ein Feld in `wenn` passt jedes:
`{"ereignis": "nimmt"}` gilt für alle Dinge.

| Ereignis | Felder |
|---|---|
| `start` | |
| `betritt`, `verlaesst` | `zone` |
| `nimmt`, `benutzt` | `ding` |
| `aufgabe` | `aufgabe`, `stand` |
| `dialog_ende` | `dialog` |
| `ankommt` | `bahn` |
| `nach` | `sekunden` seit Spielbeginn |

| Bedingung | Bedeutung |
|---|---|
| `{"inventar": id, "mindestens": 1}` | so viele dabei |
| `{"aufgabe": id, "stand": "offen" \| "erledigt"}` | Aufgabe steht so |
| `{"merker": name, "ist": wert}` | ein selbst gesetzter Merker |
| `{"in_zone": id}` | Spieler steht dort |
| `{"nicht": {…}}` | kehrt eine Bedingung um |

| Aktion | Wirkung |
|---|---|
| `{"aufgabe": id, "stand": …}` | stellen oder erledigen |
| `{"dialog": id}`, `{"text": …, "sekunden": 4}` | Gespräch, kurzer Hinweis |
| `{"gib": id, "anzahl": 1}`, `{"nimm": id}` | Gegenstand geben oder wegnehmen |
| `{"merker": name, "wert": …}` | Zahl, Text oder ja/nein merken |
| `{"freigeben": ding}`, `{"sperren": ding}`, `{"zeige": ding}`, `{"verberge": ding}` | Zustand eines Dings |
| `{"fahre": bahn, "ding": id, "mit_spieler": true}` | Ding fährt die Bahn entlang |
| `{"setze_spieler": [x, y, z], "blick": 0}` | woanders weitermachen |
| `{"ton": id}`, `{"ende": "gewonnen" \| "verloren"}` | Geräusch, Schluss |

## anschluss.json

```json
{ "format": "spielwerk-anschluss", "version": 1, "einstieg": "welt.mjs",
  "rollen": {
    "boden":  { "knoten": ["Terrain*"], "stoss": "netz" },
    "mauern": { "knoten": ["wand_*"], "stoss": "kasten" },
    "wasser": { "hoehe": 0 },
    "start":  { "punkt": [2, 0, -5], "blick": 90 } },
  "dinge": { "boot": "Boat" } }
```

`netz` wird zu einem Höhenraster: je Stelle eine Höhe, also keine Höhlen und keine Brücken darin. Brücken und Stege sind `kasten`.
Ein Kasten umschließt seinen ganzen Knoten; hohle Dinge aus mehreren Knoten zusammensetzen.

## Probeläufe

```json
{ "format": "spielwerk-probelauf", "version": 1,
  "schritte": [ { "gehe": "faehrmann" }, { "benutze": true }, { "weiter": true }, { "waehle": 0 },
                { "gehe": [3, -5], "laeuft": true }, { "warte": 0, "bis": "ankunft" },
                { "halte": { "vor": 1, "springt": true, "blick": 1.57 }, "sekunden": 0.6 } ],
  "erwartet": { "ende": "gewonnen", "aufgaben": { "reden": "erledigt" }, "inventar": { "ruder": 0 }, "zone": "insel" } }
```

`gehe` läuft geradeaus zu einem Ort, Ding oder in eine Zone; um Ecken gehören Zwischenpunkte. Jeder Lauf wird wiederholt und
einmal mittendrin gespeichert und geladen. Kommt etwas anderes heraus, ist das ein Fehler. Die Summe gilt für dieselbe Fassung von
Node oder Browser; andere rechnen in der letzten Nachkommastelle manchmal anders.

## Grenzen der Stufe 1

Kein selbst gesteuertes Fahrzeug, keine Gegner, keine Wegsuche, keine Physik für lose Dinge. Stöße rechnet das Kit selbst; eine
Physik-Bibliothek kommt erst, wenn ein Spiel sie braucht. GLB-Dateien lädt `welt.mjs` selbst.
