export class FormelFehler extends Error { position: number; constructor(m: string, p: number) { super(m); this.position = p; } }
type K = () => number;
export function berechne(s: string, v: Record<string, number> = {}): number {
  let i = 0;
  const ws = () => { while (/\s/.test(s[i] ?? '')) i++; };
  const weg = (): never => { ws(); throw new FormelFehler(i >= s.length ? 'Unerwartetes Ende' : `Unerwartet: ${s[i]}`, Math.min(i, s.length)); };
  const nimm = (...o: string[]) => { ws(); const x = o.find(y => s.startsWith(y, i)); if (x) i += x.length; return x; };
  const muss = (o: string) => { if (!nimm(o)) weg(); };
  const vgl = (): K => {
    let l = sum();
    for (;;) {
      const o = nimm('<=', '>=', '<>', '<', '>', '='); if (!o) return l;
      const a = l, b = sum();
      l = () => { const x = a(), y = b(); return +(o === '<' ? x < y : o === '<=' ? x <= y : o === '>' ? x > y : o === '>=' ? x >= y : o === '=' ? x === y : x !== y); };
    }
  };
  const sum = (): K => { let l = mul(); for (;;) { const o = nimm('+', '-'); if (!o) return l; const a = l, b = mul(); l = o === '+' ? () => a() + b() : () => a() - b(); } };
  const mul = (): K => {
    let l = vor();
    for (;;) {
      const o = nimm('*', '/'); if (!o) return l;
      const p = i - 1, a = l, b = vor();
      l = o === '*' ? () => a() * b() : () => { const x = a(), y = b(); if (y === 0) throw new FormelFehler('Division durch 0', p); return x / y; };
    }
  };
  const vor = (): K => { if (nimm('-')) { const a = vor(); return () => -a(); } return pot(); };
  const pot = (): K => { const a = atom(); if (nimm('^')) { const b = vor(); return () => a() ** b(); } return a; };
  const atom = (): K => {
    if (nimm('(')) { const a = vgl(); muss(')'); return a; }
    ws();
    const z = /^\d+(?:[.,]\d+)?/.exec(s.slice(i));
    if (z) { i += z[0].length; const n = +z[0].replace(',', '.'); return () => n; }
    const m = /^[\p{L}_][\p{L}\d_]*/u.exec(s.slice(i));
    if (!m) return weg();
    const p = i, name = m[0]; i += name.length;
    if (!nimm('(')) { return () => { if (!Object.hasOwn(v, name)) throw new FormelFehler(`Unbekannt: ${name}`, p); return v[name]; }; }
    if (!['min', 'max', 'runde', 'wenn'].includes(name)) throw new FormelFehler(`Unbekannte Funktion ${name}`, p);
    const a: K[] = [vgl()];
    const max = name === 'runde' ? 2 : name === 'wenn' ? 3 : Infinity;
    while (a.length < max && nimm(';')) a.push(vgl());
    if (name === 'wenn' && a.length < 3) weg();
    muss(')');
    if (name === 'wenn') return () => (a[0]() !== 0 ? a[1]() : a[2]());
    if (name === 'runde') return () => { const x = a[0](), n = a[1]?.() ?? 0, r = +(Math.round(+(Math.abs(x) + 'e' + n)) + 'e' + -n); return x < 0 ? -r : r; };
    return () => Math[name as 'min' | 'max'](...a.map(k => k()));
  };
  const k = vgl(); ws();
  if (i < s.length) weg();
  return k();
}
