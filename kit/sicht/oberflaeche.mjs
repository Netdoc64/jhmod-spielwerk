// Menü, Anzeigen, Dialoge, Untertitel und Fingertasten. Baut nur Knoten mit Text, nie HTML aus Daten.
// Alles geht mit der Tastatur; Dialoge und Hinweise stehen in Bereichen, die ein Vorleseprogramm mitliest.

export function erzeugeOberflaeche({ wurzel, spiel, texte, rufe }) {
  const doc = wurzel.ownerDocument;
  const el = (art, klasse = '', text = '') => { const e = doc.createElement(art); if (klasse) e.className = klasse; if (text) e.textContent = text; return e; };
  const knopf = (text, tun, klasse = '') => { const k = el('button', klasse, text); k.type = 'button'; k.addEventListener('click', tun); return k; };

  const aufgaben = el('ul', 'sw-aufgaben');
  aufgaben.setAttribute('aria-label', texte.aufgaben);
  const inventar = el('ul', 'sw-inventar');
  inventar.setAttribute('aria-label', texte.inventar);
  const hinweis = el('p', 'sw-hinweis');
  const untertitel = el('p', 'sw-untertitel');
  untertitel.setAttribute('role', 'status');
  const dialog = el('section', 'sw-dialog');
  dialog.setAttribute('aria-live', 'polite');
  const menue = el('section', 'sw-menue');
  menue.setAttribute('role', 'dialog');
  menue.setAttribute('aria-modal', 'true');
  const stoerung = el('p', 'sw-stoerung');
  stoerung.setAttribute('role', 'alert');
  const finger = el('div', 'sw-finger');
  for (const e of [hinweis, untertitel, dialog, menue, stoerung]) e.hidden = true;
  wurzel.append(aufgaben, inventar, hinweis, untertitel, dialog, finger, stoerung, menue);

  // Fingertasten: links ein Stick, rechts Springen, Benutzen und Menü. Nur auf Geräten mit Berührung.
  const beruehrt = 'ontouchstart' in wurzel.ownerDocument.defaultView;
  finger.hidden = !beruehrt;
  if (beruehrt) {
    const stick = el('div', 'sw-stick');
    const punkt = el('span');
    stick.append(punkt);
    let nr = null;
    const lege = (e) => {
      const r = stick.getBoundingClientRect();
      let x = ((e.clientX - r.left) / r.width) * 2 - 1;
      let y = ((e.clientY - r.top) / r.height) * 2 - 1;
      const l = Math.max(1, Math.hypot(x, y));
      x /= l; y /= l;
      punkt.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
      rufe.finger(-y, x);
    };
    stick.addEventListener('pointerdown', (e) => { nr = e.pointerId; stick.setPointerCapture(nr); lege(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === nr) lege(e); });
    for (const was of ['pointerup', 'pointercancel']) stick.addEventListener(was, () => { nr = null; punkt.style.transform = ''; rufe.finger(0, 0); });
    const rechts = el('div', 'sw-knoepfe');
    for (const [n, t] of [['benutzt', texte.benutzen], ['springt', texte.springen], ['menue', texte.menue]]) {
      const k = el('button', '', t);
      k.type = 'button';
      k.addEventListener('pointerdown', (e) => { e.preventDefault(); rufe.druecke(n); });
      rechts.append(k);
    }
    finger.append(stick, rechts);
  }

  // Antworten gehen auch mit den Ziffern: bei gefangenem Zeiger trifft man keinen Knopf.
  doc.addEventListener('keydown', (e) => {
    const i = Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]) - 1;
    const k = menue.hidden && !dialog.hidden && dialog.querySelectorAll('.sw-antworten button')[i];
    if (k) { e.preventDefault(); k.click(); }
  });

  let zuletzt = '';
  let dialogZuletzt = '';
  const datum = (wann) => new Date(wann).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
  const zeit = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  return {
    /** Je Bild. Gebaut wird nur, wenn sich etwas geändert hat. */
    zeige(stand, griff, antworten) {
      const neu = JSON.stringify([stand.aufgaben, stand.inventar, stand.text?.text, griff, stand.dialog !== null]);
      if (neu !== zuletzt) {
        zuletzt = neu;
        aufgaben.replaceChildren(...Object.entries(stand.aufgaben).filter(([, s]) => s === 'offen').map(([id]) => {
          const a = spiel.aufgaben[id];
          const li = el('li');
          li.append(el('strong', '', a.titel));
          if (a.text) li.append(el('span', '', a.text));
          return li;
        }));
        inventar.replaceChildren(...Object.entries(stand.inventar).filter(([, n]) => n > 0).map(([id, n]) => el('li', '', spiel.gegenstaende[id].titel + (n > 1 ? ` × ${n}` : ''))));
        hinweis.hidden = !griff;
        hinweis.textContent = griff ? `${beruehrt ? '' : `${texte.taste}  `}${griff.titel} ${griff.tut}` : '';
        untertitel.hidden = !stand.text;
        untertitel.textContent = stand.text?.text ?? '';
      }
      const d = stand.dialog;
      const jetzt = JSON.stringify([d?.id, d?.zeile, antworten.map((a) => a.nr)]);
      if (jetzt === dialogZuletzt) return;
      dialogZuletzt = jetzt;
      dialog.hidden = !d;
      if (!d) return;
      const daten = spiel.dialoge[d.id];
      dialog.replaceChildren(el('strong', '', daten.wer), el('p', '', daten.zeilen[d.zeile]));
      if (antworten.length) {
        const liste = el('div', 'sw-antworten');
        antworten.forEach((a, i) => liste.append(knopf(`${i + 1}  ${a.text}`, () => rufe.waehle(a.nr))));
        dialog.append(liste);
        liste.firstChild.focus();
      } else dialog.append(knopf(texte.weiter, () => rufe.druecke('springt')));
    },
    /** Menü. art: start, pause oder ende. plaetze kommen aus speicher.liste(). */
    menue({ art, ende = null, plaetze = [], einstellungen, kameras = [], gespeichert = '' }) {
      menue.hidden = false;
      const titel = art === 'start' ? spiel.titel : art === 'ende' ? texte.enden[ende] : texte.pause;
      menue.setAttribute('aria-label', titel);
      const kopf = [el('h1', '', titel)];
      if (art === 'start' && spiel.start_text) kopf.push(el('p', '', spiel.start_text));
      const reihe = el('div', 'sw-reihe');
      const selbst = plaetze.find((p) => p.platz === 'selbst');
      if (art === 'pause') reihe.append(knopf(texte.weiterspielen, rufe.weiter, 'sw-haupt'));
      if (art === 'start' && selbst?.wann) reihe.append(knopf(`${texte.weiterspielen} (${datum(selbst.wann)})`, () => rufe.laden('selbst'), 'sw-haupt'));
      reihe.append(knopf(texte.neu, rufe.neu, art === 'start' && selbst?.wann ? '' : art === 'pause' ? '' : 'sw-haupt'));
      const staende = el('fieldset');
      staende.append(el('legend', '', texte.staende));
      for (const p of plaetze.filter((x) => x.platz !== 'selbst')) {
        const z = el('div', 'sw-platz');
        z.append(el('span', '', `${texte.platz} ${p.platz}: ${p.wann ? `${datum(p.wann)}, ${zeit(p.sekunden ?? 0)}` : texte.leer}`));
        if (art === 'pause') z.append(knopf(p.wann ? texte.ueberschreiben : texte.speichern, () => rufe.speichern(p.platz)));
        if (p.wann) z.append(knopf(texte.laden, () => rufe.laden(p.platz)));
        staende.append(z);
      }
      const regler = el('fieldset');
      regler.append(el('legend', '', texte.einstellungen));
      const schieber = (name, text, max) => {
        const l = el('label', '', text);
        const i = el('input');
        Object.assign(i, { type: 'range', min: 0, max, step: 0.05, value: einstellungen[name] });
        i.addEventListener('input', () => rufe.einstellen({ [name]: Number(i.value) }));
        l.append(i);
        return l;
      };
      const wahl = el('label', '', texte.kamera);
      const s = el('select');
      for (const k of kameras) { const o = el('option', '', texte.kameras[k]); o.value = k; o.selected = k === einstellungen.kamera; s.append(o); }
      s.addEventListener('change', () => rufe.einstellen({ kamera: s.value }));
      wahl.append(s);
      regler.append(schieber('laut', texte.laut, 1), schieber('maus', texte.maus, 3), wahl);
      const unten = el('p', 'sw-klein', gespeichert || texte.steuerung);
      menue.replaceChildren(...kopf, reihe, staende, regler, unten);
      reihe.querySelector('button').focus();
    },
    zu() { menue.hidden = true; doc.activeElement?.blur?.(); },
    stoerung(text) { stoerung.hidden = !text; stoerung.textContent = text ?? ''; },
  };
}
