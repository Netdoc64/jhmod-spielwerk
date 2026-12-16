# jhmod-spielwerk

3D-Welten für den Browser starten, gestalten und zu Spielen machen. Ein Modul auf dem
[JHMOD-SDK](https://github.com/Netdoc64/jhmod-sdk), dazu ein Game Kit für Three.js-Welten, das auch ohne Host läuft.

**Stand: früh.** Das Modul liest Welten ein, startet sie und lässt sie von deiner KI ändern. Das Game Kit macht aus einer Welt ein Spiel (Stufe 1). Gestalten fehlt noch.

| Teil | Stand |
|---|---|
| Probe „Der Steg“ mit WebGPU und WebGL 2 | da |
| Welten aus einem Ordner oder ZIP per Klick starten | da, braucht einen Host mit den Werkzeugen `spiel_*` |
| Game Kit: Spieler, Stöße, Regeln, Aufgaben, Dialoge, Ton, Speichern, dazu Prüfer und Probelauf | da, Stufe 1 |
| Boot selbst steuern, Gegner und Mitspieler | geplant |
| Gestalten: Dinge verschieben, Licht und Wetter, Bauen mit KI | geplant |

## Das Modul benutzen

1. „Welt als ZIP einlesen“ oder „Ordner einlesen“ drücken und in der Auswahl von Windows die Welt wählen.
2. „Starten“ drücken. Die Welt öffnet sich in einem eigenen Fenster.
3. Unter „Mehr“ steht, was fehlt, etwa der fertige Build oder das Netz. Dort bittest du auch deine KI um Änderungen.

Welche Datei dazukommt, ob deine KI arbeiten darf und ob eine Welt ins Internet darf, entscheidest immer du am Host.

## Beispielspiel spielen

Braucht Node 22 oder neuer, sonst nichts.

```
node proben/dienen.mjs
```

Danach die erste Adresse im Browser öffnen: „Der Steg“, eine kleine Bucht mit einem Boot, das nicht fährt. Die beiden anderen
Adressen zeigen dieselbe Idee als reine Grafikprobe.

## Ein Spiel bauen

1. `spiele/steg` als Vorlage kopieren, zum Beispiel nach `spiele/meins`.
2. Regeln, Aufgaben und Dialoge in `spiel.json` ändern, die Welt in `welt.mjs`. Was es gibt, steht in [`kit/FORMAT.md`](kit/FORMAT.md).
3. `node kit/spiel-pruefen.mjs spiele/meins` nennt Fehler mit Stelle und nächstem Schritt und spielt die Probeläufe.
4. `node kit/ausgeben.mjs spiele/meins ausgabe/meins` legt einen Ordner zum Hochladen an. Er läuft auch im Modul („Ordner einlesen“).

## Was hier liegt

| Teil | Ort |
|---|---|
| Modul | [`src/`](src/lib.rs), [`jhmod.json`](jhmod.json), [`ki.md`](ki.md) |
| Texte, Farben und Hinweise des Moduls | [`texte.json`](texte.json) |
| Game Kit: Logik, Anzeige, Prüfer, Ausgeben | [`kit/`](kit/FORMAT.md) |
| Beispielspiel „Der Steg“ | [`spiele/steg/`](spiele/steg/spiel.json) |
| Probe | [`proben/steg/`](proben/steg/start.mjs) |
| Kleiner Server, jede Welt mit eigenem Ursprung | [`proben/dienen.mjs`](proben/dienen.mjs) |
| Fremde Bibliotheken, unverändert | [`fremd/`](fremd/README.md) |

## Prüfen

```
node --test test/*.test.mjs
node kit/spiel-pruefen.mjs spiele/steg
cargo test
cargo build --release --target wasm32-unknown-unknown
```

## Fremde Kits

Gekaufte Welten gehören nicht in dieses Repo, auch nicht in Teilen. Was du mit einem Kit tun darfst, steht in seiner Lizenz.

## Mitmachen und Lizenz

Der Bauplan für Coding-Agenten steht in [`AGENTS.md`](AGENTS.md). Lizenz: MIT oder Apache-2.0, nach deiner Wahl. Die Dateien in
`fremd/` behalten ihre eigene.
