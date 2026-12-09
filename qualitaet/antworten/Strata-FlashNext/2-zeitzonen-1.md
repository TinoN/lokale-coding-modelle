```typescript
export function serientermine(s: {
  startDatum: string;
  uhrzeit: string;
  zeitzone: string;
  intervallWochen: number;
  anzahl: number;
  ausnahmen?: string[];
}): string[] {
  const { startDatum, uhrzeit, zeitzone, intervallWochen, anzahl, ausnahmen } = s;

  const [startY, startMo, startD] = startDatum.split('-').map(Number);
  const [hours, minutes] = uhrzeit.split(':').map(Number);

  const offsets = getTwoOffsets(zeitzone, startY);
  const offsetStd = Math.min(offsets[0], offsets[1]);
  const offsetDST = Math.max(offsets[0], offsets[1]);

  const results: string[] = [];
  const ausnahmenSet = new Set(ausnahmen ?? []);

  for (let i = 0; i < anzahl; i++) {
    const dayOffset = i * intervallWochen * 7;
    const dt = new Date(Date.UTC(startY, startMo - 1, startD + dayOffset));
    const y = dt.getUTCFullYear();
    const mo = dt.getUTCMonth() + 1;
    const d = dt.getUTCDate();

    const localDateStr =
      `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    if (ausnahmenSet.has(localDateStr)) continue;

    const targetAsUTC = Date.UTC(y, mo - 1, d, hours, minutes, 0);
    const tStd = targetAsUTC - offsetStd;
    const tDst = targetAsUTC - offsetDST;

    const matchesStd = verifyLocalTime(tStd, zeitzone, y, mo, d, hours, minutes);
    const matchesDst = verifyLocalTime(tDst, zeitzone, y, mo, d, hours, minutes);

    let utcMs: number;
    if (matchesStd && matchesDst) {
      utcMs = Math.min(tStd, tDst);
    } else if (matchesStd) {
      utcMs = tStd;
    } else if (matchesDst) {
      utcMs = tDst;
    } else {
      utcMs = tStd;
    }

    results.push(new Date(utcMs).toISOString());
  }

  return results;
}

function getTwoOffsets(timezone: string, year: number): [number, number] {
  const janTs = Date.UTC(year, 0, 15, 12, 0, 0);
  const julTs = Date.UTC(year, 6, 15, 12, 0, 0);
  return [getUtcOffset(timezone, janTs), getUtcOffset(timezone, julTs)];
}

function getUtcOffset(timezone: string, timestamp: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(timestamp);

  const get = (type: string): number => {
    const p = parts.find((x) => x.type === type);
    return p ? parseInt(p.value, 10) : 0;
  };

  let h = get('hour');
  if (h === 24) h = 0;

  const localAsUTC = Date.UTC(get('year'), get('month') - 1, get('day'), h, get('minute'), get('second'));
  return localAsUTC - timestamp;
}

function verifyLocalTime(
  utcMs: number,
  timezone: string,
  y: number,
  mo: number,
  d: number,
  h: number,
  min: number,
): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(utcMs);

  const get = (type: string): number => {
    const p = parts.find((x) => x.type === type);
    return p ? parseInt(p.value, 10) : 0;
  };

  let actualH = get('hour');
  if (actualH === 24) actualH = 0;

  return (
    get('year') === y &&
    get('month') === mo &&
    get('day') === d &&
    actualH === h &&
    get('minute') === min
  );
}
```