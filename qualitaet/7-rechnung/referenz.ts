export type Position = { name: string; menge: number; einzelpreisCent: number; steuersatz: number };
export function berechneRechnung(pos: Position[], rabatt: number) {
  const summen = pos.map(p => Math.floor((Math.round(p.menge * 1000) * p.einzelpreisCent + 500) / 1000));
  const total = summen.reduce((a, b) => a + b, 0);
  if (!Number.isInteger(rabatt) || rabatt < 0 || rabatt > total) throw new RangeError('rabattCent');
  const rab = summen.map(s => (total ? Math.floor((rabatt * s) / total) : 0));
  const rest = summen.map((s, i) => ({ i, r: total ? (rabatt * s) % total : 0 })).sort((a, b) => b.r - a.r || a.i - b.i);
  let uebrig = rabatt - rab.reduce((a, b) => a + b, 0);
  for (const { i } of rest) { if (uebrig-- <= 0) break; rab[i]++; }
  const steuern = [...new Set(pos.map(p => p.steuersatz))].sort((a, b) => a - b).map(satz => {
    const nettoCent = pos.reduce((a, p, i) => a + (p.steuersatz === satz ? summen[i] - rab[i] : 0), 0);
    return { satz, nettoCent, steuerCent: Math.floor((nettoCent * satz + 50) / 100) };
  });
  const nettoCent = total - rabatt;
  return { positionen: pos.map((p, i) => ({ name: p.name, summeCent: summen[i], rabattCent: rab[i] })), steuern, nettoCent, bruttoCent: nettoCent + steuern.reduce((a, s) => a + s.steuerCent, 0) };
}
