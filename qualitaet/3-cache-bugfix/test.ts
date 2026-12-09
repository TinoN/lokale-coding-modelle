import { t, gleich, los } from '../helfer.ts';
import { LadeCache } from './loesung.ts';
const bau = (lade: (s: string, n: number) => any, max = 10) => { const z = { n: 0, uhr: 0 }; return { z, c: new LadeCache<any>(s => lade(s, ++z.n), { ttlMs: 100, max, jetzt: () => z.uhr }) }; };
t('Treffer und Ablauf genau nach ttlMs', async () => { const { z, c } = bau(async (_, n) => n); gleich(await c.get('a'), 1); z.uhr = 99; gleich(await c.get('a'), 1); z.uhr = 100; gleich(await c.get('a'), 2); });
for (const w of [null, undefined, 0, false, '']) t(`speichert ${JSON.stringify(w)}`, async () => { const { z, c } = bau(async () => w); await c.get('a'); gleich(await c.get('a'), w); gleich(z.n, 1); });
t('gleichzeitige Aufrufe laden einmal', async () => { const { z, c } = bau(async () => 7); gleich(await Promise.all([c.get('a'), c.get('a'), c.get('a')]), [7, 7, 7]); gleich(z.n, 1); });
t('Fehler geht an alle und wird nicht gespeichert', async () => { const { c } = bau(async (_, n) => { if (n === 1) throw new Error('x'); return n; }); const r = await Promise.allSettled([c.get('a'), c.get('a')]); gleich(r.map(x => x.status), ['rejected', 'rejected']); gleich(await c.get('a'), 2); });
t('synchroner Fehler', async () => { const { c } = bau((_, n) => { if (n === 1) throw new Error('x'); return Promise.resolve(n); }); const r = await Promise.allSettled([c.get('a')]); gleich(r[0].status, 'rejected'); gleich(await c.get('a'), 2); });
t('verdraengt den am laengsten unbenutzten Wert', async () => { const { c } = bau(async (s, n) => s + n, 2); await c.get('a'); await c.get('b'); await c.get('a'); await c.get('c'); gleich(await c.get('a'), 'a1'); gleich(await c.get('c'), 'c3'); gleich(await c.get('b'), 'b4'); });
t('invalidate waehrend des Ladens', async () => {
  const auf: ((v: any) => void)[] = []; const { z, c } = bau(() => new Promise(r => auf.push(r)));
  const alt = c.get('a'); await Promise.resolve(); c.invalidate('a'); const neu = c.get('a'); await new Promise(r => setTimeout(r, 5));
  gleich(z.n, 2, 'get nach invalidate muss neu laden'); auf[1]('neu'); gleich(await neu, 'neu'); auf[0]('alt'); gleich(await alt, 'alt'); gleich(await c.get('a'), 'neu');
});
t('invalidate: altes Ergebnis wird nicht gespeichert', async () => { const auf: ((v: any) => void)[] = []; const { z, c } = bau(() => new Promise(r => auf.push(r))); const alt = c.get('a'); await Promise.resolve(); c.invalidate('a'); auf[0]('alt'); gleich(await alt, 'alt'); const p = c.get('a'); await new Promise(r => setTimeout(r, 5)); gleich(z.n, 2); auf[1]('neu'); gleich(await p, 'neu'); });
los();
