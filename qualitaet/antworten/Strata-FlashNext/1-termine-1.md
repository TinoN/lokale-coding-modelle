```ts
export type Intervall = { start: number; ende: number };

export function freieTermine(
  arbeitszeiten: Intervall[],
  belegt: Intervall[],
  opt: { dauer: number; raster: number; puffer: number }
): number[] {
  const { dauer, raster, puffer } = opt;

  // 1. Gültige Arbeitszeiten mergen (Aneinandergrenzen zählt als Überlappung)
  const workSorted = arbeitszeiten
    .filter(iv => iv.ende > iv.start)
    .map(iv => ({ start: iv.start, ende: iv.ende }))
    .sort((a, b) => a.start - b.start || a.ende - b.ende);
  const workMerged = mergeIntervals(workSorted, true);

  // 2. Gesperrte Startzeiten aus belegten Intervallen ableiten
  //    Ein Start s ist gesperrt durch [bStart, bEnd] genau dann, wenn
  //    bStart - puffer - dauer < s < bEnd + puffer  (offenes Intervall)
  const blockedRaw = belegt
    .filter(iv => iv.ende > iv.start)
    .map(iv => ({ start: iv.start - puffer - dauer, ende: iv.ende + puffer }))
    .filter(iv => iv.ende > iv.start)
    .sort((a, b) => a.start - b.start || a.ende - b.ende);
  // Bei gesperrten Intervallen nur echte Überlappung mergen (nicht Berührung),
  // da der Rand eines offenen Intervalls nicht gesperrt ist.
  const blockedMerged = mergeIntervals(blockedRaw, false);

  // 3. Für jede zusammenhängende Arbeitszeit die gültigen Startzeiten ermitteln
  const result: number[] = [];
  let bi = 0;

  for (const wi of workMerged) {
    const rangeStart = wi.start;
    const rangeEnd = wi.ende - dauer;
    if (rangeEnd < rangeStart) continue;

    // Erste Vielfaches von raster >= rangeStart
    let s = Math.ceil(rangeStart / raster) * raster;

    while (s <= rangeEnd) {
      // Zeiger über gesperrte Intervalle vorschieben
      while (bi < blockedMerged.length && blockedMerged[bi].ende <= s) {
        bi++;
      }
      // Prüfung: s strikt in einem gesperrten Intervall?
      if (bi < blockedMerged.length && blockedMerged[bi].start < s && s < blockedMerged[bi].ende) {
        // gesperrt – überspringen
      } else {
        result.push(s);
      }
      s += raster;
    }
  }

  return result;
}

function mergeIntervals(
  sorted: Intervall[],
  mergeTouching: boolean
): Intervall[] {
  if (sorted.length === 0) return [];
  const merged: Intervall[] = [{ start: sorted[0].start, ende: sorted[0].ende }];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const curr = sorted[i];
    const overlap = mergeTouching
      ? curr.start <= last.ende
      : curr.start < last.ende;
    if (overlap) {
      last.ende = Math.max(last.ende, curr.ende);
    } else {
      merged.push({ start: curr.start, ende: curr.ende });
    }
  }
  return merged;
}
```