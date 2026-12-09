```ts
// Serientermine mit Ortszeit-Semantik in einer IANA-Zeitzone.
// Läuft in Node >= 22.6 (Native TypeScript, nur entfernbarbare Typ-Syntax).
// Keine externen Bibliotheken, keine Abhängigkeit von der Zeitzone des Rechners.

const STUNNE_MS = 3_600_000;
const TAGE_MS = 86_400_000;

/** Eingabe der Funktion. */
export type SerientermineEingabe = {
  /** 'JJJJ-MM-TT', Ortsdatum des ersten Termins. */
  startDatum: string;
  /** 'HH:MM', Ortszeit. */
  uhrzeit: string;
  /** IANA-Name, z. B. 'Europe/Berlin'. */
  zeitzone: string;
  /** 1 = jede Woche, 2 = alle zwei Wochen. */
  intervallWochen: number;
  /** Zahl der Termine vor Abzug der Ausnahmen. */
  anzahl: number;
  /** Ortsdaten 'JJJJ-MM-TT', die ausfallen. */
  ausnahmen?: string[];
};

/** Gecachte Formatierer (teuer in der Erstellung). */
const formatCache = new Map<string, Intl.DateTimeFormat>();

function formatterFür(zeitzone: string): Intl.DateTimeFormat {
  const vorhanden = formatCache.get(zeitzone);
  if (vorhanden !== undefined) return vorhanden;
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zeitzone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    throw new RangeError(`Unbekannte Zeitzone: ${zeitzone}`);
  }
  formatCache.set(zeitzone, fmt);
  return fmt;
}

/** Kalendertag/Uhrzeit als „Pseudo-UTC“-Millisekunden (reine Zivil arithmetic). */
function zivilAlsUtc(
 jahr: number,
 monat: number,
 tag: number,
 stunde: number,
 minute: number,
 sekunde = 0): number {
  const d = new Date(0);
  d.setUTCFullYear(jahr, monat - 1, tag);
  d.setUTCHours(stunde, minute, sekunde, 0);
  return d.getTime();
}

/** Zeitversatz (UTC-Offset) der Zeitzone am given instant, in Millisekunden. */
function zeitversatz(instantMs: number, zeitzone: string): number {
  const sek = Math.floor(instantMs / 1000) * 1000;
  const fmt = formatterFür(zeitzone);
  let j = 0;
  let m = 1;
  let t = 1;
  let h = 0;
  let mi = 0;
  let s = 0;
  for (const teil of fmt.formatToParts(new Date(sek))) {
    switch (teil.type) {
      case 'year':
        j = Number(teil.value);
        break;
      case 'month':
        m = Number(teil.value);
        break;
      case 'day':
        t = Number(teil.value);
        break;
      case 'hour':
        h = Number(teil.value) % 24;
        break;
      case 'minute':
        mi = Number(teil.value);
        break;
      case 'second':
        s = Number(teil.value);
        break;
      default:
        break;
    }
  }
  return zivilAlsUtc(j, m, t, h, mi, s) - sek;
}

/**
 * Suchfenster für Zeitzonen-Offsets: der relevante Zeitzonenwechsel liegt
 * (selbst bei extreme Offsets) innerhalb von ±48 h um die gesuchte Ortszeit.
 */
const PROBEN: number[] = [0, -TAGE_MS, TAGE_MS, -2 * TAGE_MS, 2 * TAGE_MS];

/**
 * Ortszeit (als Pseudo-UTC-Millisekunden) -> tatsächlicher UTC-Zeitpunkt.
 *
 * - Existiert die Ortszeit einmal oder zweimal: es gilt der frühere Zeitpunkt.
 * - Existiert die Ortszeit nicht (Sommerzeit-Lücke): wird um die Länge der
 *   Lücke nach hinten verschoben (02:30 -> 03:30 Ortszeit in Berlin).
 */
function loesungszeit(ortWs: number, zeitzone: string, tiefe = 0): number {
  const vers: number[] = [];
  for (const p of PROBEN) {
    const v = zeitversatz(ortWs + p, zeitzone);
    if (!vers.includes(v)) vers.push(v);
  }

  const kandidaten: number[] = [];
  for (const v of vers) {
    const t = ortWs - v;
    // Ein Kandidat ist gültig, wenn sein eigener Offset die Ortszeit wiedergibt.
    if (t + zeitversatz(t, zeitzone) === ortWs) kandidaten.push(t);
  }
  if (kandidaten.length > 0) return Math.min(...kandidaten);

  // Keine gültige Auflösung => Ortszeit existiert an diesem Tag nicht.
  if (tiefe >= 8) {
    throw new RangeError(`Ortszeit nicht auflösbar für ${zeitzone} (${ortWs})`);
  }
  const luecke = Math.max(...vers) - Math.min(...vers);
  return loesungszeit(ortWs + luecke, zeitzone, tiefe + 1);
}

const MUSTER_DATUM = /^(\d{4})-(\d{2})-(\d{2})$/;
const MUSTER_UHRZEIT = /^(\d{2}):(\d{2})$/;

function zwei(stelle: number): string {
  return String(stelle).padStart(2, '0');
}

/**
 * Berechnet die UTC-Zeitpunkte der Serientermine.
 * Die Ortszeit (Datum + Uhrzeit) bleibt über Zeitumstellungen hinweg gleich.
 */
export function serientermine(s: SerientermineEingabe): string[] {
  const mD = MUSTER_DATUM.exec(s.startDatum);
  if (mD === null) {
    throw new TypeError(`startDatum erwartet 'JJJJ-MM-TT', erhalten: ${s.startDatum}`);
  }
  const mU = MUSTER_UHRZEIT.exec(s.uhrzeit);
  if (mU === null) {
    throw new TypeError(`uhrzeit erwartet 'HH:MM', erhalten: ${s.uhrzeit}`);
  }
  if (typeof s.zeitzone !== 'string' || s.zeitzone.length === 0) {
    throw new TypeError('zeitzone muss ein nicht-leerer IANA-Name sein');
  }
  if (!Number.isInteger(s.intervallWochen) || s.intervallWochen < 1) {
    throw new RangeError('intervallWochen muss eine ganze Zahl >= 1 sein');
  }
  if (!Number.isInteger(s.anzahl) || s.anzahl < 0) {
    throw new RangeError('anzahl muss eine ganze Zahl >= 0 sein');
  }

  const jahr = Number(mD[1]);
  const monat = Number(mD[2]);
  const tag = Number(mD[3]);
  const stunde = Number(mU[1]);
  const minute = Number(mU[2]);
  if (monat < 1 || monat > 12 || tag < 1 || tag > 31 || stunde > 23 || minute > 59) {
    throw new RangeError('startDatum/uhrzeit außerhalb des gültigen Bereichs');
  }
  // Wirft bei unbekannter Zeitzone einen RangeError.
  formatterFür(s.zeitzone);

  const zeitzone = s.zeitzone;
  const ausnahmen = new Set(s.ausnahmen ?? []);

  // Nr. des Tages seit 1970-01-01 (UTC-Rechnung => rechnerzonenunabhängig).
  const startNr = Math.round(zivilAlsUtc(jahr, monat, tag, 0, 0) / TAGE_MS);
  const schritt = 7 * s.intervallWochen;

  const ergebnis: string[] = [];
  for (let i = 0; i < s.anzahl; i++) {
    const nr = startNr + i * schritt;
    const d = new Date(nr * TAGE_MS);
    const jj = d.getUTCFullYear();
    const mm = d.getUTCMonth() + 1;
    const tt = d.getUTCDate();
    const ort = `${String(jj).padStart(4, '0')}-${zwei(mm)}-${zwei(tt)}`;
    if (ausnahmen.has(ort)) continue; // Ausnahme: Termin entfällt

    const ortWs = zivilAlsUtc(jj, mm, tt, stunde, minute);
    ergebnis.push(new Date(loesungszeit(ortWs, zeitzone)).toISOString());
  }
  return ergebnis;
}
```