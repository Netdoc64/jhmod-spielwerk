//! Spielwerk: 3D-Welten für den Browser starten, bearbeiten und zu Spielen machen.
//!
//! Diese Fassung zeigt nur ihren Stand. Welten starten kann sie erst, wenn ein Host die Werkzeuge dafür anbietet.

use jhmod_modul::ansicht::{hinweis, text, Ansicht, Ton};
use jhmod_modul::{jhmod_modul, Ereignis, Modul};

/// Noch ohne Zustand: es gibt nichts zu bedienen.
#[derive(Debug, Default)]
pub struct Spielwerk;

impl Modul for Spielwerk {
    fn ereignis(&mut self, _e: Ereignis) {}

    fn ansicht(&self) -> Ansicht {
        let mut a = Ansicht::neu("Spielwerk");
        a.inhalt.push(hinweis("Im Aufbau: Dieses Modul kann noch keine Welten starten.", Ton::Info, None));
        a.inhalt.push(text("Geplant: 3D-Welten per Klick öffnen, gestalten und zu Spielen machen.", Ton::Normal));
        a
    }
}

jhmod_modul!(Spielwerk, Spielwerk, abi = 4);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sagt_ehrlich_was_noch_fehlt() {
        let mut m = Spielwerk;
        m.ereignis(Ereignis::Start);
        assert!(m.ansicht().json().contains("noch keine Welten starten"));
    }

    #[test]
    fn manifest_gueltig_ohne_ki_karte() {
        let befunde = jhmod_modul::ki::pruefen_json(include_str!("../jhmod.json"), None);
        assert!(befunde.is_empty(), "{befunde:?}");
    }
}
