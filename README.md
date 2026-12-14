# jhmod-spielwerk

3D-Welten für den Browser starten, gestalten und zu Spielen machen. Ein Modul auf dem
[JHMOD-SDK](https://github.com/Netdoc64/jhmod-sdk), dazu ein Game Kit für Three.js-Welten, das auch ohne Host läuft.

**Stand: ganz am Anfang.** Das Modul zeigt nur seinen Stand. Benutzbar ist bisher die Probe „Der Steg“.

| Teil | Stand |
|---|---|
| Probe „Der Steg“ mit WebGPU und WebGL 2 | da |
| Welten aus einem Ordner oder ZIP per Klick starten | geplant |
| Game Kit: Spieler, Physik, Regeln, Aufgaben, Dialoge, Speichern | geplant |
| Gestalten: Dinge verschieben, Licht und Wetter, Bauen mit KI | geplant |

## Probe ansehen

Braucht Node 22 oder neuer, sonst nichts.

```
node proben/dienen.mjs
```

Danach eine der beiden Adressen im Browser öffnen. Das Boot fährt mit W A S D.

## Was hier liegt

| Teil | Ort |
|---|---|
| Modul | [`src/`](src/lib.rs), [`jhmod.json`](jhmod.json) |
| Probe | [`proben/steg/`](proben/steg/start.mjs) |
| Kleiner Server, jede Welt mit eigenem Ursprung | [`proben/dienen.mjs`](proben/dienen.mjs) |
| Fremde Bibliotheken, unverändert | [`fremd/`](fremd/README.md) |

## Prüfen

```
node --test test/*.test.mjs
cargo test
cargo build --release --target wasm32-unknown-unknown
```

## Fremde Kits

Gekaufte Welten gehören nicht in dieses Repo, auch nicht in Teilen. Was du mit einem Kit tun darfst, steht in seiner Lizenz.

## Mitmachen und Lizenz

Der Bauplan für Coding-Agenten steht in [`AGENTS.md`](AGENTS.md). Lizenz: MIT oder Apache-2.0, nach deiner Wahl. Die Dateien in
`fremd/` behalten ihre eigene.
