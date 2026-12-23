//! Die Seiten des Moduls. Nur Anzeige, kein Ruf.
//!
//! Meldungen und Befunde sind `text` statt `hinweis`, und eine Startseite wählt man mit Knöpfen statt einer `auswahl`:
//! beides zeichnet auch das Handy.

use jhmod_modul::ansicht::{feld, formular, gruppe, knopf, marke, suche, text, Ansicht, Feldtyp, Kachel, Knopf, Ton};
use jhmod_modul::Value;

use crate::hilfen::{groesse, ja, kurz, liste, s};
use crate::{Ort, Spielwerk, SEITE, TITEL_MAX};

/// Längster Text aus einer Antwort. Die ganze Ansicht hat eine Grenze; eine Welt soll sie nicht sprengen können.
const TEXT_MAX: usize = 600;
/// So viele Seiten und Befunde einer Welt werden gezeigt.
const JE_WELT: usize = 20;
/// Ab so vielen Welten gibt es ein Suchfeld.
const SUCHE_AB: usize = 8;

fn netz_frei(w: &Value) -> bool {
    w.get("netz").is_some_and(|n| ja(n, "frei"))
}

impl Spielwerk {
    pub(crate) fn zeigen(&self) -> Ansicht {
        let mut a = Ansicht::neu("Spielwerk");
        if let Some((ton, t)) = &self.meldung {
            a.inhalt.push(text(kurz(t, TEXT_MAX), *ton));
        }
        if let Some(f) = &self.stand_fehler {
            a.inhalt.push(text("Die Welten lassen sich gerade nicht anzeigen.", Ton::Warnung));
            a.inhalt.push(text(kurz(f, TEXT_MAX), Ton::Gedaempft));
            return a;
        }
        match &self.ort {
            Ort::Liste => self.liste_zeigen(&mut a),
            Ort::Neu => self.neu_zeigen(&mut a),
            Ort::Welt(id) => self.welt_zeigen(&mut a, id),
            Ort::Wunsch(id) => self.wunsch_zeigen(&mut a, id),
        }
        a
    }

    fn liste_zeigen(&self, a: &mut Ansicht) {
        let offen = self.auswahl_offen();
        a.leiste.push(
            knopf("zip", "Welt als ZIP einlesen")
                .haupt()
                .aus(offen)
                .hilfe("Öffnet am PC die Dateiauswahl von Windows. Die Welt wird kopiert, gestartet wird noch nichts.")
                .wert(),
        );
        a.leiste.push(
            knopf("ordner", "Ordner einlesen")
                .aus(offen)
                .hilfe("Für eine Welt, die schon entpackt ist. Öffnet am PC die Ordnerauswahl von Windows.")
                .wert(),
        );
        a.leiste.push(knopf("neu", "Neue leere Welt").wert());
        let alle = liste(&self.stand, "spiele");
        if alle.is_empty() {
            a.inhalt.push(text(
                "Hier startest du Spiele und 3D-Welten fürs Web, ohne Terminal. Hast du ein Paket gekauft oder \
                 heruntergeladen? Drück auf „Welt als ZIP einlesen“.",
                Ton::Normal,
            ));
            a.inhalt.push(text(
                "Jede Welt läuft in einem eigenen Fenster ohne Schutzwerte. Deine Dateien, deine Anmeldungen und andere \
                 Welten erreicht sie von dort nicht.",
                Ton::Gedaempft,
            ));
            return;
        }
        if alle.len() > SUCHE_AB {
            a.leiste.push(suche("filter", self.filter.clone(), "Welt suchen"));
        }
        let gesucht = self.filter.trim().to_lowercase();
        let treffer: Vec<&Value> = alle.iter().filter(|w| s(w, "titel").to_lowercase().contains(&gesucht)).collect();
        if treffer.is_empty() {
            a.inhalt.push(text("Keine Welt heißt so.", Ton::Gedaempft));
        }
        // Wird die Liste kürzer, während man hinten steht, bleibt das letzte Blatt übrig.
        let blaetter = treffer.len().div_ceil(SEITE).max(1);
        let blatt = self.blatt.min(blaetter - 1);
        a.inhalt.extend(treffer.iter().skip(blatt * SEITE).take(SEITE).map(|w| self.kachel(w)));
        if blaetter > 1 {
            a.inhalt.push(text(format!("Seite {} von {blaetter}", blatt + 1), Ton::Gedaempft));
            a.inhalt.push(knopf("vorher", "Zurückblättern").aus(blatt == 0).wert());
            a.inhalt.push(knopf("weiter", "Weiter").aus(blatt + 1 == blaetter).wert());
        }
    }

    /// Starten oder Schließen; `None`, wenn zuerst etwas anderes nötig ist.
    fn haupttat(&self, w: &Value) -> Option<Knopf> {
        let id = s(w, "id");
        match s(w, "zustand") {
            "laeuft" => {
                Some(knopf(format!("halt:{id}"), "Welt schließen").hilfe("Schließt das Fenster. Spielstände bleiben."))
            }
            "bereit" => Some(
                knopf(format!("start:{id}"), "Starten")
                    .haupt()
                    .hilfe("Öffnet die Welt am PC in einem eigenen Fenster, auf der schnellen Grafikkarte."),
            ),
            _ => None,
        }
    }

    /// Titel, Marken und Fakten; die Knöpfe kommen von der Seite.
    fn karte(&self, w: &Value, fakten: Vec<(String, String)>, knoepfe: Vec<Knopf>) -> Value {
        let z = s(w, "zustand");
        let mut marken = vec![marke(self.texte.wort("zustand", z), self.texte.ton("ton", z))];
        let technik = liste(w, "technik").iter().filter_map(Value::as_str).take(3);
        marken.extend(technik.map(|t| marke(kurz(&self.texte.wort("technik", t), 30), Ton::Gedaempft)));
        Kachel {
            id: format!("k:{}", s(w, "id")),
            titel: kurz(s(w, "titel"), TITEL_MAX),
            untertitel: None,
            marken,
            fakten,
            knoepfe,
        }
        .wert()
    }

    fn kachel(&self, w: &Value) -> Value {
        let mehr = knopf(format!("auf:{}", s(w, "id")), "Mehr");
        let knoepfe = match self.haupttat(w) {
            Some(k) => vec![k, mehr],
            None => vec![mehr.haupt()],
        };
        let mut fakten = Vec::new();
        if liste(w, "befunde").iter().any(|b| !self.texte.nennt("leise", s(b, "code"))) {
            fakten.push(("Achtung".into(), "Erst „Mehr“ drücken und den Hinweis lesen.".into()));
        }
        self.karte(w, fakten, knoepfe)
    }

    fn befund(&self, b: &Value) -> Value {
        let code = s(b, "code");
        let satz = match self.texte.satz(&["befund", code]) {
            Some(t) => t.to_string(),
            // Den kennt dieses Modul noch nicht: dann gilt der Wortlaut des Hosts.
            None => format!("{} {}", s(b, "text"), s(b, "next")),
        };
        text(kurz(&satz, TEXT_MAX), if self.texte.nennt("leise", code) { Ton::Gedaempft } else { Ton::Warnung })
    }

    fn welt_zeigen(&self, a: &mut Ansicht, id: &str) {
        a.leiste.push(knopf("zurueck", "Alle Welten").wert());
        let Some(w) = self.welt(id) else { return };
        let mut knoepfe: Vec<Knopf> = self.haupttat(w).into_iter().collect();
        knoepfe.push(
            knopf(format!("aendern:{id}"), "Mit KI ändern").hilfe("Deine eigene KI arbeitet im Ordner dieser Welt."),
        );
        knoepfe.push(
            knopf(format!("pruefen:{id}"), "Neu prüfen")
                .hilfe("Sieht die Dateien noch einmal an, etwa nach einer Änderung."),
        );
        let bytes = w.get("bytes").and_then(Value::as_u64).unwrap_or_default();
        let fakten = vec![
            ("Größe".into(), groesse(bytes)),
            ("Internet".into(), if netz_frei(w) { "erlaubt" } else { "gesperrt" }.into()),
        ];
        a.inhalt.push(self.karte(w, fakten, knoepfe));
        a.inhalt.extend(liste(w, "befunde").iter().take(JE_WELT).map(|b| self.befund(b)));
        let seiten = liste(w, "einstiege");
        if seiten.len() > 1 && s(w, "zustand") != "laeuft" {
            let gemerkt = s(w, "einstieg");
            let kinder = seiten.iter().take(JE_WELT).enumerate().filter_map(|(i, e)| {
                let e = e.as_str()?;
                let k = knopf(format!("seite:{i}"), format!("Starten: {}", kurz(e, TITEL_MAX)));
                Some(if e == gemerkt { k.haupt() } else { k }.wert())
            });
            a.inhalt.push(gruppe("g:seiten", "Welche Seite soll starten?", false, None, &[], kinder.collect()));
        }
        a.inhalt.push(text(
            "Das Internet erlauben und die Welt entfernen kannst nur du, im Launcher auf der Karte „Spiele und Welten“.",
            Ton::Gedaempft,
        ));
    }

    fn neu_zeigen(&self, a: &mut Ansicht) {
        a.leiste.push(knopf("zurueck", "Zurück").wert());
        a.inhalt.push(text(
            "Du bekommst ein kleines Spiel, das schon läuft. Danach kann deine KI daraus machen, was du willst.",
            Ton::Normal,
        ));
        let mut titel = feld("titel", "Wie soll sie heißen?", Feldtyp::Text, self.neu_titel.clone().into());
        titel.pflicht = true;
        let mut felder = vec![titel];
        let vorlagen: Vec<(String, String)> = liste(&self.stand, "vorlagen")
            .iter()
            .map(|v| (s(v, "id").into(), kurz(s(v, "titel"), TITEL_MAX)))
            .collect();
        if vorlagen.len() > 1 {
            let gewaehlt = vorlagen.iter().find(|(id, _)| *id == self.neu_vorlage).unwrap_or(&vorlagen[0]).0.clone();
            let mut v = feld("vorlage", "Womit anfangen?", Feldtyp::Auswahl, gewaehlt.into());
            v.optionen = vorlagen;
            felder.push(v);
        }
        a.inhalt.push(formular("anlegen", &felder, &[knopf("anlegen-los", "Anlegen").haupt()]));
    }

    fn wunsch_zeigen(&self, a: &mut Ansicht, id: &str) {
        a.leiste.push(knopf("zurueck", "Zurück").wert());
        let alle = liste(&self.stand, "kis");
        let da: Vec<(String, String)> = alle
            .iter()
            .filter(|k| ja(k, "gefunden"))
            .map(|k| (s(k, "id").into(), kurz(s(k, "titel"), TITEL_MAX)))
            .collect();
        let Some((erste, _)) = da.first() else {
            let namen: Vec<&str> = alle.iter().map(|k| s(k, "titel")).collect();
            let satz =
                format!("Auf diesem PC ist noch keine KI dafür eingerichtet. Es geht mit: {}.", namen.join(", "));
            a.inhalt.push(text(kurz(&satz, TEXT_MAX), Ton::Warnung));
            return;
        };
        let gewaehlt = if da.iter().any(|(k, _)| *k == self.ki) { &self.ki } else { erste };
        let mut ki = feld("ki", "Wer soll das machen?", Feldtyp::Auswahl, gewaehlt.clone().into());
        ki.hilfe = Some("Sie arbeitet mit deinem eigenen Konto, in einem eigenen Fenster am PC.".into());
        ki.optionen = da;
        let mut wunsch = feld(
            "wunsch",
            format!("Was soll an „{}“ anders werden?", self.titel(id)),
            Feldtyp::Bereich,
            self.wunsch.clone().into(),
        );
        wunsch.pflicht = true;
        wunsch.hilfe =
            Some("Zum Beispiel: Das Boot soll sich mit den Pfeiltasten steuern lassen. Keine Passwörter.".into());
        let los = knopf("wunsch-los", "KI darum bitten")
            .haupt()
            .hilfe("Danach fragt dich Windows oder dein Handy noch einmal. Vorher startet nichts.");
        a.inhalt.push(formular("wunsch", &[wunsch, ki], &[los]));
    }
}
