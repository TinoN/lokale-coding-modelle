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
    if (treffer && treffer.bis > this.opt.jetzt()) {
      this.werte.delete(schluessel);
      this.werte.set(schluessel, treffer);
      return treffer.wert;
    }
    if (this.laufend.has(schluessel)) return this.laufend.get(schluessel)!;

    let p: Promise<T>;
    try {
      p = this.lade(schluessel);
    } catch (err) {
      p = Promise.reject(err);
    }
    this.laufend.set(schluessel, p);

    try {
      const wert = await p;
      if (this.laufend.get(schluessel) === p) {
        this.laufend.delete(schluessel);
        this.werte.delete(schluessel);
        this.werte.set(schluessel, { wert, bis: this.opt.jetzt() + this.opt.ttlMs });
        if (this.werte.size > this.opt.max) {
          const aelteste = this.werte.keys().next().value!;
          this.werte.delete(aelteste);
        }
      }
      return wert;
    } catch (err) {
      if (this.laufend.get(schluessel) === p) {
        this.laufend.delete(schluessel);
      }
      throw err;
    }
  }

  invalidate(schluessel: string): void {
    this.werte.delete(schluessel);
    this.laufend.delete(schluessel);
  }
}
```