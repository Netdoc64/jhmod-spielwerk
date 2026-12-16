// Die Sprache der Regeln: wenn (Ereignis), falls (Bedingungen), dann (Aktionen). Diese Tabellen sind die ganze Sprache;
// der Prüfer (pruefen.mjs) liest dieselben. Jedes Feld nennt, worauf es zeigt: so findet der Prüfer tote Verweise.
//
// Feldarten: ding, zone, gegenstand, aufgabe, dialog, bahn, ton (Verweise in spiel.json), zahl, text, ja (wahr oder falsch),
// wert (Zahl, Text oder ja/nein), merker (frei gewählter Name), ort ([x, y, z]), stand (offen oder erledigt), ende.

export const EREIGNISSE = {
  start: {},
  betritt: { zone: 'zone' },
  verlaesst: { zone: 'zone' },
  nimmt: { ding: 'ding' },
  benutzt: { ding: 'ding' },
  aufgabe: { aufgabe: 'aufgabe', stand: 'stand' },
  dialog_ende: { dialog: 'dialog' },
  ankommt: { bahn: 'bahn' },
  nach: { sekunden: 'zahl' },
};

export const BEDINGUNGEN = {
  inventar: { pflicht: { inventar: 'gegenstand' }, frei: { mindestens: 'zahl' } },
  aufgabe: { pflicht: { aufgabe: 'aufgabe', stand: 'stand' }, frei: {} },
  merker: { pflicht: { merker: 'merker', ist: 'wert' }, frei: {} },
  in_zone: { pflicht: { in_zone: 'zone' }, frei: {} },
};

export const AKTIONEN = {
  aufgabe: { pflicht: { aufgabe: 'aufgabe', stand: 'stand' }, frei: {} },
  dialog: { pflicht: { dialog: 'dialog' }, frei: {} },
  gib: { pflicht: { gib: 'gegenstand' }, frei: { anzahl: 'zahl' } },
  nimm: { pflicht: { nimm: 'gegenstand' }, frei: { anzahl: 'zahl' } },
  merker: { pflicht: { merker: 'merker', wert: 'wert' }, frei: {} },
  freigeben: { pflicht: { freigeben: 'ding' }, frei: {} },
  sperren: { pflicht: { sperren: 'ding' }, frei: {} },
  zeige: { pflicht: { zeige: 'ding' }, frei: {} },
  verberge: { pflicht: { verberge: 'ding' }, frei: {} },
  fahre: { pflicht: { fahre: 'bahn', ding: 'ding' }, frei: { mit_spieler: 'ja' } },
  setze_spieler: { pflicht: { setze_spieler: 'ort' }, frei: { blick: 'zahl' } },
  ton: { pflicht: { ton: 'ton' }, frei: {} },
  text: { pflicht: { text: 'text' }, frei: { sekunden: 'zahl' } },
  ende: { pflicht: { ende: 'ende' }, frei: {} },
};

export const ENDEN = ['gewonnen', 'verloren'];
export const STAENDE = ['offen', 'erledigt'];

/** Welche Art ist dieser Eintrag? Genau eine Tabelle muss passen. */
export const artVon = (tabelle, eintrag) => Object.keys(tabelle).find((art) => eintrag && typeof eintrag === 'object' && Object.hasOwn(eintrag, art)) ?? null;

/** Trifft eine Bedingung jetzt zu? nicht: {...} kehrt sie um. */
export function trifftZu(b, stand) {
  if (Object.hasOwn(b, 'nicht')) return !trifftZu(b.nicht, stand);
  switch (artVon(BEDINGUNGEN, b)) {
    case 'inventar': return (stand.inventar[b.inventar] ?? 0) >= (b.mindestens ?? 1);
    case 'aufgabe': return stand.aufgaben[b.aufgabe] === b.stand;
    case 'merker': return stand.merker[b.merker] === b.ist;
    case 'in_zone': return stand.zonen.includes(b.in_zone);
    default: return false;
  }
}

/** Passt ein Ereignis zu wenn? Jedes genannte Feld muss stimmen; wer ist immer der Spieler. */
export const passt = (wenn, e) => wenn.ereignis === e.ereignis && Object.keys(EREIGNISSE[e.ereignis] ?? {}).every((f) => wenn[f] === undefined || wenn[f] === e[f]);
