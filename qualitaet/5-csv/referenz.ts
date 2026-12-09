export function parseCsv(text: string): Record<string, string>[] {
  const s = text.replace(/^﻿/, '');
  let i = 0, zeile = 1, sep = '';
  const rows: { z: number; f: string[] }[] = [];
  const nl = () => { if (s[i] === '\r' && s[i + 1] === '\n') i++; i++; zeile++; };
  const trenn = () => {
    const n: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
    let q = false;
    for (let k = i; k < s.length; k++) {
      if (s[k] === '"') q = !q;
      else if (!q && (s[k] === '\n' || s[k] === '\r')) break;
      else if (!q && s[k] in n) n[s[k]]++;
    }
    return Object.keys(n).reduce((a, b) => (n[b] > n[a] ? b : a));
  };
  while (i < s.length) {
    if (s[i] === '\n' || s[i] === '\r') { nl(); continue; }
    sep ||= trenn();
    const start = zeile, f: string[] = [];
    for (;;) {
      let v = '';
      if (s[i] === '"') {
        i++;
        for (;;) {
          if (i >= s.length) throw new Error(`Anfuehrungszeichen nicht geschlossen, Zeile ${start}`);
          if (s[i] === '"') { if (s[i + 1] === '"') { v += '"'; i += 2; continue; } i++; break; }
          if (s[i] === '\n' || s[i] === '\r') { const a = i; nl(); v += s.slice(a, i); continue; }
          v += s[i++];
        }
      }
      while (i < s.length && s[i] !== sep && s[i] !== '\n' && s[i] !== '\r') v += s[i++];
      f.push(v);
      if (s[i] === sep) { i++; continue; }
      if (i < s.length) nl();
      break;
    }
    rows.push({ z: start, f });
  }
  if (!rows.length) return [];
  const n = new Map<string, number>();
  const kopf = rows[0].f.map(x => { const k = x.trim(), c = (n.get(k) ?? 0) + 1; n.set(k, c); return c > 1 ? `${k}_${c}` : k; });
  return rows.slice(1).map(({ z, f }) => {
    if (f.length > kopf.length) throw new Error(`Zu viele Felder, Zeile ${z}`);
    return Object.fromEntries(kopf.map((k, j) => [k, f[j] ?? '']));
  });
}
