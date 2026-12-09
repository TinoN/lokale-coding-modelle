Diese Klasse hat mehrere Fehler. Korrigiere sie, sodass alle Regeln unten gelten. Die öffentliche Schnittstelle bleibt gleich. Gib die vollständige korrigierte Datei zurück.

```ts
export class LadeCache<T> {
  private werte = new Map<string, { wert: T; bis: number }>();
  private laufend = new Map<string, Promise<T>>();
  private lade: (schluessel: string) => Promise<T>;
  private opt: { ttlMs: number; max: number; jetzt: () => number };

  constructor(lade: (schluessel: string) => Promise<T>, opt: { ttlMs: number; max: number; jetzt: () => number }) {
    this.lade = lade;
    this.opt = opt;
  }

  async get(schluessel: string): Promise<T> {
    const treffer = this.werte.get(schluessel);
    if (treffer?.wert && treffer.bis >= this.opt.jetzt()) return treffer.wert;
    if (this.laufend.has(schluessel)) return this.laufend.get(schluessel)!;
    const p = this.lade(schluessel);
    this.laufend.set(schluessel, p);
    const wert = await p;
    this.laufend.delete(schluessel);
    this.werte.set(schluessel, { wert, bis: this.opt.jetzt() + this.opt.ttlMs });
    if (this.werte.size > this.opt.max) this.werte.delete([...this.werte.keys()].pop()!);
    return wert;
  }

  invalidate(schluessel: string): void {
    this.werte.delete(schluessel);
  }
}
```

- Ein geladener Wert gilt `ttlMs` lang, gezählt ab dem Ende des Ladens. Nach genau `ttlMs` ist er abgelaufen.
- Auch `null`, `undefined`, `0`, `false` und `''` werden zwischengespeichert.
- Gleichzeitige Aufrufe für denselben Schlüssel lösen nur ein Laden aus.
- Schlägt das Laden fehl (auch wenn `lade` synchron wirft), erhalten alle Wartenden den Fehler. Er wird nicht gespeichert, der nächste Aufruf lädt neu.
- Es bleiben höchstens `max` Werte gespeichert. Verdrängt wird der am längsten nicht benutzte Wert, ein Treffer zählt als Benutzung.
- `invalidate` entfernt den Wert. Läuft gerade ein Laden, erhalten die bisher Wartenden noch dessen Ergebnis, es wird aber nicht gespeichert. Ein `get` nach `invalidate` lädt neu.
