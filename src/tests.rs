use super::*;
use jhmod_modul::ersatz;
use std::cell::RefCell;
use std::rc::Rc;

type Rufe = Rc<RefCell<Vec<(String, Value)>>>;

/// Grenze des Vertrags für eine ganze Ansicht.
const ANSICHT_MAX: usize = 131_072;

fn welt(id: &str, titel: &str, zustand: &str) -> Value {
    json!({ "id": id, "titel": titel, "zustand": zustand, "einstieg": "index.html", "einstiege": ["index.html"],
            "technik": ["webgpu"], "netz": { "frei": false, "braucht": [] }, "bytes": 1_572_864, "befunde": [] })
}

fn stand(spiele: Vec<Value>, bitten: Vec<Value>) -> Value {
    json!({ "spiele": spiele, "bitten": bitten, "dialogOffen": false,
            "vorlagen": [{ "id": "leer", "titel": "Leere Welt" }],
            "kis": [{ "id": "claude", "titel": "Claude Code", "gefunden": false },
                    { "id": "codex", "titel": "Codex", "gefunden": true }] })
}

/// Ein Host im Kleinen: seine Liste lässt sich während des Tests ändern, alle Rufe werden gemerkt.
fn start(liste: Value) -> (Spielwerk, Rc<RefCell<Value>>, Rufe) {
    let (l, r) = (Rc::new(RefCell::new(liste)), Rufe::default());
    let (l2, r2) = (l.clone(), r.clone());
    ersatz::setzen(move |name, args| {
        r2.borrow_mut().push((name.into(), args.clone()));
        let ergebnis = match name {
            "spiel_liste" => l2.borrow().clone(),
            "spiel_einlesen" | "spiel_bearbeiten" => json!({ "id": "b1", "zustand": "wartet" }),
            "spiel_anlegen" => welt("neu", "Neu", "bereit"),
            _ => json!({}),
        };
        json!({ "ok": true, "ergebnis": ergebnis })
    });
    let mut m = Spielwerk::default();
    m.ereignis(Ereignis::Start);
    (m, l, r)
}

fn zeigt(m: &Spielwerk, t: &str) -> bool {
    m.ansicht().json().contains(t)
}

/// Drückt nur, was der Mensch gerade auch sieht.
fn druecke(m: &mut Spielwerk, id: &str) {
    assert!(zeigt(m, &format!("\"id\":\"{id}\"")), "Knopf {id} fehlt: {}", m.ansicht().json());
    m.ereignis(Ereignis::Knopf { id: id.into() });
}

fn sende(m: &mut Spielwerk, id: &str, werte: Value) {
    let werte = werte.as_object().cloned().unwrap_or_default();
    m.ereignis(Ereignis::Formular { id: id.into(), knopf: format!("{id}-los"), werte });
}

fn letzter(r: &Rufe, name: &str) -> Option<Value> {
    r.borrow().iter().rev().find(|(n, _)| n == name).map(|(_, a)| a.clone())
}

#[test]
fn leere_liste_sagt_was_zu_tun_ist() {
    let (m, ..) = start(stand(vec![], vec![]));
    assert!(zeigt(&m, "Welt als ZIP einlesen"));
    assert!(zeigt(&m, "ohne Schutzwerte"));
}

#[test]
fn zip_einlesen_und_starten_sind_zwei_klicks() {
    let (mut m, l, r) = start(stand(vec![], vec![]));
    *l.borrow_mut() = stand(vec![], vec![json!({ "id": "b1", "art": "einlesen", "zustand": "wartet" })]);
    druecke(&mut m, "zip");
    assert_eq!(letzter(&r, "spiel_einlesen"), Some(json!({ "art": "zip" })));
    assert!(zeigt(&m, "Auswahl von Windows"));
    assert!(m.auswahl_offen());
    *l.borrow_mut() = stand(
        vec![welt("sumpf", "Sumpf", "bereit")],
        vec![json!({ "id": "b1", "art": "einlesen", "zustand": "fertig", "spiel": "sumpf" })],
    );
    m.ereignis(Ereignis::Takt);
    assert!(zeigt(&m, "„Sumpf“ ist da."));
    druecke(&mut m, "start:sumpf");
    assert_eq!(letzter(&r, "spiel_starten"), Some(json!({ "id": "sumpf" })));
    // Die erledigte Bitte überschreibt die neue Meldung nicht mehr.
    m.ereignis(Ereignis::Takt);
    assert!(zeigt(&m, "eigenen Fenster"));
}

#[test]
fn abbruch_und_fehler_stehen_als_satz_da() {
    for (zustand, satz) in [("abgebrochen", "nichts ausgewählt"), ("fehler", "Die ZIP ist kaputt.")] {
        let (mut m, l, _) = start(stand(vec![], vec![]));
        let b = json!({ "id": "b1", "art": "einlesen", "zustand": zustand, "grund": "Die ZIP ist kaputt." });
        *l.borrow_mut() = stand(vec![], vec![b]);
        druecke(&mut m, "ordner");
        assert!(zeigt(&m, satz), "{zustand}");
        assert!(m.bitte.is_none());
    }
}

#[test]
fn hinweis_beim_starten_geht_nicht_verloren() {
    let (mut m, ..) = start(stand(vec![welt("s", "S", "bereit")], vec![]));
    let l = stand(vec![welt("s", "S", "laeuft")], vec![]);
    ersatz::setzen(move |name, _| {
        let e = if name == "spiel_liste" { l.clone() } else { json!({ "hinweis": "Spielstände fehlen diesmal." }) };
        json!({ "ok": true, "ergebnis": e })
    });
    druecke(&mut m, "start:s");
    assert!(zeigt(&m, "Spielstände fehlen diesmal."));
}

#[test]
fn mehrere_seiten_waehlt_der_mensch() {
    let mut w = welt("s", "S", "einstiegWaehlen");
    w["einstiege"] = json!(["a/index.html", "b/index.html"]);
    w["einstieg"] = Value::Null;
    let (mut m, _, r) = start(stand(vec![w], vec![]));
    assert!(!zeigt(&m, "start:s"), "ohne Wahl kein Starten");
    druecke(&mut m, "auf:s");
    druecke(&mut m, "seite:1");
    assert_eq!(letzter(&r, "spiel_starten"), Some(json!({ "id": "s", "einstieg": "b/index.html" })));
    // Eine Nummer, die es nicht gibt, startet nichts.
    let vorher = r.borrow().len();
    m.ereignis(Ereignis::Knopf { id: "seite:9".into() });
    assert_eq!(r.borrow().len(), vorher);
}

#[test]
fn laufende_welt_laesst_sich_schliessen() {
    let (mut m, _, r) = start(stand(vec![welt("s", "S", "laeuft")], vec![]));
    assert!(!zeigt(&m, "start:s"));
    druecke(&mut m, "halt:s");
    assert_eq!(letzter(&r, "spiel_halten"), Some(json!({ "id": "s" })));
    assert!(zeigt(&m, "ist geschlossen"));
}

#[test]
fn befunde_in_einfachen_worten_und_unbekannte_im_wortlaut_des_hosts() {
    let mut w = welt("s", "S", "bereit");
    w["befunde"] = json!([{ "code": "netzZu", "text": "roh", "next": "Satz für eine KI" },
                          { "code": "ganzNeu", "text": "Etwas Neues.", "next": "Tu das." }]);
    let (mut m, ..) = start(stand(vec![w], vec![]));
    assert!(zeigt(&m, "Achtung"));
    druecke(&mut m, "auf:s");
    assert!(zeigt(&m, "lädt Teile aus dem Internet"));
    assert!(!zeigt(&m, "Satz für eine KI"));
    assert!(zeigt(&m, "Etwas Neues. Tu das."));
}

#[test]
fn anlegen_oeffnet_die_neue_welt() {
    let (mut m, l, r) = start(stand(vec![], vec![]));
    druecke(&mut m, "neu");
    sende(&mut m, "anlegen", json!({ "titel": "  " }));
    assert!(zeigt(&m, "zuerst einen Namen"));
    assert!(letzter(&r, "spiel_anlegen").is_none());
    *l.borrow_mut() = stand(vec![welt("neu", "Neu", "bereit")], vec![]);
    sende(&mut m, "anlegen", json!({ "titel": "Neu" }));
    assert_eq!(letzter(&r, "spiel_anlegen"), Some(json!({ "titel": "Neu" })));
    assert!(zeigt(&m, "start:neu"));
}

#[test]
fn ki_aendern_ist_nur_eine_bitte_und_nennt_nur_vorhandene() {
    let (mut m, l, r) = start(stand(vec![welt("s", "Sumpf", "bereit")], vec![]));
    druecke(&mut m, "auf:s");
    druecke(&mut m, "aendern:s");
    assert!(zeigt(&m, "Codex"));
    assert!(!zeigt(&m, "Claude Code"), "nicht eingerichtet");
    // Im offenen Formular lädt der Takt nicht neu.
    let vorher = r.borrow().len();
    m.ereignis(Ereignis::Takt);
    assert_eq!(r.borrow().len(), vorher);
    let b = json!({ "id": "b1", "art": "bearbeiten", "zustand": "wartet", "spiel": "s" });
    *l.borrow_mut() = stand(vec![welt("s", "Sumpf", "bereit")], vec![b]);
    sende(&mut m, "wunsch", json!({ "wunsch": "Boot steuern", "ki": "codex" }));
    let gerufen = json!({ "id": "s", "wunsch": "Boot steuern", "ki": "codex" });
    assert_eq!(letzter(&r, "spiel_bearbeiten"), Some(gerufen));
    assert!(zeigt(&m, "deine KI an „Sumpf“ arbeiten darf"));
}

#[test]
fn abweisung_zeigt_den_satz_des_hosts_und_behaelt_den_wunsch() {
    let (mut m, ..) = start(stand(vec![welt("s", "S", "bereit")], vec![]));
    druecke(&mut m, "auf:s");
    druecke(&mut m, "aendern:s");
    ersatz::setzen(
        |_, _| json!({ "ok": false, "code": "x", "message": "Es wartet schon eine Bitte.", "next": "lies" }),
    );
    sende(&mut m, "wunsch", json!({ "wunsch": "Mein Wunsch", "ki": "codex" }));
    assert!(zeigt(&m, "Es wartet schon eine Bitte."));
    assert!(zeigt(&m, "Mein Wunsch"));
}

#[test]
fn ohne_freigabe_steht_der_ausweg_da() {
    ersatz::setzen(
        |_, _| json!({ "ok": false, "code": "werkzeug_nicht_im_modul", "message": "", "next": "Freigeben." }),
    );
    let mut m = Spielwerk::default();
    m.ereignis(Ereignis::Start);
    assert!(zeigt(&m, "nicht anzeigen"));
    assert!(zeigt(&m, "Freigeben."));
}

#[test]
fn entfernte_welt_fuehrt_zur_liste_zurueck() {
    let (mut m, l, _) = start(stand(vec![welt("s", "S", "bereit")], vec![]));
    druecke(&mut m, "auf:s");
    *l.borrow_mut() = stand(vec![], vec![]);
    m.ereignis(Ereignis::Takt);
    assert!(zeigt(&m, "gibt es nicht mehr"));
    assert_eq!(m.ort, Ort::Liste);
}

#[test]
fn viele_welten_mit_langen_texten_bleiben_unter_der_grenze() {
    let lang = "ä".repeat(4000);
    let viele = (0..200).map(|i| {
        let mut w = welt(&format!("w{i}-{}", "x".repeat(35)), &format!("{i} {lang}"), "bereit");
        w["befunde"] = json!(vec![json!({ "code": lang, "text": lang, "next": lang }); 50]);
        w["einstiege"] = json!(vec![lang.clone(); 100]);
        w["technik"] = json!(vec![lang.clone(); 50]);
        w
    });
    let (mut m, ..) = start(stand(viele.collect(), vec![]));
    assert!(zeigt(&m, "Seite 1 von 7"));
    assert!(m.ansicht().json().len() < ANSICHT_MAX);
    for _ in 0..6 {
        druecke(&mut m, "weiter");
    }
    assert!(zeigt(&m, "199 ä"));
    let alle = m.ansicht().json().len();
    assert!(alle < ANSICHT_MAX, "Liste: {alle} Bytes");
    m.ereignis(Ereignis::Knopf { id: format!("auf:w3-{}", "x".repeat(35)) });
    let eine = m.ansicht().json().len();
    assert!(eine < ANSICHT_MAX, "Welt: {eine} Bytes");
}

#[test]
fn suche_findet_ohne_gross_und_klein() {
    let (mut m, ..) = start(stand(vec![welt("a", "Sumpf", "bereit"), welt("b", "Wüste", "bereit")], vec![]));
    m.ereignis(Ereignis::Eingabe { id: "filter".into(), wert: "WÜS".into() });
    assert!(zeigt(&m, "Wüste"));
    assert!(!zeigt(&m, "Sumpf"));
}

#[test]
fn groessen_sind_lesbar() {
    assert_eq!(hilfen::groesse(131), "131 Bytes");
    assert_eq!(hilfen::groesse(1_572_864), "1,5 MB");
    assert_eq!(hilfen::groesse(3 << 30), "3,0 GB");
}

#[test]
fn ki_karte_gueltig() {
    let befunde = jhmod_modul::ki::pruefen_json(include_str!("../jhmod.json"), Some(include_bytes!("../ki.md")));
    assert!(befunde.is_empty(), "{befunde:?}");
}

#[test]
fn abgewiesenes_anlegen_behaelt_titel_und_vorlage() {
    let feldwert = |m: &Spielwerk, id: &str| {
        let v = m.ansicht().wert();
        let f = v["inhalt"].as_array().unwrap().iter().find(|e| e["art"] == "formular").unwrap()["felder"].clone();
        f.as_array().unwrap().iter().find(|f| f["id"] == id).unwrap()["wert"].clone()
    };
    let mut l = stand(vec![], vec![]);
    l["vorlagen"] = json!([{ "id": "leer", "titel": "Leere Welt" }, { "id": "steg", "titel": "Der Steg" }]);
    let (mut m, liste, _) = start(l);
    druecke(&mut m, "neu");
    // Ohne Namen bleibt die gewählte Vorlage stehen.
    sende(&mut m, "anlegen", json!({ "titel": "", "vorlage": "steg" }));
    assert_eq!(feldwert(&m, "vorlage"), "steg");
    let liste2 = liste.clone();
    ersatz::setzen(move |name, _| match name {
        "spiel_liste" => json!({ "ok": true, "ergebnis": liste2.borrow().clone() }),
        _ => json!({ "ok": false, "code": "x", "message": "Kein Platz mehr.", "next": "lies" }),
    });
    sende(&mut m, "anlegen", json!({ "titel": "Mein Hafen", "vorlage": "steg" }));
    m.ereignis(Ereignis::Takt);
    assert!(zeigt(&m, "Kein Platz mehr."));
    assert_eq!((feldwert(&m, "titel"), feldwert(&m, "vorlage")), (json!("Mein Hafen"), json!("steg")));
    // Wer neu anfängt, bekommt ein leeres Formular.
    druecke(&mut m, "zurueck");
    druecke(&mut m, "neu");
    assert_eq!((feldwert(&m, "titel"), feldwert(&m, "vorlage")), (json!(""), json!("leer")));
}
