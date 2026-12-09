export type Intervall = { start: number; ende: number };
export function freieTermine(a: Intervall[], b: Intervall[], o: { dauer: number; raster: number; puffer: number }): number[] {
  const ok = (i: Intervall) => i.ende > i.start, w: Intervall[] = [], r: number[] = [];
  for (const i of a.filter(ok).sort((x, y) => x.start - y.start)) {
    const l = w.at(-1);
    if (l && i.start <= l.ende) l.ende = Math.max(l.ende, i.ende); else w.push({ ...i });
  }
  const bel = b.filter(ok);
  for (const i of w) for (let s = Math.ceil(i.start / o.raster) * o.raster; s + o.dauer <= i.ende; s += o.raster)
    if (bel.every(x => s + o.dauer + o.puffer <= x.start || s >= x.ende + o.puffer)) r.push(s);
  return r;
}
