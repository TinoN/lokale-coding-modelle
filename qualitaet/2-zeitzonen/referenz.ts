function offset(utc: number, zone: string): number {
  const p: any = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(utc)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utc;
}
export function serientermine(s: { startDatum: string; uhrzeit: string; zeitzone: string; intervallWochen: number; anzahl: number; ausnahmen?: string[] }): string[] {
  const r: string[] = [];
  for (let n = 0; n < s.anzahl; n++) {
    const lokal = Date.parse(`${s.startDatum}T${s.uhrzeit}:00Z`) + n * s.intervallWochen * 7 * 864e5;
    if (s.ausnahmen?.includes(new Date(lokal).toISOString().slice(0, 10))) continue;
    const vor = offset(lokal - 864e5, s.zeitzone), nach = offset(lokal + 864e5, s.zeitzone);
    const gut = [lokal - vor, lokal - nach].filter(u => u + offset(u, s.zeitzone) === lokal);
    r.push(new Date(gut.length ? Math.min(...gut) : lokal - vor).toISOString());
  }
  return r;
}
