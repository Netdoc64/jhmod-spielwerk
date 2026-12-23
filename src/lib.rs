//! Spielwerk: 3D-Welten für den Browser starten, bearbeiten und zu Spielen machen.
//!
//! Das Modul zeigt die Welten auf diesem PC und ruft dafür nur Werkzeuge des Hosts. Welche Welt dazukommt, wählt der Mensch
//! im Dialog von Windows; ob eine KI daran arbeitet, entscheidet er in der Frage des Hosts. Netz erlauben und Entfernen gibt
//! es hier nicht: dafür hat der Host kein Werkzeug.

mod hilfen;
#[cfg(test)]
mod tests;
mod zeigen;

use hilfen::{ja, kurz, liste, s, Texte};
use jhmod_modul::ansicht::{Ansicht, Ton};
use jhmod_modul::{jhmod_ki, jhmod_modul, json, werkzeug, Antwort, Ereignis, Map, Modul, Value};

/// So viele Welten zeigt die Liste auf einmal; den Rest erreicht man mit „Weiter“.
pub(crate) const SEITE: usize = 30;
/// Länger wird ein Titel nie gezeigt.
pub(crate) const TITEL_MAX: usize = 80;

#[derive(Debug, Default, Clone, PartialEq)]
enum Ort {
    #[default]
    Liste,
    /// Eine neue leere Welt anlegen.
    Neu,
    /// Eine Welt mit allen Hinweisen.
    Welt(String),
    /// Den Wunsch an die KI aufschreiben.
    Wunsch(String),
}

#[derive(Default)]
pub struct Spielwerk {
    ort: Ort,
    /// Letzte Antwort von `spiel_liste`.
    stand: Value,
    stand_fehler: Option<String>,
    meldung: Option<(Ton, String)>,
    /// Kennung der Bitte, auf deren Ausgang gewartet wird.
    bitte: Option<String>,
    filter: String,
    /// Seite der Liste, ab 0.
    blatt: usize,
    /// Was im Formular stand, falls der Host es abweist.
    wunsch: String,
    ki: String,
    /// Dasselbe für das Formular „Neue leere Welt“.
    neu_titel: String,
    neu_vorlage: String,
    texte: Texte,
}

/// Der Satz des Hosts ist für den Menschen; `next` richtet sich an KIs und ist nur der Notnagel.
fn grund(code: String, message: String, next: Option<String>) -> String {
    if message.is_empty() {
        next.unwrap_or(code)
    } else {
        message
    }
}

impl Spielwerk {
    fn melde(&mut self, ton: Ton, t: impl Into<String>) {
        self.meldung = Some((ton, t.into()));
    }

    /// Ruft ein Werkzeug; eine Abweisung wird zur Meldung.
    fn rufen(&mut self, name: &str, args: Value) -> Option<Value> {
        match werkzeug(name, &args) {
            Antwort::Ok(v) => return Some(v),
            Antwort::Abgewiesen { code, message, next } => self.melde(Ton::Warnung, grund(code, message, next)),
            Antwort::Fehler(f) => self.melde(Ton::Fehler, f),
        }
        None
    }

    fn welt(&self, id: &str) -> Option<&Value> {
        liste(&self.stand, "spiele").iter().find(|w| s(w, "id") == id)
    }

    fn titel(&self, id: &str) -> String {
        kurz(self.welt(id).map_or(id, |w| s(w, "titel")), TITEL_MAX)
    }

    fn laden(&mut self) {
        match werkzeug("spiel_liste", &json!({})) {
            Antwort::Ok(v) => {
                self.stand = v;
                self.stand_fehler = None;
            }
            Antwort::Abgewiesen { code, message, next } => self.stand_fehler = Some(grund(code, message, next)),
            Antwort::Fehler(f) => self.stand_fehler = Some(f),
        }
        if self.stand_fehler.is_some() {
            return;
        }
        self.bitte_verfolgen();
        // Im Launcher entfernt, während sie hier offen war.
        if let Ort::Welt(id) | Ort::Wunsch(id) = &self.ort {
            if self.welt(id).is_none() {
                self.ort = Ort::Liste;
                self.melde(Ton::Info, "Diese Welt gibt es nicht mehr.");
            }
        }
    }

    /// Einlesen und Bearbeiten sind Bitten: wie sie ausgehen, steht erst später in der Liste.
    fn bitte_verfolgen(&mut self) {
        let Some(id) = self.bitte.clone() else { return };
        let Some(b) = liste(&self.stand, "bitten").iter().find(|b| s(b, "id") == id).cloned() else {
            // Der Host hat neu gestartet und kennt die Bitte nicht mehr.
            self.bitte = None;
            self.meldung = None;
            return;
        };
        let (art, zustand, spiel) = (s(&b, "art"), s(&b, "zustand"), s(&b, "spiel"));
        let satz = self
            .texte
            .satz(&["bitte", art, zustand])
            .unwrap_or(zustand)
            .replace("{welt}", &self.titel(spiel))
            .replace("{grund}", s(&b, "grund"));
        if !self.texte.nennt("offen", zustand) {
            self.bitte = None;
        }
        self.melde(self.texte.ton("bitteTon", zustand), satz.trim());
        if art == "einlesen" && zustand == "fertig" && self.ort == Ort::Liste {
            self.ort = Ort::Welt(spiel.into());
        }
    }

    fn bitten(&mut self, name: &str, args: Value) -> bool {
        let Some(v) = self.rufen(name, args) else { return false };
        self.bitte = Some(s(&v, "id").into());
        true
    }

    fn starten(&mut self, id: &str, einstieg: Option<&str>) {
        let mut args = json!({ "id": id });
        if let Some(e) = einstieg {
            args["einstieg"] = e.into();
        }
        if let Some(v) = self.rufen("spiel_starten", args) {
            match s(&v, "hinweis") {
                "" => self.melde(
                    Ton::Ok,
                    format!(
                        "„{}“ läuft am PC in einem eigenen Fenster. Schließt du es, ist die Welt beendet.",
                        self.titel(id)
                    ),
                ),
                hinweis => self.melde(Ton::Warnung, hinweis),
            }
        }
        self.laden();
    }

    fn knopf(&mut self, id: &str) {
        self.meldung = None;
        let (tat, wert) = id.split_once(':').unwrap_or((id, ""));
        match tat {
            "zip" | "ordner" => {
                self.bitten("spiel_einlesen", json!({ "art": tat }));
                self.laden();
            }
            "neu" => {
                self.neu_titel.clear();
                self.neu_vorlage.clear();
                self.ort = Ort::Neu;
            }
            "weiter" => self.blatt += 1,
            "vorher" => self.blatt = self.blatt.saturating_sub(1),
            "zurueck" => {
                self.ort = match &self.ort {
                    Ort::Wunsch(w) => Ort::Welt(w.clone()),
                    _ => Ort::Liste,
                };
                self.laden();
            }
            "auf" => self.ort = Ort::Welt(wert.into()),
            "start" => self.starten(wert, None),
            "seite" => self.seite_starten(wert),
            "halt" => {
                if self.rufen("spiel_halten", json!({ "id": wert })).is_some() {
                    self.melde(Ton::Ok, format!("„{}“ ist geschlossen. Spielstände bleiben.", self.titel(wert)));
                }
                self.laden();
            }
            "pruefen" => {
                if self.rufen("spiel_lesen", json!({ "id": wert })).is_some() {
                    self.melde(Ton::Ok, "Neu nachgesehen.");
                }
                self.laden();
            }
            "aendern" => {
                self.wunsch.clear();
                self.ort = Ort::Wunsch(wert.into());
            }
            _ => {}
        }
    }

    /// Der Knopf trägt nur eine Nummer; die Seite selbst kommt aus der Liste des Hosts.
    fn seite_starten(&mut self, nummer: &str) {
        let Ort::Welt(id) = self.ort.clone() else { return };
        let Ok(i) = nummer.parse::<usize>() else { return };
        let seite = self.welt(&id).and_then(|w| liste(w, "einstiege").get(i)).and_then(Value::as_str).map(String::from);
        if let Some(e) = seite {
            self.starten(&id, Some(&e));
        }
    }

    fn formular(&mut self, id: &str, werte: &Map<String, Value>) {
        self.meldung = None;
        let wert = |k: &str| werte.get(k).and_then(Value::as_str).unwrap_or_default().trim().to_string();
        match (id, self.ort.clone()) {
            ("anlegen", Ort::Neu) => {
                self.neu_titel = wert("titel");
                self.neu_vorlage = wert("vorlage");
                self.anlegen(self.neu_titel.clone(), self.neu_vorlage.clone());
            }
            ("wunsch", Ort::Wunsch(welt)) => {
                self.wunsch = wert("wunsch");
                self.ki = wert("ki");
                if self.wunsch.is_empty() {
                    self.melde(Ton::Warnung, "Schreib zuerst auf, was anders werden soll.");
                    return;
                }
                let args = json!({ "id": welt, "wunsch": self.wunsch, "ki": self.ki });
                if self.bitten("spiel_bearbeiten", args) {
                    self.ort = Ort::Welt(welt);
                    self.laden();
                }
            }
            _ => {}
        }
    }

    fn anlegen(&mut self, titel: String, vorlage: String) {
        if titel.is_empty() {
            self.melde(Ton::Warnung, "Gib der Welt zuerst einen Namen.");
            return;
        }
        let mut args = json!({ "titel": titel });
        if !vorlage.is_empty() {
            args["vorlage"] = vorlage.into();
        }
        if let Some(v) = self.rufen("spiel_anlegen", args) {
            self.ort = Ort::Welt(s(&v, "id").into());
            self.melde(Ton::Ok, "Angelegt. Starte sie, oder lass deine KI etwas daraus machen.");
            self.laden();
        }
    }

    /// Windows zeigt höchstens eine Auswahl zugleich.
    fn auswahl_offen(&self) -> bool {
        ja(&self.stand, "dialogOffen")
            || liste(&self.stand, "bitten")
                .iter()
                .any(|b| s(b, "art") == "einlesen" && self.texte.nennt("offen", s(b, "zustand")))
    }
}

impl Modul for Spielwerk {
    fn ereignis(&mut self, e: Ereignis) {
        match e {
            Ereignis::Start => self.laden(),
            // Ein offenes Formular bleibt stehen, sonst ginge Getipptes verloren.
            Ereignis::Takt if matches!(self.ort, Ort::Liste | Ort::Welt(_)) => self.laden(),
            Ereignis::Knopf { id } => self.knopf(&id),
            Ereignis::Eingabe { id, wert } if id == "filter" => {
                self.filter = wert.as_str().unwrap_or_default().into();
                self.blatt = 0;
            }
            Ereignis::Formular { id, werte, .. } => self.formular(&id, &werte),
            _ => {}
        }
    }

    fn ansicht(&self) -> Ansicht {
        self.zeigen()
    }
}

jhmod_modul!(Spielwerk, Spielwerk::default(), abi = 4);
jhmod_ki!("../ki.md");
