export class LadeCache<T> {
  private werte = new Map<string, { wert: T; bis: number }>();
  private laufend = new Map<string, Promise<T>>();
  private lade: (s: string) => Promise<T>;
  private opt: { ttlMs: number; max: number; jetzt: () => number };
  constructor(lade: (s: string) => Promise<T>, opt: { ttlMs: number; max: number; jetzt: () => number }) { this.lade = lade; this.opt = opt; }
  async get(s: string): Promise<T> {
    const tr = this.werte.get(s);
    if (tr) {
      this.werte.delete(s);
      if (tr.bis > this.opt.jetzt()) { this.werte.set(s, tr); return tr.wert; }
    }
    const l = this.laufend.get(s);
    if (l) return l;
    const p: Promise<T> = (async () => this.lade(s))().then(wert => {
      if (this.laufend.get(s) === p) {
        this.laufend.delete(s);
        this.werte.delete(s);
        this.werte.set(s, { wert, bis: this.opt.jetzt() + this.opt.ttlMs });
        while (this.werte.size > this.opt.max) this.werte.delete(this.werte.keys().next().value!);
      }
      return wert;
    }, e => { if (this.laufend.get(s) === p) this.laufend.delete(s); throw e; });
    this.laufend.set(s, p);
    return p;
  }
  invalidate(s: string): void { this.werte.delete(s); this.laufend.delete(s); }
}
