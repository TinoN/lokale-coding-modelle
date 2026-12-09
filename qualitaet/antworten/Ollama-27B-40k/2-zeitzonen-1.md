```ts
export function serientermine(s: {
  startDatum: string;
  uhrzeit: string;
  zeitzone: string;
  intervallWochen: number;
  anzahl: number;
  ausnahmen?: string[];
}): string[] {
  const startParts = s.startDatum.split("-");
  const startYear = Number(startParts[0]);
  const startMonth = Number(startParts[1]);
  const startDay = Number(startParts[2]);

  const timeParts = s.uhrzeit.split(":");
  const uhr = Number(timeParts[0]);
  const min = Number(timeParts[1]);

  const ausnahmen = new Set(s.ausnahmen ?? []);
  const baseMs = Date.UTC(startYear, startMonth - 1, startDay);
  const MS_PER_DAY = 86_400_000;

  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: s.zeitzone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  function offsetMinutes(utcMs: number): number {
    const parts = dtf.formatToParts(new Date(utcMs));
    let y = 0, mo = 0, d = 0, h = 0, mi = 0, se = 0;
    for (const p of parts) {
      switch (p.type) {
        case "year": y = +p.value; break;
        case "month": mo = +p.value; break;
        case "day": d = +p.value; break;
        case "hour": h = +p.value; break;
        case "minute": mi = +p.value; break;
        case "second": se = +p.value; break;
      }
    }
    // Manche ICU-Versionen liefern "24" für Mitternacht
    if (h === 24) h = 0;
    return Math.round((Date.UTC(y, mo - 1, d, h, mi, se) - utcMs) / 60000);
  }

  function toUtc(y: number, mo: number, d: number): number {
    // Ortszeit als UTC interpretieren → erste Schätzung
    const guess = Date.UTC(y, mo - 1, d, uhr, min);
    const off1 = offsetMinutes(guess);
    const utc1 = guess - off1 * 60000;

    // Zweite Iteration löst Gap (Sommerzeit) und Overlap (Winterzeit) auf:
    //  • Gap:    off1 > off2  →  Ortszeit existiert nicht,
    //             Ergebnis = guess - off2 verschiebt um die Lücke nach vorn.
    //  • Overlap: off1 < off2  →  Ortszeit doppelt,
    //             Ergebnis = guess - off2 nimmt den früheren Zeitpunkt.
    //  • Normal: off1 === off2 →  utc1 ist bereits korrekt.
    const off2 = offsetMinutes(utc1);
    return off1 === off2 ? utc1 : guess - off2 * 60000;
  }

  const result: string[] = [];

  for (let i = 0; i < s.anzahl; i++) {
    const dateMs = baseMs + i * s.intervallWochen * 7 * MS_PER_DAY;
    const dt = new Date(dateMs);
    const y = dt.getUTCFullYear();
    const mo = dt.getUTCMonth() + 1;
    const d = dt.getUTCDate();

    const key = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (ausnahmen.has(key)) continue;

    result.push(new Date(toUtc(y, mo, d)).toISOString());
  }

  return result;
}
```