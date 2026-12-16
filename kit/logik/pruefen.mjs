// Der Prüfer: liest spiel.json und nennt, was daran nicht stimmt, mit Stelle und nächstem Schritt. Führt nichts aus.
//
// | Prüfung | Beispiel |
// |---|---|
// | Form | unbekanntes Feld, falsche Art |
// | Verweise | eine Regel nennt eine Zone, die es nicht gibt |
// | Sackgassen | eine Aufgabe kann niemand erledigen, das Ende ist nicht zu erreichen |
//
// Erreichbarkeit wird großzügig geschätzt: was der Prüfer unerreichbar nennt, ist es auch. Dass ein Weg wirklich zu gehen
// ist, zeigt erst der Probelauf.
import { AKTIONEN, BEDINGUNGEN, ENDEN, EREIGNISSE, STAENDE, artVon } from './regeln.mjs';

const ID = /^[a-z][a-z0-9_]{0,39}$/;
const istText = (x) => typeof x === 'string' && x.trim() !== '' && x.length <= 600;
const istZahl = (x) => typeof x === 'number' && Number.isFinite(x);
const istOrt = (x) => Array.isArray(x) && x.length === 3 && x.every(istZahl);
const istMass = (x) => istOrt(x) && x.every((n) => n > 0);
const istJa = (x) => typeof x === 'boolean';
const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const ABLAGE = { ding: 'dinge', zone: 'zonen', gegenstand: 'gegenstaende', aufgabe: 'aufgaben', dialog: 'dialoge', bahn: 'bahnen', ton: 'toene' };

// Felder je Eintrag: [Prüfung, Pflicht?, was erwartet wird]
const FORM = {
  gegenstaende: { titel: [istText, true, 'Text'] },
  aufgaben: { titel: [istText, true, 'Text'], text: [istText, false, 'Text'] },
  dinge: {
    titel: [istText, true, 'Text'], ort: [istOrt, true, '[x, y, z]'], dreh: [istZahl, false, 'Zahl (Bogenmaß)'], nimmt: ['gegenstand', false], anzahl: [istZahl, false, 'Zahl'],
    benutzbar: [istJa, false, 'true oder false'], tut: [istText, false, 'Text'], gesperrt: [istJa, false, 'true oder false'], gesperrtText: [istText, false, 'Text'],
    verborgen: [istJa, false, 'true oder false'], reichweite: [istZahl, false, 'Zahl'], griff: [istZahl, false, 'Zahl'], sitz: [istZahl, false, 'Zahl'],
    stoss: [(x) => istObjekt(x) && istMass(x.mass) && Object.keys(x).length === 1, false, '{"mass": [Breite, Höhe, Tiefe]}'],
  },
  zonen: { ort: [istOrt, true, '[x, y, z]'], radius: [(x) => istZahl(x) && x > 0, false, 'Zahl über 0'], mass: [istMass, false, '[Breite, Höhe, Tiefe]'], dreh: [istZahl, false, 'Zahl (Bogenmaß)'], hoehe: [(x) => istZahl(x) && x > 0, false, 'Zahl über 0'] },
  bahnen: { punkte: [(x) => Array.isArray(x) && x.length > 1 && x.every(istOrt), true, 'mindestens zwei Orte'], tempo: [(x) => istZahl(x) && x > 0, true, 'Zahl über 0'] },
  toene: { form: [(x) => ['sinus', 'dreieck', 'rechteck', 'rauschen'].includes(x), false, 'sinus, dreieck, rechteck oder rauschen'], von: [istZahl, false, 'Zahl (Hertz)'], bis: [istZahl, false, 'Zahl (Hertz)'],
    dauer: [(x) => istZahl(x) && x > 0 && x <= 10, false, 'Sekunden'], laut: [(x) => istZahl(x) && x >= 0 && x <= 1, false, '0 bis 1'], datei: [(x) => /^[a-zA-Z0-9_./-]+\.(mp3|ogg|wav)$/.test(x) && !x.includes('..'), false, 'Datei im Spielordner'] },
  dialoge: { wer: [istText, true, 'Text'], zeilen: [(x) => Array.isArray(x) && x.length > 0 && x.every(istText), true, 'Liste von Texten'], antworten: [(x) => Array.isArray(x) && x.length > 0 && x.length <= 4, false, 'ein bis vier Antworten'] },
};
const KOPF = { format: 1, version: 1, id: 1, fassung: 1, titel: 1, hinweis: 0, spieler: 0, kamera: 0, start_text: 0, gegenstaende: 0, aufgaben: 0, dinge: 0, zonen: 0, bahnen: 0, toene: 0, dialoge: 0, regeln: 0, klang: 0 };

/** Liefert Befunde: [{schwere: 'fehler'|'hinweis', ort, text, tun}]. Leer heißt: in Ordnung. */
export function pruefeSpiel(spiel, grenzen) {
  const befunde = [];
  const sag = (schwere, ort, text, tun) => befunde.push({ schwere, ort, text, tun });
  const falsch = (ort, text, tun) => sag('fehler', ort, text, tun);
  if (!istObjekt(spiel)) return [{ schwere: 'fehler', ort: 'spiel.json', text: 'Das ist kein Objekt.', tun: 'Nimm spiele/steg/spiel.json als Vorlage.' }];
  for (const [f, pflicht] of Object.entries(KOPF)) if (pflicht && spiel[f] === undefined) falsch(f, 'fehlt.', 'Ergänzen, siehe kit/FORMAT.md.');
  for (const f of Object.keys(spiel)) if (!Object.hasOwn(KOPF, f)) falsch(f, 'kennt das Kit nicht.', `Erlaubt: ${Object.keys(KOPF).join(', ')}.`);
  if (spiel.format !== undefined && spiel.format !== 'spielwerk-spiel') falsch('format', 'muss „spielwerk-spiel“ sein.', 'Berichtigen.');
  if (spiel.version !== undefined && spiel.version !== 1) falsch('version', 'Dieses Kit kennt nur version 1.', 'Auf 1 setzen.');
  if (spiel.id !== undefined && !ID.test(spiel.id)) falsch('id', 'Nur Kleinbuchstaben, Ziffern und Unterstrich.', 'Umbenennen.');
  if (spiel.fassung !== undefined && !(Number.isInteger(spiel.fassung) && spiel.fassung > 0)) falsch('fassung', 'muss eine ganze Zahl ab 1 sein.', 'Erhöhen, wenn alte Spielstände nicht mehr passen.');
  if (spiel.titel !== undefined && !istText(spiel.titel)) falsch('titel', 'muss ein Text sein.', 'Berichtigen.');
  for (const [f, w] of Object.entries(spiel.spieler ?? {})) {
    if (!Object.hasOwn(grenzen.spieler, f)) falsch(`spieler.${f}`, 'kennt das Kit nicht.', `Erlaubt: ${Object.keys(grenzen.spieler).join(', ')}.`);
    else if (!istZahl(w) || w <= 0) falsch(`spieler.${f}`, 'muss eine Zahl über 0 sein.', 'Berichtigen.');
  }

  const gibt = (art, id) => istObjekt(spiel[ABLAGE[art]]) && Object.hasOwn(spiel[ABLAGE[art]], id);
  const benutzt = new Set();
  /** Ein Feld nach seiner Art prüfen; Verweise müssen treffen. */
  const feld = (ort, art, w) => {
    if (ABLAGE[art]) {
      benutzt.add(`${art}:${w}`);
      if (typeof w !== 'string' || !gibt(art, w)) falsch(ort, `zeigt auf „${w}“, das es unter ${ABLAGE[art]} nicht gibt.`, `Dort anlegen oder den Namen berichtigen. Es gibt: ${Object.keys(spiel[ABLAGE[art]] ?? {}).join(', ') || 'nichts'}.`);
      return;
    }
    const gut = { zahl: istZahl, text: istText, ja: istJa, ort: istOrt, merker: (x) => typeof x === 'string' && ID.test(x), wert: (x) => ['string', 'number', 'boolean'].includes(typeof x),
      stand: (x) => STAENDE.includes(x), ende: (x) => ENDEN.includes(x) }[art];
    if (!gut(w)) falsch(ort, `passt nicht, erwartet ist: ${{ stand: STAENDE.join(' oder '), ende: ENDEN.join(' oder '), ort: '[x, y, z]', ja: 'true oder false', merker: 'ein Name in Kleinbuchstaben' }[art] ?? art}.`, 'Berichtigen.');
  };
  for (const [liste, form] of Object.entries(FORM)) {
    if (spiel[liste] === undefined) continue;
    if (!istObjekt(spiel[liste])) { falsch(liste, 'muss ein Objekt mit Namen sein.', 'Berichtigen.'); continue; }
    for (const [id, e] of Object.entries(spiel[liste])) {
      const ort = `${liste}.${id}`;
      if (!ID.test(id)) falsch(ort, 'Namen haben nur Kleinbuchstaben, Ziffern und Unterstrich.', 'Umbenennen.');
      if (!istObjekt(e)) { falsch(ort, 'muss ein Objekt sein.', 'Berichtigen.'); continue; }
      for (const f of Object.keys(e)) if (!Object.hasOwn(form, f)) falsch(`${ort}.${f}`, 'kennt das Kit nicht.', `Erlaubt: ${Object.keys(form).join(', ')}.`);
      for (const [f, [probe, pflicht, was]] of Object.entries(form)) {
        if (e[f] === undefined) { if (pflicht) falsch(`${ort}.${f}`, 'fehlt.', `Erwartet: ${was}.`); continue; }
        if (typeof probe === 'string') feld(`${ort}.${f}`, probe, e[f]);
        else if (!probe(e[f])) falsch(`${ort}.${f}`, `passt nicht, erwartet ist: ${was}.`, 'Berichtigen.');
      }
    }
  }
  for (const [id, z] of Object.entries(spiel.zonen ?? {})) if (istObjekt(z) && (z.radius === undefined) === (z.mass === undefined)) falsch(`zonen.${id}`, 'braucht genau eins von radius und mass.', 'Berichtigen.');

  const liste = (ort, w, tu) => { if (w === undefined) return; if (!Array.isArray(w)) falsch(ort, 'muss eine Liste sein.', 'In [ ] setzen.'); else w.forEach((x, i) => tu(`${ort}[${i}]`, x)); };
  const eintrag = (tabelle, was) => (ort, e) => {
    const art = artVon(tabelle, e);
    if (!art) { falsch(ort, `ist keine ${was}, die das Kit kennt.`, `Es gibt: ${Object.keys(tabelle).join(', ')}.`); return; }
    const felder = { ...tabelle[art].pflicht, ...tabelle[art].frei };
    for (const f of Object.keys(tabelle[art].pflicht)) if (e[f] === undefined) falsch(`${ort}.${f}`, 'fehlt.', 'Ergänzen.');
    for (const [f, w] of Object.entries(e)) if (!Object.hasOwn(felder, f)) falsch(`${ort}.${f}`, `gehört nicht zu ${art}.`, `Erlaubt: ${Object.keys(felder).join(', ')}.`); else feld(`${ort}.${f}`, felder[f], w);
  };
  const aktion = eintrag(AKTIONEN, 'Aktion');
  const bedingung = (ort, b) => { if (istObjekt(b) && Object.hasOwn(b, 'nicht')) bedingung(`${ort}.nicht`, b.nicht); else eintrag(BEDINGUNGEN, 'Bedingung')(ort, b); };
  for (const [id, d] of Object.entries(spiel.dialoge ?? {})) liste(`dialoge.${id}.antworten`, d?.antworten, (ort, a) => {
    if (!istObjekt(a) || !istText(a.text)) { falsch(`${ort}.text`, 'fehlt.', 'Den Text der Antwort nennen.'); return; }
    for (const f of Object.keys(a)) if (!['text', 'falls', 'dann'].includes(f)) falsch(`${ort}.${f}`, 'kennt das Kit nicht.', 'Erlaubt: text, falls, dann.');
    liste(`${ort}.falls`, a.falls, bedingung);
    liste(`${ort}.dann`, a.dann, aktion);
  });
  const namen = new Set();
  liste('regeln', spiel.regeln, (ort, r) => {
    if (!istObjekt(r)) { falsch(ort, 'muss ein Objekt sein.', 'Berichtigen.'); return; }
    for (const f of Object.keys(r)) if (!['id', 'wenn', 'falls', 'dann', 'einmal'].includes(f)) falsch(`${ort}.${f}`, 'kennt das Kit nicht.', 'Erlaubt: id, wenn, falls, dann, einmal.');
    if (r.id !== undefined) { if (!ID.test(r.id) || namen.has(r.id)) falsch(`${ort}.id`, 'ist doppelt oder hat eine falsche Form.', 'Umbenennen.'); namen.add(r.id); }
    const felder = EREIGNISSE[r.wenn?.ereignis];
    if (!felder) falsch(`${ort}.wenn`, 'nennt kein Ereignis, das das Kit kennt.', `Es gibt: ${Object.keys(EREIGNISSE).join(', ')}.`);
    else for (const [f, w] of Object.entries(r.wenn)) if (f !== 'ereignis') { if (Object.hasOwn(felder, f)) feld(`${ort}.wenn.${f}`, felder[f], w); else falsch(`${ort}.wenn.${f}`, `gehört nicht zu ${r.wenn.ereignis}.`, `Erlaubt: ${Object.keys(felder).join(', ') || 'nichts'}.`); }
    if (r.wenn?.ereignis === 'nach' && r.wenn.sekunden === undefined) falsch(`${ort}.wenn.sekunden`, 'fehlt.', 'Ergänzen.');
    if (!Array.isArray(r.dann) || !r.dann.length) falsch(`${ort}.dann`, 'braucht mindestens eine Aktion.', 'Ergänzen.');
    liste(`${ort}.falls`, r.falls, bedingung);
    liste(`${ort}.dann`, r.dann, aktion);
  });
  if (!befunde.some((b) => b.schwere === 'fehler')) sackgassen(spiel, sag, benutzt);
  return befunde;
}

/** Was lässt sich überhaupt erreichen? Füllt Mengen, bis nichts Neues dazukommt. */
function sackgassen(spiel, sag, benutzt) {
  const kann = new Set(['start']);
  const hat = (x) => kann.has(x);
  const menge = {}; // Gegenstand -> so viele kann man höchstens bekommen
  const frei = new Set(Object.entries(spiel.dinge ?? {}).filter(([, d]) => !d.gesperrt).map(([id]) => id));
  const da = new Set(Object.entries(spiel.dinge ?? {}).filter(([, d]) => !d.verborgen).map(([id]) => id));
  const gelaufen = new Set();
  const quellen = new Map(); // was schon gezählt ist: eine Quelle zählt einmal, außer sie darf sich wiederholen
  const bekommt = (quelle, id, n) => { if (quellen.has(quelle)) return; quellen.set(quelle, true); menge[id] = (menge[id] ?? 0) + n; };
  const moeglich = (b) => {
    if (b.nicht) return true;
    switch (artVon(BEDINGUNGEN, b)) {
      case 'inventar': return (menge[b.inventar] ?? 0) >= (b.mindestens ?? 1);
      case 'aufgabe': return hat(`aufgabe:${b.aufgabe}:${b.stand}`);
      case 'merker': return hat(`merker:${b.merker}:${JSON.stringify(b.ist)}`);
      default: return true;
    }
  };
  const tun = (aktionen, quelle, oft) => aktionen.forEach((a, i) => {
    const art = artVon(AKTIONEN, a);
    if (art === 'aufgabe') kann.add(`aufgabe:${a.aufgabe}:${a.stand}`);
    if (art === 'merker') kann.add(`merker:${a.merker}:${JSON.stringify(a.wert)}`);
    if (art === 'dialog') kann.add(`dialog:${a.dialog}`);
    if (art === 'freigeben') frei.add(a.freigeben);
    if (art === 'zeige') da.add(a.zeige);
    if (art === 'fahre') kann.add(`bahn:${a.fahre}`);
    if (art === 'ende') kann.add(`ende:${a.ende}`);
    if (art === 'gib') bekommt(`${quelle}:${i}`, a.gib, oft ? Infinity : a.anzahl ?? 1);
  });
  const geschieht = (w) => {
    switch (w.ereignis) {
      case 'nimmt': case 'benutzt': return Object.entries(spiel.dinge ?? {}).some(([id, d]) => (w.ding ?? id) === id && frei.has(id) && da.has(id) && (w.ereignis === 'nimmt' ? d.nimmt : d.benutzbar));
      case 'aufgabe': return [...kann].some((k) => { const [a, id, s] = k.split(':'); return a === 'aufgabe' && (w.aufgabe ?? id) === id && (w.stand ?? s) === s; });
      case 'dialog_ende': return w.dialog ? hat(`dialog:${w.dialog}`) : [...kann].some((k) => k.startsWith('dialog:'));
      case 'ankommt': return w.bahn ? hat(`bahn:${w.bahn}`) : [...kann].some((k) => k.startsWith('bahn:'));
      default: return true;
    }
  };
  const groesse = () => kann.size + frei.size + da.size + gelaufen.size + quellen.size;
  for (let vorher = -1; vorher !== groesse();) {
    vorher = groesse();
    for (const [id, d] of Object.entries(spiel.dinge ?? {})) if (d.nimmt && frei.has(id) && da.has(id)) bekommt(`ding:${id}`, d.nimmt, d.anzahl ?? 1);
    (spiel.regeln ?? []).forEach((r, i) => { if (geschieht(r.wenn) && (r.falls ?? []).every(moeglich)) { gelaufen.add(i); tun(r.dann, `regel:${i}`, r.einmal === false); } });
    for (const [id, d] of Object.entries(spiel.dialoge ?? {})) if (hat(`dialog:${id}`)) (d.antworten ?? []).forEach((a, i) => { if ((a.falls ?? []).every(moeglich)) tun(a.dann ?? [], `antwort:${id}:${i}`, true); });
  }
  (spiel.regeln ?? []).forEach((r, i) => { if (!gelaufen.has(i)) sag('fehler', `regeln[${i}]${r.id ? ` (${r.id})` : ''}`, 'kann nie laufen: ihr Ereignis oder eine Bedingung tritt nie ein.', 'Nachsehen, wer das Ding freigibt, die Aufgabe setzt oder den Gegenstand gibt.'); });
  for (const id of Object.keys(spiel.aufgaben ?? {})) {
    if (!hat(`aufgabe:${id}:offen`) && !hat(`aufgabe:${id}:erledigt`)) sag('fehler', `aufgaben.${id}`, 'wird nie gestellt.', 'Eine Regel mit {"aufgabe": …, "stand": "offen"} anlegen oder die Aufgabe entfernen.');
    else if (!hat(`aufgabe:${id}:erledigt`)) sag('fehler', `aufgaben.${id}`, 'lässt sich nie erledigen.', 'Eine Regel anlegen, die sie auf erledigt setzt.');
  }
  for (const [id, d] of Object.entries(spiel.dialoge ?? {})) {
    if (!hat(`dialog:${id}`)) sag('hinweis', `dialoge.${id}`, 'beginnt nie.', 'Mit einer Aktion {"dialog": …} starten oder entfernen.');
    else if (d.antworten && d.antworten.every((a) => a.falls?.length)) sag('fehler', `dialoge.${id}`, 'Jede Antwort hat eine Bedingung; trifft keine zu, hängt der Spieler fest.', 'Eine Antwort ohne falls ergänzen.');
  }
  if (!hat('ende:gewonnen')) sag('fehler', 'regeln', 'Das Spiel lässt sich nicht gewinnen.', 'Eine erreichbare Regel mit {"ende": "gewonnen"} anlegen.');
  for (const [art, ablage] of Object.entries(ABLAGE)) if (['zone', 'gegenstand', 'bahn', 'ton'].includes(art)) for (const id of Object.keys(spiel[ablage] ?? {})) if (!benutzt.has(`${art}:${id}`)) sag('hinweis', `${ablage}.${id}`, 'wird nirgends benutzt.', 'Entfernen oder einbauen.');
}
