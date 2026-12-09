```ts
type CacheEintrag<T> = { wert: T; bis: number };
type LaufEintrag<T> = { promise: Promise<T>; speichern: boolean };

export class LadeCache<T> {
  // Insertionsreihenfolge = Nutzungshistorie (vorn = am längsten nicht benutzt)
  private werte = new Map<string, CacheEintrag<T>>();
  private laufend = new Map<string, LaufEintrag<T>>();
  private lade: (schluessel: string) => Promise<T>;
  private opt: { ttlMs: number; max: number; jetzt: () => number };

  constructor(lade: (schluessel: string) => Promise<T>, opt: { ttlMs: number; max: number; jetzt: () => number }) {
    this.lade = lade;
    this.opt = opt;
  }

  async get(schluessel: string): Promise<T> {
    const jetzt = this.opt.jetzt();
    const treffer = this.werte.get(schluessel);
    if (treffer !== undefined) {
      if (treffer.bis > jetzt) {
        // Treffer zählt als Benutzung: Eintrag an das Ende der Historie stellen
        this.werte.delete(schluessel);
        this.werte.set(schluessel, treffer);
        return treffer.wert;
      }
      // abgelaufen (nach genau ttlMs) -> verwerfen
      this.werte.delete(schluessel);
    }

    const laufend = this.laufend.get(schluessel);
    if (laufend !== undefined) return laufend.promise;

    let promise: Promise<T>;
    try {
      promise = this.lade(schluessel);
    } catch (fehler) {
      // synchroner Fehler: nichts gespeichert, nichts zu bereinigen
      throw fehler;
    }

    const eintrag: LaufEintrag<T> = { promise, speichern: true };
    this.laufend.set(schluessel, eintrag);

    try {
      const wert = await promise;
      if (eintrag.speichern) {
        // TTL läuft ab dem Ende des Ladens
        const bis = this.opt.jetzt() + this.opt.ttlMs;
        this.werte.delete(schluessel);
        this.werte.set(schluessel, { wert, bis });
        while (this.werte.size > this.opt.max) {
          const aeltester = this.werte.keys().next();
          if (aeltester.done) break;
          this.werte.delete(aeltester.value);
        }
      }
      return wert;
    } finally {
      // bei Erfolg wie auch beim Fehler: nur den eigenen Eintrag entfernen
      if (this.laufend.get(schluessel) === eintrag) this.laufend.delete(schluessel);
    }
  }

  invalidate(schluessel: string): void {
    this.werte.delete(schluessel);
    const eintrag = this.laufend.get(schluessel);
    if (eintrag !== undefined) {
      // bereits Wartende bekommen das Ergebnis, aber es wird nicht gespeichert
      eintrag.speichern = false;
      // der nächste Aufruf lädt neu
      this.laufend.delete(schluessel);
    }
  }
}
```