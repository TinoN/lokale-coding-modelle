```ts
export type Position = { name: string; menge: number; einzelpreisCent: number; steuersatz: number };

export function berechneRechnung(positionen: Position[], rabattCent: number): {
  positionen: { name: string; summeCent: number; rabattCent: number }[];
  steuern: { satz: number; nettoCent: number; steuerCent: number }[];
  nettoCent: number;
  bruttoCent: number;
} {
  // 1. Einzelsummen berechnen (kaufmännisch gerundet, exakt)
  const summen: number[] = positionen.map(p => {
    const mengeMilli = Math.round(p.menge * 1000);
    const product = mengeMilli * p.einzelpreisCent;
    const q = Math.floor(product / 1000);
    const r = product - q * 1000;
    return r >= 500 ? q + 1 : q;
  });

  const totalSumme = summen.reduce((a, b) => a + b, 0);

  // 2. Validierung
  if (rabattCent < 0) throw new RangeError("rabattCent darf nicht negativ sein");
  if (!Number.isInteger(rabattCent)) throw new RangeError("rabattCent muss eine ganze Zahl sein");
  if (rabattCent > totalSumme) throw new RangeError("rabattCent darf die Gesamtsumme nicht überschreiten");

  // 3. Rabatt verhältnismäßig verteilen (größter Rest)
  const rabattProPosition: number[] = positionen.map(() => 0);

  if (rabattCent > 0 && totalSumme > 0) {
    const baseShares: number[] = [];
    const remainders: number[] = [];

    for (let i = 0; i < positionen.length; i++) {
      const numerator = rabattCent * summen[i];
      const base = Math.floor(numerator / totalSumme);
      baseShares.push(base);
      remainders.push(numerator - base * totalSumme);
    }

    const distributed = baseShares.reduce((a, b) => a + b, 0);
    const restCents = rabattCent - distributed;

    const indices = Array.from({ length: positionen.length }, (_, i) => i);
    indices.sort((a, b) => remainders[b] - remainders[a] || a - b);

    for (let i = 0; i < positionen.length; i++) {
      rabattProPosition[i] = baseShares[i];
    }
    for (let k = 0; k < restCents; k++) {
      rabattProPosition[indices[k]]++;
    }
  }

  // 4. Steuern pro Satz berechnen
  const steuerMap = new Map<number, number>();
  for (let i = 0; i < positionen.length; i++) {
    const netto = summen[i] - rabattProPosition[i];
    const satz = positionen[i].steuersatz;
    steuerMap.set(satz, (steuerMap.get(satz) ?? 0) + netto);
  }

  const steuern = [...steuerMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([satz, netto]) => {
      const product = netto * satz;
      const q = Math.floor(product / 100);
      const r = product - q * 100;
      const steuerCent = r >= 50 ? q + 1 : q;
      return { satz, nettoCent: netto, steuerCent };
    });

  // 5. Gesamtsummen
  const nettoCent = totalSumme - rabattCent;
  const bruttoCent = nettoCent + steuern.reduce((a, s) => a + s.steuerCent, 0);

  return {
    positionen: positionen.map((p, i) => ({
      name: p.name,
      summeCent: summen[i],
      rabattCent: rabattProPosition[i],
    })),
    steuern,
    nettoCent,
    bruttoCent,
  };
}
```