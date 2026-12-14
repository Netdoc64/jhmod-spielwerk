//! Kleine Helfer: Werte aus JSON und Sätze aus `texte.json`.

use jhmod_modul::ansicht::Ton;
use jhmod_modul::Value;

const TEXTE: &str = include_str!("../texte.json");

pub fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(Value::as_str).unwrap_or_default()
}

pub fn liste<'a>(v: &'a Value, k: &str) -> &'a [Value] {
    v.get(k).and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default()
}

pub fn ja(v: &Value, k: &str) -> bool {
    v.get(k).and_then(Value::as_bool).unwrap_or(false)
}

/// Titel und Dateinamen kommen aus fremden Welten: nur so viel davon zeigen, wie Platz hat.
pub fn kurz(t: &str, max: usize) -> String {
    if t.chars().count() <= max {
        return t.to_string();
    }
    t.chars().take(max).chain(['…']).collect()
}

/// Alle Texte und Zuordnungen. Wer erweitert, ergänzt in `texte.json` eine Zeile.
pub struct Texte(Value);

impl Default for Texte {
    fn default() -> Self {
        Texte(TEXTE.parse().unwrap_or_default())
    }
}

impl Texte {
    /// Der Satz unter `pfad`; `None`, wenn es ihn nicht gibt.
    pub fn satz(&self, pfad: &[&str]) -> Option<&str> {
        pfad.iter().try_fold(&self.0, |v, k| v.get(k))?.as_str()
    }

    /// Ein unbekannter Name bleibt, wie er ist.
    pub fn wort(&self, teil: &str, name: &str) -> String {
        self.satz(&[teil, name]).unwrap_or(name).to_string()
    }

    pub fn ton(&self, teil: &str, name: &str) -> Ton {
        let n = self.satz(&[teil, name]).unwrap_or_default();
        Ton::ALLE.into_iter().find(|t| t.name() == n).unwrap_or(Ton::Normal)
    }

    pub fn nennt(&self, teil: &str, name: &str) -> bool {
        liste(&self.0, teil).iter().any(|v| v.as_str() == Some(name))
    }
}

/// `1,5 MB` statt `1572864`.
pub fn groesse(bytes: u64) -> String {
    const STUFEN: [(&str, u64); 3] = [("GB", 1 << 30), ("MB", 1 << 20), ("KB", 1 << 10)];
    for (name, stufe) in STUFEN {
        if bytes >= stufe {
            return format!("{},{} {name}", bytes / stufe, bytes % stufe * 10 / stufe);
        }
    }
    format!("{bytes} Bytes")
}
